import type { Request, Response } from 'express';
import {
  ActivationEmailRequestError,
  dispatchActivationEmail,
} from '../../../src/server/activationEmailService.ts';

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
    const { resolveBearerToken } = await import('../../../src/server/authMiddleware.ts');
    const authUser = await resolveBearerToken(authorization.slice('Bearer '.length).trim());
    if (!authUser) {
      return res.status(401).json({ error: 'Authentication required or session expired. Please sign in again.' });
    }

    if (authUser.role !== 'SUPER_ADMIN' && authUser.role !== 'TRAINING_ADMIN') {
      return res.status(403).json({ error: 'Only administrators can send activation emails.' });
    }

    const gmailAccessToken = String(req.headers['x-gmail-token'] || '').trim() || null;
    const { data, sendResult } = await dispatchActivationEmail(req.body, gmailAccessToken);
    if (!sendResult.ok) {
      const status = sendResult.provider === 'unconfigured' ? 503 : 502;
      const error =
        sendResult.provider === 'unconfigured'
          ? 'Email delivery is not configured. Set up a server email provider or connect a Gmail sender.'
          : sendResult.error || 'Unable to send activation email.';
      return res.status(status).json({
        error,
        ...(sendResult.provider === 'unconfigured' ? { code: 'EMAIL_PROVIDER_UNCONFIGURED' } : {}),
      });
    }

    return res.status(200).json({
      ok: true,
      provider: sendResult.provider,
      messageId: sendResult.messageId || null,
      recipientEmail: data.toEmail,
    });
  } catch (error) {
    if (error instanceof ActivationEmailRequestError) {
      return res.status(400).json({ error: error.message });
    }
    console.error('Vercel activation email handler failed:', error);
    return res.status(500).json({ error: 'Unable to send activation email.' });
  }
}
