import nodemailer, { type Transporter } from 'nodemailer';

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

  const priorityBadge =
    payload.priority === 'urgent'
      ? '<span style="display:inline-block;background:#DC2626;color:#FFFFFF;font-size:10px;font-weight:700;padding:3px 8px;border-radius:4px;letter-spacing:0.8px;text-transform:uppercase;margin-bottom:8px;">URGENT NOTICE</span><br/>'
      : payload.priority === 'high'
      ? '<span style="display:inline-block;background:#00B0D8;color:#172B4D;font-size:10px;font-weight:700;padding:3px 8px;border-radius:4px;letter-spacing:0.8px;text-transform:uppercase;margin-bottom:8px;">PRIORITY TRAINING UPDATE</span><br/>'
      : '';

  const paragraphsHtml = payload.bodyParagraphs
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#334155;">${escapeHtml(p)}</p>`
    )
    .join('\n');

  const highlightHtml =
    payload.highlightValue
      ? `<div style="background:#F5F8FC;border:1px solid #CBD5E1;border-radius:12px;padding:16px 20px;margin:18px 0;">
          ${payload.highlightLabel ? `<p style="margin:0 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#64748B;font-weight:700;">${escapeHtml(payload.highlightLabel)}</p>` : ''}
          <p style="margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:16px;font-weight:700;color:#284898;">${escapeHtml(payload.highlightValue)}</p>
        </div>`
      : '';

  const safeCtaUrl = payload.ctaUrl && isSafeHttpUrl(payload.ctaUrl) ? escapeHtml(payload.ctaUrl) : '';
  let logoOrigin = String(process.env.PUBLIC_PORTAL_URL || '').trim();
  if (!logoOrigin && payload.ctaUrl && isSafeHttpUrl(payload.ctaUrl)) {
    try {
      logoOrigin = new URL(payload.ctaUrl).origin;
    } catch {
      logoOrigin = '';
    }
  }
  const emailLogoUrl = logoOrigin
    ? escapeHtml(`${logoOrigin.replace(/\/+$/, '')}/assets/aistudio/AVIANCEGHANA_4662d3c8.jpg`)
    : '';
  const emailLogoHtml = emailLogoUrl
    ? `<div style="display:inline-block;background:#FFFFFF;border-radius:8px;padding:6px 10px;margin-bottom:12px;"><img src="${emailLogoUrl}" alt="Aviance Ghana" style="display:block;height:28px;width:auto;border:0;" /></div><br/>`
    : '';

  const ctaHtml =
    payload.ctaLabel && safeCtaUrl
      ? `<div style="margin:24px 0 8px;">
          <a href="${safeCtaUrl}" style="display:inline-block;background:#284898;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:10px;">${escapeHtml(payload.ctaLabel)}</a>
        </div>`
      : '';

  const footerNote = escapeHtml(
    payload.footerNote ||
      'Aviance Ghana Training & Development Portal · Timezone: Africa/Accra (GMT)'
  );
  const unsubscribeHtml = payload.unsubscribeHint
    ? `<p style="margin:8px 0 0;font-size:11px;color:#64748B;">${escapeHtml(payload.unsubscribeHint)}</p>`
    : '<p style="margin:8px 0 0;font-size:11px;color:#64748B;">Manage your email &amp; push preferences in Portal Settings &rarr; My Profile &amp; Preferences.</p>';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(payload.subject)}</title>
</head>
<body style="font-family:'Manrope','Segoe UI',Arial,sans-serif;background:#F5F8FC;color:#172B4D;margin:0;padding:24px 12px;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${safePreheader}</span>
  <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(23,43,77,0.06);">
    <div style="background:#172B4D;padding:24px 28px;border-bottom:4px solid #00B0D8;">
      ${emailLogoHtml}
      <p style="margin:0;font-size:11px;letter-spacing:1.3px;text-transform:uppercase;color:#88D0E8;font-weight:700;">${safeCompany}</p>
      <div style="margin-top:8px;">
        ${priorityBadge}
        <h1 style="margin:0;font-size:20px;line-height:1.3;color:#FFFFFF;font-weight:700;">${safeHeading}</h1>
      </div>
    </div>
    <div style="padding:28px;">
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#172B4D;">Hello <strong>${safeName}</strong>,</p>
      ${paragraphsHtml}
      ${highlightHtml}
      ${ctaHtml}
      ${
        safeCtaUrl
          ? `<p style="margin:14px 0 0;font-size:11px;color:#64748B;word-break:break-all;">Direct portal link: <a href="${safeCtaUrl}" style="color:#284898;">${safeCtaUrl}</a></p>`
          : ''
      }
    </div>
    <div style="background:#F8FAFC;padding:16px 28px;border-top:1px solid #E2E8F0;font-size:11px;line-height:1.5;color:#64748B;">
      <p style="margin:0;">${footerNote}</p>
      ${unsubscribeHtml}
    </div>
  </div>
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
