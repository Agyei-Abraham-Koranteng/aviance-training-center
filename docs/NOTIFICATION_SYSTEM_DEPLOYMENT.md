# Aviance Ghana — Enterprise Multi-Channel Notification System Deployment Guide

This guide covers production deployment, security hardening, DNS authentication, platform compatibility (including iOS/iPadOS PWA push requirements), and monitoring for the Aviance Ghana Staff Training & Development Management System notification engine.

---

## 1. Architecture Overview

The notification platform coordinates three synchronized delivery channels:

1. **In-App Real-Time Notifications** (`Firestore` `notifications` collection with live `onSnapshot` listeners + `NotificationCenterDrawer` + `/portal/notifications`).
2. **Browser & Mobile Web Push** (`src/sw.ts` Workbox PWA service worker + `web-push` VAPID signing + SQLite subscription store in `.data/notifications.sqlite`).
3. **Transactional Email** (Resend HTTPS API primary, Nodemailer SMTP/Amazon SES/Postmark fallback, or delegated Super Admin Gmail OAuth fallback).

All durable delivery jobs, scheduled training reminders (`7d`, `3d`, `1d`, `2h` in `Africa/Accra`), scheduled announcements, bounce telemetry, and VAPID push subscriptions run on the Express server (`server.ts` + `src/server/notificationEngine.ts`). Delivery does **not** rely on any client browser tab remaining open.

---

## 2. HTTPS & Service Worker Requirements

- **Production HTTPS Mandatory**: The Web Push API and Service Workers require a secure origin (`https://`). Local development works on `http://localhost:3000`.
- **Service Worker Scope**: Built via `vite-plugin-pwa` (`strategies: 'injectManifest'`, `srcDir: 'src'`, `filename: 'sw.ts'`) so `/sw.js` registers at the root `/` scope and can deep-link users to `/portal/*` and `/activate*`.
- **App URL Configuration**: Set `APP_URL=https://your-production-domain` so email CTAs (`Open My Courses`, `View Training Calendar`, `Activate Portal Account`) point to the authoritative portal domain rather than `http://localhost:3000`.

---

## 3. Generating & Rotating VAPID Keys

If `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` are not set in the environment, the backend generates a keypair once and persists it inside `.data/notifications.sqlite`. For deterministic multi-instance Cloud Run deployments, explicitly generate and pin static VAPID keys in your secret manager:

```bash
npx web-push generate-vapid-keys --json
```

Set these environment variables on your server:

```env
VAPID_PUBLIC_KEY=<base64url-public-key>
VAPID_PRIVATE_KEY=<base64url-private-key>
VAPID_SUBJECT=mailto:training@avianceghana.com
```

### Rotating VAPID Keys
Rotating `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` invalidates existing browser push subscriptions signed against the old application server key. After rotation:
1. Existing endpoints will return HTTP `401`/`403`/`410` on the next dispatch and are automatically marked `expired`.
2. Users opening the portal will see the `PushOnboardingBanner` or can re-enable Push inside `/portal/preferences` (`Push Devices` tab) to re-subscribe with the new public key.

---

## 4. Transactional Email Provider & DNS (SPF / DKIM / DMARC)

### Option A: Resend HTTPS API (Recommended)
```env
EMAIL_PROVIDER=resend
RESEND_API_KEY=re_xxxxxxxxxxxxx
EMAIL_FROM="Aviance Ghana Training <training@avianceghana.com>"
EMAIL_REPLY_TO=training@avianceghana.com
```

### Option B: SMTP Relay (Amazon SES, Postmark, SendGrid, Microsoft 365 Relay)
```env
EMAIL_PROVIDER=smtp
SMTP_HOST=email-smtp.eu-west-2.amazonaws.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<smtp-username>
SMTP_PASS=<smtp-password>
EMAIL_FROM="Aviance Ghana Training <training@avianceghana.com>"
EMAIL_REPLY_TO=training@avianceghana.com
```

### Option C: Delegated Gmail OAuth (no SMTP password or sender-domain DNS)
To temporarily disable Resend and SMTP for interactive admin emails, set `EMAIL_PROVIDER=gmail`. In the portal, connect Gmail Sender and sign in as the Super Admin Gmail account (`korantengabrahamagyei@gmail.com`). Enable Google sign-in in Firebase Authentication and add the deployed Vercel hostname under **Authorized domains**. The Google account must grant the app the `gmail.send` permission, and the Gmail API must be enabled for the Firebase/Google Cloud project. The access token is held in the active browser session and passed to the server only for the send request; it is not stored as a Vercel secret. Workspace policy may require an administrator to trust the OAuth app or allow the Gmail scope.

With `EMAIL_PROVIDER=gmail`, configured Resend keys and SMTP settings are not selected. Gmail OAuth is interactive and session-scoped; background password resets and scheduled emails still require a server-side provider such as SMTP or Resend.

### Required DNS Authentication Records
Configure these DNS records on `avianceghana.com` (or your verified sending subdomain such as `mail.avianceghana.com`) via your provider dashboard before going live:
1. **SPF (`TXT`)**: Authorize your ESP's sending servers (e.g., `v=spf1 include:_spf.resend.com ~all` or `include:amazonses.com ~all`).
2. **DKIM (`CNAME` / `TXT`)**: Publish the 2048-bit DKIM selector records generated by Resend/SES so recipients verify cryptographic signature integrity.
3. **DMARC (`TXT` at `_dmarc.avianceghana.com`)**: Start with `v=DMARC1; p=quarantine; rua=mailto:dmarc@avianceghana.com; adkim=r; aspf=r;` and move to `p=reject` once verified.

### Bounce & Complaint Webhook
Configure your email provider's delivery/bounce/complaint webhook to send JSON POST payloads to:

```text
POST https://<your-portal-domain>/api/webhooks/email-events
Header: X-Aviance-Webhook-Secret: <EMAIL_WEBHOOK_SECRET>
```

Example payload:
```json
{
  "eventType": "bounced",
  "providerMessageId": "re_msg_12345",
  "recipientEmail": "staff@avianceghana.com",
  "reason": "550 5.1.1 User unknown"
}
```
Set a strong random value for `EMAIL_WEBHOOK_SECRET` in production (`openssl rand -hex 32`).

---

## 5. Background Queue, Retries & Persistence

- **Storage**: Queue state (`notification_deliveries`, `scheduled_reminders`, `scheduled_announcements`, `push_subscriptions`, `user_preferences_mirror`) persists in `.data/notifications.sqlite` (override location with `NOTIFICATION_SQLITE_PATH`).
- **Cloud Run / Container Volume**: Mount a persistent volume or Filestore at `/app/applet/.data` (or set `NOTIFICATION_SQLITE_PATH` onto persistent storage) if running ephemeral containers so pending reminders and push subscriptions survive container restarts.
- **Worker Tick & Backoff**: `server.ts` executes `notificationEngine.processTick()` every 15 seconds (`setInterval`). Failed deliveries retry with exponential backoff (`30s`, `2m`, `10m`, `30m`), transitioning to `dead_letter` after 4 attempts.
- **Admin Telemetry & Retry**: Super Admins and Training Admins can inspect delivery logs (with masked email addresses), retry `dead_letter`/`failed` items, configure reminder intervals (`7d`, `3d`, `1d`, `2h`), edit email/push templates, and send test emails at `/portal/notification-admin`.

---

## 6. Mobile & Desktop Web Push Support (iOS / iPadOS Requirements)

| Platform | Support Status | Requirements & Caveats |
| --- | --- | --- |
| **Android (Chrome, Edge, Samsung Internet)** | Full background push | Standard browser permission grant; works even when browser is closed. |
| **Windows / macOS / Linux (Chrome, Edge, Firefox)** | Full background push | Standard browser permission grant; OS Focus/Do Not Disturb modes may suppress visual banners until cleared. |
| **iPhone & iPad (iOS / iPadOS 16.4+)** | Supported in Standalone PWA mode | Apple Safari **requires** the user to tap **Share -> Add to Home Screen**, open the installed Aviance Portal icon from the Home Screen, sign in, and tap **Enable Push Alerts**. Safari tabs alone cannot subscribe to `PushManager`. |
| **Older iOS (<16.4) or restricted corporate browsers** | Graceful fallback | System automatically delivers via In-App Notification Centre + Email without errors. |

Do not promise guaranteed background delivery under Low Power Mode, OS-forced app termination, or restricted corporate firewalls; In-App and Email channels remain active as reliable fallbacks.

---

## 7. Security & Lock-Screen Privacy Rules

- **Strict Lock-Screen Privacy**: `buildPrivacySafePushPayload` never sends exam scores, grades, disciplinary/status specifics, activation codes, or employee PII in Web Push payloads. Notifications display generic prompts such as *"You have a new assessment result update. Sign in to view details."*
- **Deep-Link Sanitization**: All push notification `url` fields and auth `?redirect=` parameters are restricted to verified internal `/portal*` or `/activate*` routes (`sanitizeDestinationUrl`) to prevent open-redirect attacks.
- **Zero Secret Leakage**: Raw push `endpoint`, `p256dh`, and `auth` keys are stored server-side only and are never returned to `/api/push/subscriptions` or `/api/notify/admin/overview`.
- **Mandatory Security Alerts**: Users may disable marketing/training categories in `/portal/preferences`, but `accountSecurity` alerts remain locked enabled (`firestore.rules` + server validation).
