// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!supabaseUrl || !serviceRoleKey) return json({ error: "Supabase server configuration is missing" }, 500);
  if (!resendKey) return json({ error: "RESEND_API_KEY is not configured" }, 503);

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ error: "Authentication required" }, 401);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Invalid session" }, 401);

  const userId = authData.user.id;
  const { data: callerProfile } = await admin.from("users").select("role").eq("id", userId).maybeSingle();
  const callerRole = String(callerProfile?.role || "").toUpperCase();
  if (!["SUPER_ADMIN", "TRAINING_ADMIN"].includes(callerRole)) {
    return json({ error: "Insufficient privileges" }, 403);
  }

  const body = await req.json();
  const action = String(body.action || "send");
  const recipientEmail = String(body.toEmail || "").trim().toLowerCase();
  const subject = String(body.subject || "").trim();
  const html = String(body.html || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
    return json({ error: "A valid recipient address is required" }, 400);
  }
  if (!subject || !html) return json({ error: "Subject and HTML content are required" }, 400);

  const fromAddress = Deno.env.get("EMAIL_FROM") || "onboarding@resend.dev";
  const fromName = Deno.env.get("EMAIL_FROM_NAME")?.trim();
  const from = fromName && !fromAddress.includes("<")
    ? `${fromName} <${fromAddress}>`
    : fromAddress;
  const idempotencyKey = String(body.idempotencyKey || "").trim() || undefined;
  const appBaseUrl = Deno.env.get("APP_BASE_URL") || "http://127.0.0.1:3000";

  const notification = {
    recipient_uid: String(body.recipientUid || "") || null,
    recipient_email: recipientEmail,
    category: String(body.category || "administration"),
    event_type: String(body.eventType || "administrative_announcement"),
    subject,
    template_key: String(body.templateKey || "") || null,
    related_type: String(body.relatedType || "") || null,
    related_id: String(body.relatedId || "") || null,
    idempotency_key: idempotencyKey,
    status: "queued",
    provider: "resend",
    created_by_uid: userId,
  };

  const { data: existing } = idempotencyKey
    ? await admin.from("email_notifications").select("id,status").eq("idempotency_key", idempotencyKey).maybeSingle()
    : { data: null };
  if (existing) return json({ ok: true, duplicate: true, id: existing.id, status: existing.status });

  const { data: inserted, error: insertError } = await admin
    .from("email_notifications")
    .insert(notification)
    .select("id")
    .single();
  if (insertError) return json({ error: "Unable to queue notification" }, 500);

  const safeHtml = html.includes("APP_BASE_URL") ? html.replaceAll("APP_BASE_URL", escapeHtml(appBaseUrl)) : html;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: JSON.stringify({
      from,
      to: [recipientEmail],
      subject,
      html: safeHtml,
      text: String(body.text || "").trim() || subject,
    }),
  });
  const resendResult = await response.json();

  if (!response.ok) {
    await admin.from("email_notifications").update({
      status: "failed",
      failure_reason: resendResult.message || resendResult.error || `Resend HTTP ${response.status}`,
      retry_count: 1,
      updated_at: new Date().toISOString(),
    }).eq("id", inserted.id);
    return json({ error: resendResult.message || "Email delivery failed" }, 502);
  }

  await admin.from("email_notifications").update({
    status: "sent",
    provider_message_id: resendResult.id || null,
    sent_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("id", inserted.id);

  await admin.from("email_delivery_logs").insert({
    notification_id: inserted.id,
    provider: "resend",
    provider_message_id: resendResult.id || null,
    event_type: "sent",
    recipient_email: recipientEmail,
    status: "sent",
  });

  return json({ ok: true, id: inserted.id, providerMessageId: resendResult.id || null });
});
