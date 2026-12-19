// Public: buy (or register for a free) ticket to a public event such as NYE.
import Stripe from "npm:stripe@17";
import { json, preflight } from "../_shared/http.ts";
import { admin } from "../_shared/db.ts";
import { checkCaptcha } from "../_shared/captcha.ts";

const SITE_URL = Deno.env.get("SITE_URL") ?? "https://offlinevibes.com";
const HOLD_MIN = 30;
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function normPhone(raw: string): string | null {
  let p = raw.replace(/[\s().-]/g, "");
  if (p.startsWith("00")) p = "+" + p.slice(2);
  if (p.startsWith("07")) p = "+4" + p;
  return /^\+[1-9]\d{7,14}$/.test(p) ? p : null;
}

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object") return json(req, { error: "bad_request" }, 400);
  if (str(b.website)) return json(req, { ok: true, free: true });

  const cap = await checkCaptcha(b.captcha);
  if (!cap.ok) return json(req, { error: "captcha", codes: cap.codes }, 400);

  const email = str(b.email, 254).toLowerCase();
  const phone = normPhone(str(b.phone, 30));
  const qty = Number(b.quantity ?? 1);
  const errors: string[] = [];
  if (!str(b.full_name)) errors.push("full_name");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push("email");
  if (!phone) errors.push("phone");
  if (!Number.isInteger(qty) || qty < 1 || qty > 10) errors.push("quantity");
  if (b.privacy !== true) errors.push("privacy");
  if (b.refund_policy !== true) errors.push("refund_policy");
  if (typeof b.ticket_type_id !== "string") errors.push("ticket_type_id");
  if (errors.length) return json(req, { error: "invalid", fields: errors }, 400);

  const { data: t, error } = await admin.rpc("reserve_ticket", {
    p_type: b.ticket_type_id, p_name: str(b.full_name), p_email: email, p_phone: phone,
    p_note: str(b.note, 1000) || null, p_qty: qty, p_hold_minutes: HOLD_MIN,
  });
  if (error) {
    const code = ["sold_out", "sales_closed"].find((k) => error.message.includes(k));
    if (!code) console.error("reserve_ticket failed", error);
    return json(req, { error: code ?? "server" }, code ? 409 : 500);
  }
  if (t.status === "confirmed") return json(req, { ok: true, free: true });

  const key = Deno.env.get("STRIPE_SECRET_KEY");
  if (!key) {
    await admin.from("tickets").update({ status: "cancelled" }).eq("id", t.id);
    return json(req, { error: "payments_not_ready" }, 503);
  }
  const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
  const { data: tt } = await admin.from("ticket_types").select("label_ro,event_slug,price_bani").eq("id", b.ticket_type_id).single();

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: email,
    client_reference_id: t.id,
    metadata: { ticket_id: t.id, kind: "ticket" },
    line_items: [{
      quantity: qty,
      price_data: { currency: "ron", unit_amount: tt!.price_bani, product_data: { name: `Revelion Offline: ${tt!.label_ro}` } },
    }],
    expires_at: Math.floor(Date.now() / 1000) + HOLD_MIN * 60 + 60,
    success_url: `${SITE_URL}/nye.html?paid=1`,
    cancel_url: `${SITE_URL}/nye.html?cancel=1`,
    locale: "ro",
  }, { idempotencyKey: `ticket-${t.id}` });

  await admin.from("tickets").update({ stripe_session_id: session.id }).eq("id", t.id);
  return json(req, { url: session.url });
});
