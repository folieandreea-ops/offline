// Public: membership application. Validates, checks captcha, stores as `pending`.
import { json, preflight } from "../_shared/http.ts";
import { admin } from "../_shared/db.ts";
import { checkCaptcha } from "../_shared/captcha.ts";

const CONSENT_VERSION = "2026-12-19";
const AGE_BANDS = ["20-26", "27-34", "35-42", "43+"];
const GENDERS = ["f", "m", "undisclosed"];
const ANSWER_KEYS = ["industry", "pace", "weekends", "motivation", "outlook", "values", "flags",
  "appreciate", "want_to_meet", "event_types", "why_come", "age_range_wanted", "seating_notes"];

const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function normPhone(raw: string): string | null {
  let p = raw.replace(/[\s().-]/g, "");
  if (p.startsWith("00")) p = "+" + p.slice(2);
  if (p.startsWith("07")) p = "+4" + p;          // Romanian mobile
  return /^\+[1-9]\d{7,14}$/.test(p) ? p : null;
}

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object") return json(req, { error: "bad_request" }, 400);

  // Honeypot: bots fill hidden fields. Pretend success.
  if (str(b.website)) return json(req, { ok: true });

  const cap = await checkCaptcha(b.captcha);
  // Error codes are hCaptcha's public reason codes (no secrets), returned to help diagnose.
  if (!cap.ok) return json(req, { error: "captcha", codes: cap.codes }, 400);

  const email = str(b.email, 254).toLowerCase();
  const phone = normPhone(str(b.phone, 30));
  const errors: string[] = [];
  if (!str(b.full_name)) errors.push("full_name");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push("email");
  if (!phone) errors.push("phone");
  if (!GENDERS.includes(b.gender)) errors.push("gender");
  if (!AGE_BANDS.includes(b.age_band)) errors.push("age_band");
  if (b.is_adult !== true) errors.push("is_adult");
  if (b.privacy !== true) errors.push("privacy");
  if (b.rules !== true) errors.push("rules");
  if (typeof b.photo_consent !== "boolean") errors.push("photo_consent");
  if (errors.length) return json(req, { error: "invalid", fields: errors }, 400);

  const answers: Record<string, unknown> = {};
  const raw = (b.answers ?? {}) as Record<string, unknown>;
  for (const k of ANSWER_KEYS) {
    const v = raw[k];
    if (Array.isArray(v)) answers[k] = v.slice(0, 15).map((x) => str(x, 120)).filter(Boolean);
    else if (typeof v === "string" && v.trim()) answers[k] = str(v, 1000);
  }

  const { error } = await admin.from("members").insert({
    email,
    full_name: str(b.full_name),
    phone,
    city: str(b.city, 80) || null,
    gender: b.gender,
    age_band: b.age_band,
    answers,
    photo_consent: b.photo_consent,
    marketing_opt_in: b.marketing === true,
    consent_version: CONSENT_VERSION,
    consent_at: new Date().toISOString(),
  });

  // Duplicate email: tell the person (owner accepted that this reveals existing applicants),
  // and note the repeat attempt for the admin.
  if (error?.code === "23505") {
    const { data: m } = await admin.from("members").select("id,status,admin_note").eq("email", email).maybeSingle();
    if (m) {
      const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
      await admin.from("members")
        .update({ admin_note: [m.admin_note, `A încercat să aplice din nou (${stamp} UTC)`].filter(Boolean).join(" · ") })
        .eq("id", m.id);
    }
    return json(req, { error: "already_registered", status: m?.status ?? "pending" }, 409);
  }
  if (error) {
    console.error("apply insert failed", error);
    return json(req, { error: "server" }, 500);
  }
  return json(req, { ok: true });
});
