// Logged-in approved member: hold a seat and start Stripe Checkout.
import Stripe from "npm:stripe@17";
import { json, preflight } from "../_shared/http.ts";
import { admin, currentUser } from "../_shared/db.ts";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, { httpClient: Stripe.createFetchHttpClient() });
const SITE_URL = Deno.env.get("SITE_URL") ?? "https://offlinevibes.com";
const HOLD_MIN = 30;

const MESSAGES: Record<string, number> = {
  event_closed: 409, member_not_approved: 403, already_booked: 409, sold_out: 409,
};

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const user = await currentUser(req);
  if (!user?.email) return json(req, { error: "login_required" }, 401);

  const b = await req.json().catch(() => ({}));
  if (typeof b.event_id !== "string") return json(req, { error: "bad_request" }, 400);

  // Find the member by login; link the auth user on first booking.
  let { data: member } = await admin.from("members").select("id,user_id,email").eq("user_id", user.id).maybeSingle();
  if (!member) {
    ({ data: member } = await admin.from("members").select("id,user_id,email")
      .eq("email", user.email.toLowerCase()).is("user_id", null).maybeSingle());
    if (member) await admin.from("members").update({ user_id: user.id }).eq("id", member.id);
  }
  if (!member) return json(req, { error: "member_not_approved" }, 403);

  const { data: booking, error } = await admin.rpc("reserve_seat", {
    p_member: member.id, p_event: b.event_id, p_hold_minutes: HOLD_MIN,
  });
  if (error) {
    const code = Object.keys(MESSAGES).find((k) => error.message.includes(k));
    return json(req, { error: code ?? "server" }, code ? MESSAGES[code] : 500);
  }

  const { data: ev } = await admin.from("events").select("title_ro,starts_at,slug").eq("id", b.event_id).single();

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: member.email,
    client_reference_id: booking.id,
    metadata: { booking_id: booking.id },
    line_items: [{
      quantity: 1,
      price_data: {
        currency: "ron",
        unit_amount: booking.amount_bani,
        product_data: { name: `Offline: ${ev!.title_ro}` },
      },
    }],
    expires_at: Math.floor(Date.now() / 1000) + HOLD_MIN * 60 + 60, // Stripe minimum is 30 min
    success_url: `${SITE_URL}/rezerva.html?ok=${encodeURIComponent(ev!.slug)}`,
    cancel_url: `${SITE_URL}/rezerva.html?cancel=1`,
    locale: "ro",
  }, { idempotencyKey: `booking-${booking.id}-${booking.created_at}` });

  await admin.from("bookings").update({ stripe_session_id: session.id }).eq("id", booking.id);
  return json(req, { url: session.url });
});
