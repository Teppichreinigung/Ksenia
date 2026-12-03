import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error("Missing Supabase environment configuration.");
    return Response.json({ error: "Server is not configured" }, { status: 500, headers: corsHeaders });
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return Response.json({ error: "Authentication required" }, { status: 401, headers: corsHeaders });
  }

  const token = authorization.slice("Bearer ".length);
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: userError } = await userClient.auth.getUser(token);
  if (userError || !user) {
    return Response.json({ error: "Invalid session" }, { status: 401, headers: corsHeaders });
  }

  const { data: admin, error: adminError } = await userClient
    .from("admin_users")
    .select("role,disabled")
    .eq("user_id", user.id)
    .maybeSingle();
  if (adminError || admin?.role !== "admin" || admin.disabled) {
    return Response.json({ error: "Admin access required" }, { status: 403, headers: corsHeaders });
  }

  let email = "";
  try {
    const body = await request.json();
    if (typeof body !== "object" || body === null || !("email" in body) || typeof body.email !== "string") {
      return Response.json({ error: "A valid email is required" }, { status: 400, headers: corsHeaders });
    }
    email = body.email.trim().toLowerCase();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400, headers: corsHeaders });
  }

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) {
    return Response.json({ error: "A valid email is required" }, { status: 400, headers: corsHeaders });
  }
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: existingAccess, error: accessError } = await adminClient
    .from("admin_users")
    .select("role")
    .eq("email", email)
    .maybeSingle();
  if (accessError) {
    console.error("Existing access could not be checked:", accessError.message);
    return Response.json({ error: "Existing access could not be checked" }, { status: 500, headers: corsHeaders });
  }
  if (existingAccess) {
    return Response.json({ error: "This account already has admin access" }, { status: 400, headers: corsHeaders });
  }

  const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, {
    redirectTo: "https://teppichreinigung.github.io/Ksenia/admin.html",
  });
  if (error || !data.user) {
    console.error("Manager invite failed:", error?.message ?? "No user returned");
    return Response.json({ error: "Invitation could not be sent. Check Auth email configuration and the address." }, {
      status: 400,
      headers: corsHeaders,
    });
  }

  const { error: roleError } = await adminClient.from("admin_users").upsert({
    user_id: data.user.id,
    email,
    role: "owner",
  }, { onConflict: "user_id" });
  if (roleError) {
    console.error("Manager role assignment failed:", roleError.message);
    return Response.json({ error: "The invitation was sent, but manager access could not be saved." }, {
      status: 500,
      headers: corsHeaders,
    });
  }

  return Response.json({ invited: true }, { headers: corsHeaders });
});
