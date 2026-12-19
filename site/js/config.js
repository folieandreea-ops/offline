// Public values only. The anon key is meant to be public; RLS protects the data.
// Never put the service_role key or any Stripe/hCaptcha secret here.
window.OFFLINE = {
  supabaseUrl: "https://ppnotxeyyewgahpxmino.supabase.co",
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwbm90eGV5eWV3Z2FocHhtaW5vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc2NjAzNTUsImV4cCI6MjExMzIzNjM1NX0.D5vixDJD4P_oduv2b3I-9WPz1XVidUF74E8ixjLaluk",
  hcaptchaSiteKey: "edbae574-7392-4f2e-8214-417c50e81f00",
};
window.OFFLINE.fn = (name) => `${window.OFFLINE.supabaseUrl}/functions/v1/${name}`;
