import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBrandedEmail } from '../src/server/emailTemplates.ts';
import { resolveBasePortalOrigin } from '../src/server/portalOrigin.ts';

test('uses the Vercel production origin instead of a localhost URL for portal emails', () => {
  const keys = [
    'NODE_ENV',
    'VERCEL',
    'APP_BASE_URL',
    'PUBLIC_PORTAL_URL',
    'APP_URL',
    'VERCEL_PROJECT_PRODUCTION_URL',
    'VERCEL_URL',
  ] as const;
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

  try {
    process.env.NODE_ENV = 'production';
    process.env.VERCEL = '1';
    process.env.APP_BASE_URL = 'http://127.0.0.1:3000';
    process.env.PUBLIC_PORTAL_URL = '';
    process.env.APP_URL = '';
    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'aviance-training-center.vercel.app';
    process.env.VERCEL_URL = 'aviance-training-center-preview.vercel.app';

    assert.equal(resolveBasePortalOrigin(), 'https://aviance-training-center.vercel.app');
    const email = buildBrandedEmail({
      subject: 'Activate your account',
      heading: 'Activate your account',
      recipientName: 'Aviance User',
      bodyParagraphs: ['Your account is ready.'],
      ctaLabel: 'Activate account',
      ctaUrl: 'https://aviance-training-center.vercel.app/activate/ABCD-EFGH',
    });

    assert.ok(
      email.html.includes(
        'src="https://aviance-training-center.vercel.app/assets/aistudio/AVIANCEGHANA_4662d3c8.jpg"'
      )
    );
    assert.ok(!email.html.includes('127.0.0.1:3000'));
  } finally {
    for (const key of keys) {
      const value = previous[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
