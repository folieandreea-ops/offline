// Public values only. The anon key is meant to be public; RLS protects the data.
// Never put the service_role key or any Stripe/hCaptcha secret here.
window.OFFLINE = {
  supabaseUrl: "https://ppnotxeyyewgahpxmino.supabase.co",
  supabaseAnonKey: "REPLACE_WITH_ANON_KEY",
  hcaptchaSiteKey: "REPLACE_WITH_HCAPTCHA_SITE_KEY",
};
window.OFFLINE.fn = (name) => `${window.OFFLINE.supabaseUrl}/functions/v1/${name}`;
