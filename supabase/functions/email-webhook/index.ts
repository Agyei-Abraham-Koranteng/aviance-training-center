// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.2";

async function verifySvix(rawBody: string, headers: Headers, secret: string) {
  if (!secret.startsWith("whsec_")) return false;
  const id = headers.get("svix-id");
  const timestamp = headers.get("svix-timestamp");
  const signature = headers.get("svix-signature");
  if (!id || !timestamp || !signature) return false;

  const ageSeconds = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(ageSeconds) || ageSeconds > 300) return false;

  const key = atob(secret.slice("whsec_".length));
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    Uint8Array.from(key, (char) => char.charCodeAt(0)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(`${id}.${timestamp}.${rawBody}`));
  const expected = btoa(String.fromCharCode(...new Uint8Array(signed)));
  return signature.split(" ").some((entry) => {
    return entry === `v1,${expected}`;
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const webhookSecret = Deno.env.get("RESEND_WEBHOOK_SECRET") || Deno.env.get("EMAIL_WEBHOOK_SECRET");
  if (!supabaseUrl || !serviceRoleKey) return new Response("Server configuration missing", { status: 500 });
  if (!webhookSecret) return new Response("Webhook secret not configured", { status: 503 });

  const rawBody = await req.text();
  if (!(await verifySvix(rawBody, req.headers, webhookSecret))) {
    return new Response("Invalid webhook signature", { status: 401 });
  }

  const event = JSON.parse(rawBody);
  const eventId = req.headers.get("svix-id") || String(event.id || "");
  const messageId = event.data?.email_id || event.data?.id || null;
  const recipient = Array.isArray(event.data?.to) ? event.data.to[0] : event.data?.email || null;
  const type = String(event.type || "").toLowerCase();

  let status = "sent";
  if (type.includes("delivered")) status = "delivered";
  else if (type.includes("bounce")) status = "bounced";
  else if (type.includes("complaint")) status = "failed";
  else if (type.includes("delivery_delay")) status = "retrying";

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  let notificationId: string | null = null;
  if (messageId) {
    const { data } = await admin.from("email_notifications").select("id").eq("provider_message_id", messageId).maybeSingle();
    notificationId = data?.id || null;
  }

  await admin.from("email_delivery_logs").upsert({
    notification_id: notificationId,
    provider: "resend",
    provider_message_id: messageId,
    event_type: type,
    recipient_email: recipient,
    status,
    failure_reason: event.data?.reason || event.data?.message || null,
    provider_payload: event,
    event_id: eventId || null,
  }, { onConflict: "event_id", ignoreDuplicates: true });

  if (notificationId) {
    const update: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
      failure_reason: event.data?.reason || event.data?.message || null,
    };
    if (status === "delivered") update.delivered_at = new Date().toISOString();
    await admin.from("email_notifications").update(update).eq("id", notificationId);
  }

  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "Content-Type": "application/json" } });
});
