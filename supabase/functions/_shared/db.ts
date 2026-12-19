import { createClient, type SupabaseClient, type User } from "npm:@supabase/supabase-js@2";

export const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;

// Service-role client: bypasses RLS. Only ever used server-side.
export const admin: SupabaseClient = createClient(
  SUPABASE_URL,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

// Resolves the logged-in user from the request's bearer token, or null.
export async function currentUser(req: Request): Promise<User | null> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  return error ? null : data.user;
}

// Same rule as SQL is_admin(): listed user id, or confirmed email on the allowlist.
export async function isAdmin(user: User): Promise<boolean> {
  const { data: byId } = await admin.from("admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (byId) return true;
  if (!user.email || !user.email_confirmed_at) return false;
  const { data: byEmail } = await admin.from("admin_emails").select("email").eq("email", user.email.toLowerCase()).maybeSingle();
  return !!byEmail;
}
