// Stripe -> Supabase. Signature-verified, idempotent.
import Stripe from "npm:stripe@17";
import { admin } from "../_shared/db.ts";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, { httpClient: Stripe.createFetchHttpClient() });
const crypto = Stripe.createSubtleCryptoProvider();

Deno.serve(async (req) => {
  const sig = req.headers.get("stripe-signature");
  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      body, sig!, Deno.env.get("STRIPE_WEBHOOK_SECRET")!, undefined, crypto);
  } catch {
    return new Response("bad signature", { status: 400 });
  }

  // Each Stripe event is processed once.
  const { error: dup } = await admin.from("stripe_events").insert({ id: event.id });
  if (dup?.code === "23505") return new Response("duplicate", { status: 200 });

  const s = event.data.object as Stripe.Checkout.Session;
  const bookingId = s.metadata?.booking_id;

  if (event.type === "checkout.session.completed" && bookingId && s.payment_status === "paid") {
    // Paid even if the hold lapsed a moment earlier: the money is in, keep the seat.
    await admin.from("bookings").update({ status: "paid", hold_expires_at: null })
      .eq("id", bookingId).in("status", ["awaiting_payment", "expired"]);
  } else if (event.type === "checkout.session.expired" && bookingId) {
    await admin.from("bookings").update({ status: "expired" })
      .eq("id", bookingId).eq("status", "awaiting_payment");
  } else if (event.type === "charge.refunded") {
    const pi = (event.data.object as Stripe.Charge).payment_intent;
    const list = await stripe.checkout.sessions.list({ payment_intent: String(pi), limit: 1 });
    const id = list.data[0]?.metadata?.booking_id;
    if (id) await admin.from("bookings").update({ status: "refunded" }).eq("id", id);
  }
  return new Response("ok", { status: 200 });
});
