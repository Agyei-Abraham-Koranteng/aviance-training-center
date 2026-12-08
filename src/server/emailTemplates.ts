import nodemailer, { type Transporter } from 'nodemailer';
import { resolveBasePortalOrigin } from './portalOrigin.ts';

export interface EmailAttachment {
  filename: string;
  content: string;
  contentType?: string;
}

export interface EmailTemplatePayload {
  subject: string;
  heading: string;
  preheader?: string;
  recipientName: string;
  bodyParagraphs: string[];
  highlightLabel?: string;
  highlightValue?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
  priority?: 'normal' | 'high' | 'urgent';
  unsubscribeHint?: string;
}

export interface EmailSendResult {
  ok: boolean;
  provider: 'resend' | 'smtp' | 'gmail' | 'unconfigured';
  status: 'sent' | 'failed';
  messageId?: string | null;
  error?: string;
}

export function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url, 'https://avianceghana.local');
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function interpolateTemplate(template: string, variables: Record<string, string | number | null | undefined>): string {
  return String(template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key) => {
    const val = variables[key];
    return val === null || val === undefined ? '' : String(val);
  });
}

export function buildBrandedEmail(payload: EmailTemplatePayload): {
  subject: string;
  html: string;
  text: string;
} {
  const company = 'Aviance Ghana Training Centre';
  const safeCompany = escapeHtml(company);
  const safeHeading = escapeHtml(payload.heading);
  const safeName = escapeHtml(payload.recipientName || 'Colleague');
  const safePreheader = escapeHtml(payload.preheader || payload.heading);

  const priorityLabel =
    payload.priority === 'urgent'
      ? 'Urgent notice'
      : payload.priority === 'high'
      ? 'Priority update'
      : '';
  const priorityColor = payload.priority === 'urgent' ? '#FEE2E2' : '#CFFAFE';
  const priorityTextColor = payload.priority === 'urgent' ? '#991B1B' : '#155E75';

  const paragraphsHtml = payload.bodyParagraphs
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#334155;">${escapeHtml(p)}</p>`
    )
    .join('\n');

  const highlightHtml =
    payload.highlightValue
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;border:1px solid #D8E2F0;border-radius:12px;background:#F6F9FD;">
          <tr><td style="padding:18px 20px;">
            ${payload.highlightLabel ? `<p style="margin:0 0 8px;font-size:11px;text-transform:uppercase;letter-spacing:1.4px;color:#64748B;font-weight:700;">${escapeHtml(payload.highlightLabel)}</p>` : ''}
            <p style="margin:0;font-family:'Courier New',monospace;font-size:24px;line-height:1.3;font-weight:700;letter-spacing:2px;color:#1E3A70;">${escapeHtml(payload.highlightValue)}</p>
          </td></tr>
        </table>`
      : '';

  const safeCtaUrl = payload.ctaUrl && isSafeHttpUrl(payload.ctaUrl) ? escapeHtml(payload.ctaUrl) : '';
  const emailLogoUrl = escapeHtml(
    `${resolveBasePortalOrigin()}/assets/aistudio/AVIANCEGHANA_4662d3c8.jpg`
  );
  const priorityHtml = priorityLabel
    ? `<span style="display:inline-block;padding:6px 10px;border-radius:20px;background:${priorityColor};color:${priorityTextColor};font-size:10px;line-height:1;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;">${priorityLabel}</span>`
    : '';
  const ctaHtml = payload.ctaLabel && safeCtaUrl
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 12px;">
        <tr><td align="center" bgcolor="#244A91" style="border-radius:9px;">
          <a href="${safeCtaUrl}" style="display:inline-block;padding:14px 24px;border:1px solid #244A91;border-radius:9px;background:#244A91;color:#FFFFFF;text-decoration:none;font-size:15px;line-height:1.2;font-weight:700;">${escapeHtml(payload.ctaLabel)}</a>
        </td></tr>
      </table>`
    : '';

  const footerNote = escapeHtml(
    payload.footerNote ||
      'Aviance Ghana Training & Development Portal · Timezone: Africa/Accra (GMT)'
  );
  const unsubscribeHtml = payload.unsubscribeHint
    ? `<p style="margin:10px 0 0;font-size:12px;line-height:1.6;color:#64748B;">${escapeHtml(payload.unsubscribeHint)}</p>`
    : '<p style="margin:10px 0 0;font-size:12px;line-height:1.6;color:#64748B;">Manage email and push preferences in Portal Settings &rarr; My Profile &amp; Preferences.</p>';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(payload.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#F1F5F9;font-family:Arial,Helvetica,sans-serif;color:#172B4D;">
  <span style="display:none!important;visibility:hidden;opacity:0;color:transparent;height:0;width:0;overflow:hidden;mso-hide:all;">${safePreheader}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F1F5F9" style="width:100%;background:#F1F5F9;">
    <tr><td align="center" style="padding:36px 14px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:620px;background:#FFFFFF;border:1px solid #DCE4EF;border-radius:16px;overflow:hidden;">
        <tr><td bgcolor="#142C52" style="padding:30px 34px 28px;background:#142C52;border-bottom:4px solid #12B6D7;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;background:#FFFFFF;border-radius:8px;">
            <tr><td style="padding:7px 10px;">
              <img src="${emailLogoUrl}" width="144" alt="Aviance Ghana Training Centre" style="display:block;width:144px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none;" />
            </td></tr>
          </table>
          <p style="margin:0 0 10px;color:#9CC9D8;font-size:11px;line-height:1.4;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;">${safeCompany}</p>
          ${priorityHtml ? `<div style="margin:0 0 12px;">${priorityHtml}</div>` : ''}
          <h1 style="margin:0;color:#FFFFFF;font-size:25px;line-height:1.3;font-weight:700;">${safeHeading}</h1>
        </td></tr>
        <tr><td style="padding:34px 36px 32px;">
          <p style="margin:0 0 18px;font-size:16px;line-height:1.6;color:#172B4D;">Hello <strong>${safeName}</strong>,</p>
          ${paragraphsHtml}
          ${highlightHtml}
          ${ctaHtml}
          ${
            safeCtaUrl
              ? `<p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#64748B;">If the button doesn’t open, copy this secure link into your browser:<br/><a href="${safeCtaUrl}" style="color:#244A91;text-decoration:underline;word-break:break-all;">${safeCtaUrl}</a></p>`
              : ''
          }
        </td></tr>
        <tr><td bgcolor="#F8FAFC" style="padding:20px 36px 22px;background:#F8FAFC;border-top:1px solid #E2E8F0;">
          <p style="margin:0;font-size:12px;line-height:1.6;color:#475569;">${footerNote}</p>
          ${unsubscribeHtml}
        </td></tr>
      </table>
      <p style="margin:18px 0 0;font-size:11px;line-height:1.5;color:#94A3B8;">© Aviance Ghana Training Centre</p>
    </td></tr>
  </table>
</body>
</html>`;

  const textLines = [
    `${company} — ${payload.heading}`,
    '',
    `Hello ${payload.recipientName || 'Colleague'},`,
    '',
    ...payload.bodyParagraphs.filter(Boolean),
  ];
  if (payload.highlightValue) {
    textLines.push('', `${payload.highlightLabel || 'Reference'}: ${payload.highlightValue}`);
  }
  if (payload.ctaUrl && isSafeHttpUrl(payload.ctaUrl)) {
    textLines.push('', `${payload.ctaLabel || 'Open Portal'}: ${payload.ctaUrl}`);
  }
  textLines.push('', '---', payload.footerNote || 'Aviance Ghana Training & Development Portal (Africa/Accra)');

  return {
    subject: payload.subject,
    html,
    text: textLines.join('\r\n'),
  };
}

let cachedTransporter: Transporter | null = null;
let cachedSmtpKey = '';

function getSmtpTransporter(): Transporter | null {
  const host = String(process.env.SMTP_HOST || '').trim();
  if (!host) return null;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').trim();
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const key = `${host}:${port}:${user}:${secure}`;
  if (cachedTransporter && cachedSmtpKey === key) return cachedTransporter;

  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user && pass ? { user, pass } : undefined,
  });
  cachedSmtpKey = key;
  return cachedTransporter;
}

export function getEmailProviderConfiguration() {
  const resendKey = String(process.env.RESEND_API_KEY || '').trim();
  const smtpHost = String(process.env.SMTP_HOST || '').trim();
  const configuredFrom = String(process.env.EMAIL_FROM || 'onboarding@resend.dev').trim();
  const fromName = String(process.env.EMAIL_FROM_NAME || 'Aviance Ghana Training').trim();
  const fromEmail = configuredFrom.includes('<')
    ? configuredFrom
    : `${fromName} <${configuredFrom}>`;
  const replyTo = String(process.env.EMAIL_REPLY_TO || '').trim() || undefined;
  const explicitProvider = String(process.env.EMAIL_PROVIDER || '').trim().toLowerCase();

  let activeProvider: 'resend' | 'smtp' | 'unconfigured' = 'unconfigured';
  if ((explicitProvider === 'resend' || !explicitProvider) && resendKey) {
    activeProvider = 'resend';
  } else if ((explicitProvider === 'smtp' || !explicitProvider) && smtpHost) {
    activeProvider = 'smtp';
  }

  return {
    activeProvider,
    resendConfigured: Boolean(resendKey),
    smtpConfigured: Boolean(smtpHost),
    fromEmail,
    replyTo,
  };
}

export async function sendTransactionalEmail(params: {
  toEmail: string;
  subject: string;
  html: string;
  text: string;
  gmailAccessToken?: string | null;
}): Promise<EmailSendResult> {
  const cfg = getEmailProviderConfiguration();
  const resendKey = String(process.env.RESEND_API_KEY || '').trim();

  // 1. Resend HTTPS API (recommended production transactional provider)
  if (cfg.activeProvider === 'resend' && resendKey) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: cfg.fromEmail,
          to: [params.toEmail],
          reply_to: cfg.replyTo,
          subject: params.subject,
          html: params.html,
          text: params.text,
        }),
      });
      const json = (await response.json().catch(() => ({}))) as { id?: string; message?: string; error?: string };
      if (!response.ok) {
        return {
          ok: false,
          provider: 'resend',
          status: 'failed',
          error: json.message || json.error || `Resend HTTP ${response.status}`,
        };
      }
      return {
        ok: true,
        provider: 'resend',
        status: 'sent',
        messageId: json.id || null,
      };
    } catch (err: any) {
      return {
        ok: false,
        provider: 'resend',
        status: 'failed',
        error: err?.message || 'Resend network error',
      };
    }
  }

  // 2. Standard SMTP / Amazon SES SMTP via Nodemailer
  const transporter = getSmtpTransporter();
  if (cfg.activeProvider === 'smtp' && transporter) {
    try {
      const info = await transporter.sendMail({
        from: cfg.fromEmail,
        to: params.toEmail,
        replyTo: cfg.replyTo,
        subject: params.subject,
        html: params.html,
        text: params.text,
      });
      return {
        ok: true,
        provider: 'smtp',
        status: 'sent',
        messageId: info.messageId || null,
      };
    } catch (err: any) {
      return {
        ok: false,
        provider: 'smtp',
        status: 'failed',
        error: err?.message || 'SMTP delivery error',
      };
    }
  }

  // 3. Optional delegated Gmail API OAuth fallback (when triggered interactively by admin)
  if (params.gmailAccessToken) {
    try {
      const boundary = `aviance_${Math.random().toString(16).slice(2, 14)}`;
      const mime = [
        `To: ${params.toEmail}`,
        `Subject: =?UTF-8?B?${Buffer.from(params.subject, 'utf8').toString('base64')}?=`,
        'MIME-Version: 1.0',
        `Content-Type: multipart/alternative; boundary="${boundary}"`,
        '',
        `--${boundary}`,
        'Content-Type: text/plain; charset="UTF-8"',
        'Content-Transfer-Encoding: 7bit',
        '',
        params.text,
        '',
        `--${boundary}`,
        'Content-Type: text/html; charset="UTF-8"',
        'Content-Transfer-Encoding: 7bit',
        '',
        params.html,
        '',
        `--${boundary}--`,
      ].join('\r\n');

      const raw = Buffer.from(mime, 'utf8').toString('base64url');
      const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.gmailAccessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return {
          ok: false,
          provider: 'gmail',
          status: 'failed',
          error: `Gmail API HTTP ${res.status}: ${errText.slice(0, 180)}`,
        };
      }
      const json = (await res.json().catch(() => ({}))) as { id?: string };
      return {
        ok: true,
        provider: 'gmail',
        status: 'sent',
        messageId: json.id || null,
      };
    } catch (err: any) {
      return {
        ok: false,
        provider: 'gmail',
        status: 'failed',
        error: err?.message || 'Gmail API request error',
      };
    }
  }

  return {
    ok: false,
    provider: 'unconfigured',
    status: 'failed',
    error: 'Transactional email provider not configured (set RESEND_API_KEY/SMTP_HOST or connect a Gmail sender).',
  };
}
