import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { resolveBearerToken } from '../../src/server/authMiddleware.ts';
import { buildBrandedEmail, sendTransactionalEmail } from '../../src/server/emailTemplates.ts';
import { getNotificationEngine } from '../../src/server/notificationEngine.ts';
import { supabase } from '../../src/server/supabaseClient.ts';

const userSchema = z.object({
  fullName: z.string().trim().min(2).max(140),
  email: z.string().trim().toLowerCase().email(),
  username: z.string().trim().min(3).max(80),
  role: z.enum(['STAFF', 'TRAINER', 'MANAGEMENT', 'TRAINING_ADMIN', 'SUPER_ADMIN']),
  departmentId: z.string().max(128).nullable().optional(),
  departmentName: z.string().max(120).nullable().optional(),
  employeeCode: z.string().max(40).nullable().optional(),
  jobTitle: z.string().max(120).nullable().optional(),
  station: z.string().max(120).nullable().optional(),
  specialization: z.string().max(200).nullable().optional(),
});

function generateActivationCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  const raw = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

async function authenticate(req: Request, res: Response) {
  const authorization = req.headers.authorization;
  if (!authorization?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }

  const authUser = await resolveBearerToken(authorization.slice('Bearer '.length).trim());
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required or session expired. Please sign in again.' });
    return null;
  }
  if (authUser.role !== 'SUPER_ADMIN' && authUser.role !== 'TRAINING_ADMIN') {
    res.status(403).json({ error: 'Access denied.' });
    return null;
  }
  return authUser;
}

export default async function handler(req: Request, res: Response) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: 'Server authentication is not configured.' });
  }

  try {
    const authUser = await authenticate(req, res);
    if (!authUser) return;

    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) {
        console.error('Unable to load the staff directory:', error);
        return res.status(500).json({ error: 'Unable to load the staff directory.' });
      }

      const users = (data || []).filter(
        (user) => authUser.role === 'SUPER_ADMIN' || ['STAFF', 'TRAINER'].includes(String(user.role))
      );
      return res.status(200).json(users);
    }

    const parsed = userSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid staff account parameters.' });
    }
    if (authUser.role === 'TRAINING_ADMIN' && !['STAFF', 'TRAINER'].includes(parsed.data.role)) {
      return res.status(403).json({
        error: 'Training Administrators may only provision Staff or Trainer accounts.',
      });
    }

    const { data: existing, error: existingError } = await supabase
      .from('users')
      .select('id')
      .eq('email', parsed.data.email)
      .maybeSingle();
    if (existingError) {
      console.error('Unable to check for an existing account:', existingError);
      return res.status(500).json({ error: 'Unable to verify whether this account already exists.' });
    }
    if (existing) {
      return res.status(409).json({ error: 'An account already exists for this email address.' });
    }

    const inviteId = `inv-${crypto.randomUUID()}`;
    const code = generateActivationCode();
    const expiresAtMs = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const appBaseUrl = String(
      process.env.APP_BASE_URL || process.env.PUBLIC_PORTAL_URL || 'http://127.0.0.1:3000'
    ).replace(/\/+$/, '');
    const { data: linkData, error: linkError } = await supabase.auth.admin.generateLink({
      type: 'invite',
      email: parsed.data.email,
      options: { redirectTo: `${appBaseUrl}/activate/${encodeURIComponent(code)}` },
    });
    const authAccountAlreadyExists =
      linkError?.code === 'email_exists' || /already registered/i.test(linkError?.message || '');
    if (linkError && !authAccountAlreadyExists) {
      return res.status(502).json({
        error: linkError?.message || 'Unable to generate a secure Supabase invitation link.',
      });
    }
    const activationLink = `/activate/${encodeURIComponent(code)}`;
    const activationUrl = `${appBaseUrl}${activationLink}`;
    const activationEmailUrl = authAccountAlreadyExists
      ? activationUrl
      : linkData?.properties?.action_link;
    if (!activationEmailUrl) {
      return res.status(502).json({ error: 'Unable to generate a secure Supabase invitation link.' });
    }

    const inviteRow = {
      id: inviteId,
      email: parsed.data.email,
      username: parsed.data.username,
      full_name: parsed.data.fullName,
      role: parsed.data.role,
      department_id: parsed.data.departmentId || null,
      department_name: parsed.data.departmentName || null,
      employee_code: parsed.data.employeeCode || null,
      job_title: parsed.data.jobTitle || null,
      station: parsed.data.station || null,
      specialization: parsed.data.specialization || null,
      short_code_hash: crypto
        .createHash('sha256')
        .update(code.replace(/-/g, '').toUpperCase())
        .digest('hex'),
      status: 'pending',
      expires_at_ms: expiresAtMs,
      created_by_uid: authUser.uid,
    };
    const { error: inviteInsertError } = await supabase.from('invites').insert(inviteRow);
    if (inviteInsertError) {
      console.error('Unable to save the staff invitation:', inviteInsertError);
      return res.status(500).json({ error: 'Unable to save the staff invitation record.' });
    }

    const profileRow = {
      id: inviteId,
      uid: null,
      invite_id: inviteId,
      email: parsed.data.email,
      username: parsed.data.username,
      full_name: parsed.data.fullName,
      role: parsed.data.role,
      status: 'invited',
      department_id: parsed.data.departmentId || null,
      department_name: parsed.data.departmentName || null,
      employee_code: parsed.data.employeeCode || null,
      job_title: parsed.data.jobTitle || null,
      station: parsed.data.station || null,
      specialization: parsed.data.specialization || null,
    };
    const { error: profileInsertError } = await supabase.from('users').insert(profileRow);
    if (profileInsertError) {
      console.error('Unable to save the invited user profile:', profileInsertError);
      return res.status(500).json({ error: 'Unable to save the invited user profile.' });
    }

    const subject = 'Aviance Ghana — Staff Portal Invitation';
    const rendered = buildBrandedEmail({
      subject,
      heading: 'Activate Your Training Portal Account',
      recipientName: parsed.data.fullName,
      bodyParagraphs: [
        'You have been provisioned for authorised access to the Aviance Ghana Staff Training & Development Portal.',
        'Use the secure activation link below. The link and account activation code are time-limited.',
      ],
      highlightLabel: 'Activation Code',
      highlightValue: code,
      ctaLabel: 'Activate Account',
      ctaUrl: activationEmailUrl,
      footerNote: 'This invitation expires in 7 days. It can only be used by authorised staff.',
      priority: 'high',
    });
    const gmailAccessToken = String(req.headers['x-gmail-token'] || '').trim() || null;
    const sendResult = await sendTransactionalEmail({
      toEmail: parsed.data.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      gmailAccessToken,
    });

    getNotificationEngine().recordImmediateEmailDelivery({
      eventType: 'staff_invitation',
      recipientUid: inviteId,
      recipientEmail: parsed.data.email,
      recipientName: parsed.data.fullName,
      subject: rendered.subject,
      provider: sendResult.provider,
      status: sendResult.ok ? 'sent' : 'failed',
      messageId: sendResult.messageId,
      error: sendResult.error,
    });

    return res.status(201).json({
      profile: { inviteId, ...profileRow },
      activationCode: code,
      activationLink,
      activationUrl,
      devActivationUrl: activationUrl,
      sharedUrlLive: true,
      emailSent: sendResult.ok,
      emailError: sendResult.ok ? null : sendResult.error,
      provider: sendResult.provider,
      messageId: sendResult.messageId,
    });
  } catch (error) {
    console.error('Vercel user API handler failed:', error);
    return res.status(500).json({ error: 'Unable to process the user request.' });
  }
}
