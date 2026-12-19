// Server-side hCaptcha check. Fails closed when the secret is set.
export async function captchaOk(token: unknown, ip: string | null): Promise<boolean> {
  const secret = Deno.env.get("HCAPTCHA_SECRET");
  if (!secret) {
    console.warn("HCAPTCHA_SECRET not set: captcha check skipped");
    return true;
  }
  if (typeof token !== "string" || !token) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);
  const r = await fetch("https://api.hcaptcha.com/siteverify", { method: "POST", body });
  const j = await r.json().catch(() => ({}));
  return j.success === true;
}
