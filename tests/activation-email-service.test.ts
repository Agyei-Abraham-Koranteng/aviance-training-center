import assert from 'node:assert/strict';
import { dispatchActivationEmail } from '../src/server/activationEmailService.ts';

const originalFetch = globalThis.fetch;
const originalEnv = {
  EMAIL_PROVIDER: process.env.EMAIL_PROVIDER,
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  SMTP_HOST: process.env.SMTP_HOST,
  EMAIL_FROM: process.env.EMAIL_FROM,
  EMAIL_REPLY_TO: process.env.EMAIL_REPLY_TO,
};
const requests: Array<{ url: string; body: Record<string, unknown>; headers: Headers }> = [];

process.env.EMAIL_PROVIDER = 'resend';
process.env.RESEND_API_KEY = 'test-resend-key';
process.env.EMAIL_FROM = 'Training <training@example.com>';
process.env.EMAIL_REPLY_TO = 'training@example.com';
globalThis.fetch = async (input, init) => {
  requests.push({
    url: String(input),
    body: JSON.parse(String(init?.body)) as Record<string, unknown>,
    headers: new Headers(init?.headers),
  });
  return new Response(JSON.stringify({ id: 'test-message-id' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};

try {
  const { data, sendResult } = await dispatchActivationEmail({
    toEmail: 'registered@example.com',
    recipientName: 'Registered User',
    activationCode: 'ABCD-1234',
    activationUrl: 'https://aviance-training-center.vercel.app/activate?code=ABCD-1234',
  });

  assert.equal(sendResult.ok, true);
  assert.equal(sendResult.provider, 'resend');
  assert.equal(data.toEmail, 'registered@example.com');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://api.resend.com/emails');
  assert.deepEqual(requests[0].body.to, ['registered@example.com']);
  assert.match(String(requests[0].body.text), /ABCD-1234/);
  assert.match(String(requests[0].body.text), /https:\/\/aviance-training-center\.vercel\.app\/activate\?code=ABCD-1234/);

  process.env.EMAIL_PROVIDER = 'gmail';
  process.env.RESEND_API_KEY = 'test-resend-key';
  delete process.env.SMTP_HOST;
  requests.length = 0;
  const gmailResult = await dispatchActivationEmail({
    toEmail: 'registered@example.com',
    recipientName: 'Registered User',
    activationCode: 'EFGH-5678',
    activationUrl: 'https://aviance-training-center.vercel.app/activate?code=EFGH-5678',
  }, 'test-gmail-access-token');

  assert.equal(gmailResult.sendResult.ok, true);
  assert.equal(gmailResult.sendResult.provider, 'gmail');
  assert.equal(requests[0].url, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
  assert.equal(requests[0].headers.get('authorization'), 'Bearer test-gmail-access-token');

  await assert.rejects(
    dispatchActivationEmail({
      toEmail: 'registered@example.com',
      recipientName: 'Registered User',
      activationCode: 'ABCD-1234',
      activationUrl: 'javascript:alert(1)',
    }),
    /Invalid activation link URL scheme/
  );
  await assert.rejects(
    dispatchActivationEmail({
      toEmail: 'registered@example.com',
      recipientName: 'Registered User',
      activationCode: 'ABCD-1234',
      activationUrl: '/activate?code=ABCD-1234',
    }),
    /Invalid activation link URL/
  );
} finally {
  globalThis.fetch = originalFetch;
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}
