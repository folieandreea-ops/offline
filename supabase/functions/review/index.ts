// Admin only: approve or reject an application. Approval emails a magic link.
import { createClient } from "npm:@supabase/supabase-js@2";
import { json, preflight } from "../_shared/http.ts";
import { admin, currentUser, isAdmin, SUPABASE_URL } from "../_shared/db.ts";

const SITE_URL = Deno.env.get("SITE_URL") ?? "https://offlinevibes.com";

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const user = await currentUser(req);
  if (!user || !(await isAdmin(user.id))) return json(req, { error: "forbidden" }, 403);

  const b = await req.json().catch(() => ({}));
  const decision = b.decision === "approve" ? "approved" : b.decision === "reject" ? "rejected" : null;
  if (!decision || typeof b.member_id !== "string") return json(req, { error: "bad_request" }, 400);

  const { data: m, error } = await admin.from("members")
    .update({ status: decision, reviewed_at: new Date().toISOString(), admin_note: b.note ?? null })
    .eq("id", b.member_id).select("email").single();
  if (error) return json(req, { error: "not_found" }, 404);

  if (decision === "approved") {
    // Creates the auth user if needed and sends the login link via Supabase Auth email.
    const anon = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });
    const { error: e2 } = await anon.auth.signInWithOtp({
      email: m.email,
      options: { shouldCreateUser: true, emailRedirectTo: `${SITE_URL}/rezerva.html` },
    });
    if (e2) return json(req, { ok: true, email_sent: false, email_error: e2.message });
  }
  return json(req, { ok: true, email_sent: decision === "approved" });
});
