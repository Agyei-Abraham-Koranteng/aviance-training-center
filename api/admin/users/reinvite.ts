import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { resolveBearerToken } from '../../../src/server/authMiddleware.ts';
import { buildBrandedEmail, sendTransactionalEmail } from '../../../src/server/emailTemplates.ts';
import { resolveBasePortalOrigin } from '../../../src/server/portalOrigin.ts';
import { supabase } from '../../../src/server/supabaseClient.ts';

function generateActivationCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  const raw = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

export default async function handler(req: Request, res: Response) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: 'Server authentication is not configured.' });
  }

  const authorization = req.headers.authorization;
  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  try {
    const authUser = await resolveBearerToken(authorization.slice('Bearer '.length).trim());
    if (!authUser) {
      return res.status(401).json({ error: 'Authentication required or session expired. Please sign in again.' });
    }
    if (authUser.role !== 'SUPER_ADMIN' && authUser.role !== 'TRAINING_ADMIN') {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const queryParam = req.query.userId;
    const bodyUserId = req.body?.userId;
    const userId = String(
      typeof bodyUserId === 'string' ? bodyUserId : typeof queryParam === 'string' ? queryParam : ''
    ).trim();
    if (!userId) {
      return res.status(400).json({ error: 'User ID is required.' });
    }

    let { data: profile, error: profileError } = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (!profile && !profileError) {
      const lookup = await supabase
        .from('users')
        .select('*')
        .eq('invite_id', userId)
        .maybeSingle();
      profile = lookup.data;
      profileError = lookup.error;
    }
    if (profileError) {
      console.error('Unable to find the invited user:', profileError);
      return res.status(500).json({ error: 'Unable to find the invited user.' });
    }
    if (!profile?.invite_id && !profile?.id) {
      return res.status(404).json({ error: 'Pending invitation not found.' });
    }

    const inviteId = String(profile.invite_id || profile.id);
    const { data: invite, error: inviteError } = await supabase
      .from('invites')
      .select('*')
      .eq('id', inviteId)
      .maybeSingle();
    if (inviteError) {
      console.error('Unable to load the pending invitation:', inviteError);
      return res.status(500).json({ error: 'Unable to load the pending invitation.' });
    }
    if (!invite || invite.status !== 'pending') {
      return res.status(404).json({ error: 'Pending invitation not found.' });
    }

    const code = generateActivationCode();
    const expiresAtMs = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const appBaseUrl = resolveBasePortalOrigin();
    const activationLink = `/activate/${encodeURIComponent(code)}`;
    const activationUrl = `${appBaseUrl}${activationLink}`;
    const { data: linkData, error: linkError } = await supabase.auth.admin.generateLink({
      type: 'magiclink',
      email: String(invite.email),
      options: { redirectTo: `${activationUrl}?activationAccountSelected=1` },
    });
    if (linkError || !linkData?.properties?.action_link) {
      console.error('Unable to generate an activation sign-in link:', linkError);
      return res.status(502).json({ error: linkError?.message || 'Unable to generate a secure activation link.' });
    }

    const { data: updatedInvite, error: updateError } = await supabase
      .from('invites')
      .update({
        short_code_hash: crypto
          .createHash('sha256')
          .update(code.replace(/-/g, '').toUpperCase())
          .digest('hex'),
        expires_at_ms: expiresAtMs,
        status: 'pending',
        updated_at: new Date().toISOString(),
      })
      .eq('id', inviteId)
      .select('id')
      .maybeSingle();
    if (updateError || !updatedInvite) {
      console.error('Unable to renew the pending invitation:', updateError);
      return res.status(500).json({ error: 'Unable to renew the pending invitation.' });
    }

    const rendered = buildBrandedEmail({
      subject: 'Aviance Ghana — Staff Invitation Reminder',
      heading: 'Activate Your Training Portal Account',
      recipientName: String(invite.full_name || profile.full_name || 'Colleague'),
      bodyParagraphs: [
        'A new secure invitation has been generated for your Aviance Ghana Training Portal account.',
        'The previous activation code should no longer be used.',
      ],
      highlightLabel: 'New Activation Code',
      highlightValue: code,
      ctaLabel: 'Activate Account',
      ctaUrl: linkData.properties.action_link,
      footerNote: 'This invitation expires in 7 days.',
      priority: 'high',
    });
    const gmailAccessToken = String(req.headers['x-gmail-token'] || '').trim() || null;
    const sendResult = await sendTransactionalEmail({
      toEmail: String(invite.email),
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      gmailAccessToken,
    });

    return res.status(200).json({
      recipientName: invite.full_name || profile.full_name,
      recipientEmail: invite.email,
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
    console.error('Vercel reinvite handler failed:', error);
    return res.status(500).json({ error: 'Unable to renew the pending invitation.' });
  }
}
