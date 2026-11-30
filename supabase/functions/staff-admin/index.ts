// BONFREE — staff account management (Supabase Edge Function "staff-admin").
// Lets an ADMIN create staff logins and set staff passwords from the admin panel.
// The service-role key exists only here on the server (provided by Supabase);
// it is never sent to the browser.
//
// Actions (POST JSON):
//   { action: "create", email, password, full_name, role, permissions, job_title }
//   { action: "set_password", profile_id, password }
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization") ?? "";

  // The caller acts with THEIR OWN rights for the permission check and the staff RPCs.
  const caller = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } });
  const { data: access, error: accErr } = await caller.rpc("my_access");
  if (accErr || !access || access.role !== "admin" || !access.is_active) {
    return json(403, { error: "Only admins can manage staff logins." });
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json(400, { error: "Invalid request." }); }
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const password = String(body.password ?? "");
  const pwOk = password.length >= 8 && password.length <= 72 && /[A-Za-z]/.test(password) && /[0-9]/.test(password);

  if (body.action === "create") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const fullName = String(body.full_name ?? "").trim().replace(/\s+/g, " ");
    const role = body.role === "admin" ? "admin" : "staff";
    const permissions = Array.isArray(body.permissions) ? body.permissions.map(String) : [];
    const jobTitle = body.job_title ? String(body.job_title).slice(0, 60) : null;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json(400, { error: "Enter a valid email address." });
    if (fullName.length < 2 || fullName.length > 80) return json(400, { error: "Enter the staff member's name." });
    if (!pwOk) return json(400, { error: "Password must be 8–72 characters with letters and numbers." });

    const { data: created, error: cErr } = await admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name: fullName },
    });
    if (cErr || !created?.user) {
      const msg = /already|registered|exists/i.test(cErr?.message ?? "")
        ? "An account with this email already exists. Use “Give access to an existing account” instead."
        : (cErr?.message ?? "Could not create the login.");
      return json(400, { error: msg });
    }
    // Promote with the admin's own rights (permission checks + audit log).
    const { error: sErr } = await caller.rpc("admin_set_staff", {
      p_email: email, p_role: role, p_permissions: role === "admin" ? [] : permissions, p_job_title: jobTitle,
    });
    if (sErr) {
      await admin.auth.admin.deleteUser(created.user.id); // roll back the half-created login
      return json(400, { error: sErr.message });
    }
    return json(200, { ok: true, id: created.user.id, email });
  }

  if (body.action === "set_password") {
    const id = String(body.profile_id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json(400, { error: "Unknown staff member." });
    if (!pwOk) return json(400, { error: "Password must be 8–72 characters with letters and numbers." });
    if (id === access.id) return json(400, { error: "Change your own password in Settings → My account." });
    // Only staff/admin accounts can be changed here.
    const { data: target } = await admin.from("profiles").select("id, role, email").eq("id", id).maybeSingle();
    if (!target || !["staff", "admin"].includes(target.role)) return json(400, { error: "Only staff accounts can be changed here." });
    const { error: uErr } = await admin.auth.admin.updateUserById(id, { password });
    if (uErr) return json(400, { error: uErr.message });
    await admin.from("audit_logs").insert({ actor_id: access.id, action: "staff.password_set", entity: "profiles", entity_id: id, details: { email: target.email } });
    return json(200, { ok: true });
  }

  return json(400, { error: "Unknown action." });
});
