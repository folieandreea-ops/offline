// Public: post-event feedback. Honeypot + optional hCaptcha; no personal data required.
import { json, preflight } from "../_shared/http.ts";
import { admin } from "../_shared/db.ts";
import { checkCaptcha } from "../_shared/captcha.ts";

const str = (v: unknown, max = 1000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const KEYS = ["no_screens", "atmosphere", "clicked_with", "venue", "change", "one_word"];

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object") return json(req, { error: "bad_request" }, 400);
  if (str(b.website)) return json(req, { ok: true });

  const cap = await checkCaptcha(b.captcha);
  // Error codes are hCaptcha's public reason codes (no secrets), returned to help diagnose.
  if (!cap.ok) return json(req, { error: "captcha", codes: cap.codes }, 400);

  const rating = Number(b.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return json(req, { error: "invalid", fields: ["rating"] }, 400);

  const answers: Record<string, string> = {};
  for (const k of KEYS) { const v = str(b[k]); if (v) answers[k] = v; }

  const { error } = await admin.from("feedback").insert({
    rating,
    answers,
    event_label: str(b.event_label, 120) || null,
    wants_intro_with: answers.clicked_with ?? null,
  });
  if (error) { console.error("feedback insert failed", error); return json(req, { error: "server" }, 500); }
  return json(req, { ok: true });
});
