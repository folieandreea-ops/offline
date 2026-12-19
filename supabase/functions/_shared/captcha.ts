// Server-side hCaptcha check. Fails closed when the secret is set.
const SITEKEY = Deno.env.get("HCAPTCHA_SITEKEY") ?? "edbae574-7392-4f2e-8214-417c50e81f00";

export type CaptchaResult = { ok: boolean; codes: string[] };

export async function checkCaptcha(token: unknown): Promise<CaptchaResult> {
  const secret = Deno.env.get("HCAPTCHA_SECRET")?.trim();
  if (!secret) {
    console.warn("HCAPTCHA_SECRET not set: captcha check skipped");
    return { ok: true, codes: ["secret-not-set"] };
  }
  if (typeof token !== "string" || !token) {
    console.warn("captcha: no token from browser");
    return { ok: false, codes: ["missing-input-response"] };
  }
  // remoteip is optional; the edge proxy's IP can differ from the visitor's, so it's left out.
  const body = new URLSearchParams({ secret, response: token, sitekey: SITEKEY });
  try {
    const r = await fetch("https://api.hcaptcha.com/siteverify", { method: "POST", body });
    const j = await r.json();
    const codes: string[] = j["error-codes"] ?? [];
    if (j.success !== true) console.warn("captcha failed", JSON.stringify({ codes, hostname: j.hostname }));
    return { ok: j.success === true, codes };
  } catch (e) {
    console.error("captcha verify request failed", String(e));
    return { ok: false, codes: ["verify-request-failed"] };
  }
}

export async function captchaOk(token: unknown, _ip?: string | null): Promise<boolean> {
  return (await checkCaptcha(token)).ok;
}
