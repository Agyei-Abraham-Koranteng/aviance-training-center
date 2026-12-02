import { z } from 'zod';
import { buildBrandedEmail, sendTransactionalEmail } from './emailTemplates.ts';

const activationEmailSchema = z.object({
  toEmail: z.string().trim().email(),
  recipientName: z.string().trim().min(1).max(160),
  activationCode: z.string().trim().min(6).max(80),
  activationUrl: z.string().trim().min(1).max(500),
});

export class ActivationEmailRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ActivationEmailRequestError';
  }
}

export async function dispatchActivationEmail(
  input: unknown,
  gmailAccessToken: string | null = null
) {
  const parsed = activationEmailSchema.safeParse(input);
  if (!parsed.success) {
    throw new ActivationEmailRequestError('Invalid activation email parameters.');
  }

  let activationUrl: URL;
  try {
    activationUrl = new URL(parsed.data.activationUrl);
  } catch {
    throw new ActivationEmailRequestError('Invalid activation link URL.');
  }

  if (activationUrl.protocol !== 'https:' && activationUrl.protocol !== 'http:') {
    throw new ActivationEmailRequestError('Invalid activation link URL scheme.');
  }

  const company = 'Aviance Ghana Training Centre';
  const subject = `${company} — Account Activation Code (${parsed.data.activationCode})`;
  const rendered = buildBrandedEmail({
    subject,
    heading: 'Activate Your Training Portal Account',
    preheader: `Activation code ${parsed.data.activationCode} for Aviance Ghana Training Portal`,
    recipientName: parsed.data.recipientName,
    bodyParagraphs: [
      'Your Aviance Ghana Staff Training & Development Portal account has been provisioned. Use the activation code or button below to verify your Google email and activate portal access:',
      `If clicking the button does not open directly, open the portal's Activate Invited Account page and enter code ${parsed.data.activationCode}.`,
    ],
    highlightLabel: 'One-Time Activation Code',
    highlightValue: parsed.data.activationCode,
    ctaLabel: 'Activate Portal Account',
    ctaUrl: activationUrl.toString(),
    footerNote: 'This activation code expires in 7 days. Sign in with the Google account matching your invitation email.',
    priority: 'high',
    unsubscribeHint: 'Mandatory onboarding & account security communication.',
  });

  const sendResult = await sendTransactionalEmail({
    toEmail: parsed.data.toEmail,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    gmailAccessToken,
  });

  return { data: parsed.data, rendered, sendResult };
}
