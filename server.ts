import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import dotenv from 'dotenv';
import { z } from 'zod';
import { AuthRequest, requireAuth, requireRole } from './src/server/authMiddleware.ts';
import {
  buildBrandedEmail,
  interpolateTemplate,
  sendTransactionalEmail,
} from './src/server/emailTemplates.ts';
import {
  getNotificationEngine,
  NotificationCategory,
  ReminderIntervalCode,
  resolveBasePortalOrigin,
  sanitizeDestinationUrl,
} from './src/server/notificationEngine.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Security headers suitable for iframe-hosted AI Studio preview & production
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Sliding-window rate limiter for notification/push mutation endpoints
const rateWindowMap = new Map<string, number[]>();
function createRateLimiter(maxHits: number, windowMs: number) {
  return (req: AuthRequest, res: express.Response, next: express.NextFunction) => {
    const key = `${req.authUser?.uid || req.ip || 'anon'}:${req.path}`;
    const now = Date.now();
    const hits = (rateWindowMap.get(key) || []).filter((ts) => now - ts < windowMs);
    if (hits.length >= maxHits) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please wait briefly before retrying.' });
    }
    hits.push(now);
    rateWindowMap.set(key, hits);
    return next();
  };
}
const notifyRateLimiter = createRateLimiter(90, 60_000);
const testDispatchLimiter = createRateLimiter(12, 60_000);

// Serve uploaded media safely
const uploadDir = path.resolve(process.cwd(), 'public', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
app.use('/uploads', express.static(uploadDir));

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
};

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, engine: 'supabase' });
});

app.post(
  '/api/admin/upload',
  requireAuth,
  requireRole('SUPER_ADMIN', 'TRAINING_ADMIN', 'TRAINER'),
  async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        fileName: z.string().min(1).max(160),
        mimeType: z.string().min(3).max(120),
        base64Data: z.string().min(4),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid upload payload.' });
      }

      const ext = ALLOWED_MIME_EXT[parsed.data.mimeType.toLowerCase()];
      if (!ext) {
        return res.status(400).json({ error: 'Unsupported file type. Allowed: JPG, PNG, WEBP, SVG, PDF, DOCX, PPTX.' });
      }

      const rawBase64 = parsed.data.base64Data.includes(',')
        ? parsed.data.base64Data.split(',')[1]
        : parsed.data.base64Data;
      const buffer = Buffer.from(rawBase64, 'base64');
      if (buffer.length > 10 * 1024 * 1024) {
        return res.status(400).json({ error: 'File exceeds maximum 10MB limit.' });
      }

      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }
      const safeName = `${crypto.randomUUID()}${ext}`;
      const targetPath = path.resolve(uploadDir, safeName);
      if (!targetPath.startsWith(uploadDir + path.sep)) {
        return res.status(400).json({ error: 'Invalid file destination.' });
      }

      fs.writeFileSync(targetPath, buffer);
      const sizeKb = Math.max(1, Math.round(buffer.length / 1024));
      const sizeLabel = sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;

      return res.status(201).json({ url: `/uploads/${safeName}`, sizeLabel });
    } catch (err) {
      console.error('Upload failed:', err);
      return res.status(500).json({ error: 'File upload failed.' });
    }
  }
);

const ALLOWED_AVATAR_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

app.post('/api/profile/avatar', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      fileName: z.string().min(1).max(160),
      mimeType: z.string().min(3).max(80),
      base64Data: z.string().min(4),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid profile picture upload payload.' });
    }

    const ext = ALLOWED_AVATAR_MIME_EXT[parsed.data.mimeType.toLowerCase()];
    if (!ext) {
      return res.status(400).json({ error: 'Unsupported image format. Allowed: JPG, PNG, or WEBP.' });
    }

    const rawBase64 = parsed.data.base64Data.includes(',')
      ? parsed.data.base64Data.split(',')[1]
      : parsed.data.base64Data;
    const buffer = Buffer.from(rawBase64, 'base64');
    if (buffer.length === 0) {
      return res.status(400).json({ error: 'Uploaded image file is empty.' });
    }
    if (buffer.length > 5 * 1024 * 1024) {
      return res.status(400).json({ error: 'Profile picture exceeds maximum 5 MB limit.' });
    }

    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    const safeName = `avatar-${crypto.randomUUID()}${ext}`;
    const targetPath = path.resolve(uploadDir, safeName);
    if (!targetPath.startsWith(uploadDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid upload destination.' });
    }

    fs.writeFileSync(targetPath, buffer);
    const sizeKb = Math.max(1, Math.round(buffer.length / 1024));
    const sizeLabel = sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;

    return res.status(201).json({ url: `/uploads/${safeName}`, sizeLabel });
  } catch (err) {
    console.error('Avatar upload failed:', err);
    return res.status(500).json({ error: 'Profile picture upload failed.' });
  }
});

app.post(
  '/api/admin/users/send-activation-email',
  requireAuth,
  requireRole('SUPER_ADMIN', 'TRAINING_ADMIN'),
  notifyRateLimiter,
  async (req: AuthRequest, res) => {
    try {
      const gmailAccessToken = String(req.headers['x-gmail-token'] || '').trim();
      const schema = z.object({
        toEmail: z.string().trim().email(),
        recipientName: z.string().trim().min(1).max(160),
        activationCode: z.string().trim().min(6).max(80),
        activationUrl: z.string().trim().min(1).max(500),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid activation email parameters.' });
      }

      const parsedUrl = new URL(parsed.data.activationUrl, 'https://aviance.local');
      if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
        return res.status(400).json({ error: 'Invalid activation link URL scheme.' });
      }

      const engine = getNotificationEngine();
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
        ctaUrl: parsed.data.activationUrl,
        footerNote: 'This activation code expires in 7 days. Sign in with the Google account matching your invitation email.',
        priority: 'high',
        unsubscribeHint: 'Mandatory onboarding & account security communication.',
      });

      const sendResult = await sendTransactionalEmail({
        toEmail: parsed.data.toEmail,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        gmailAccessToken: gmailAccessToken || null,
      });

      engine.recordImmediateEmailDelivery({
        eventType: 'account_created',
        recipientEmail: parsed.data.toEmail,
        recipientName: parsed.data.recipientName,
        subject: rendered.subject,
        provider: sendResult.provider,
        status: sendResult.ok ? 'sent' : 'failed',
        messageId: sendResult.messageId,
        error: sendResult.error,
      });

      if (!sendResult.ok) {
        if (sendResult.provider === 'unconfigured') {
          return res.status(400).json({
            error: 'No server email provider configured (RESEND_API_KEY/SMTP_HOST) and Gmail sender not connected. Connect Gmail Sender or configure transactional email.',
          });
        }
        return res.status(502).json({ error: sendResult.error || 'Unable to send activation email.' });
      }

      return res.json({
        ok: true,
        provider: sendResult.provider,
        messageId: sendResult.messageId || null,
      });
    } catch (err: any) {
      console.error('Send activation email failed:', err);
      return res.status(500).json({ error: err?.message || 'Unable to send activation email.' });
    }
  }
);

// =====================================
// WEB PUSH & MULTI-CHANNEL NOTIFICATIONS
// =====================================

app.get('/api/push/vapid-public-key', requireAuth, (_req: AuthRequest, res) => {
  const engine = getNotificationEngine();
  return res.json({
    publicKey: engine.getVapidPublicKey(),
    configured: Boolean(engine.getVapidPublicKey()),
  });
});

app.get('/api/push/subscriptions', requireAuth, (req: AuthRequest, res) => {
  const engine = getNotificationEngine();
  return res.json(engine.listUserSubscriptionsSanitized(req.authUser!.uid));
});

app.post('/api/push/subscribe', requireAuth, notifyRateLimiter, (req: AuthRequest, res) => {
  const schema = z.object({
    subscription: z.object({
      endpoint: z.string().url().max(1500),
      keys: z.object({
        p256dh: z.string().min(16).max(512),
        auth: z.string().min(8).max(256),
      }),
    }),
    deviceLabel: z.string().trim().min(1).max(120).optional(),
    platform: z.string().trim().max(60).optional(),
    browser: z.string().trim().max(60).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid Web Push subscription payload.' });
  }

  const endpointUrl = new URL(parsed.data.subscription.endpoint);
  if (endpointUrl.protocol !== 'https:') {
    return res.status(400).json({ error: 'Push subscription endpoint must use HTTPS.' });
  }

  const engine = getNotificationEngine();
  const saved = engine.savePushSubscription({
    userUid: req.authUser!.uid,
    userEmail: req.authUser!.email,
    endpoint: parsed.data.subscription.endpoint,
    p256dh: parsed.data.subscription.keys.p256dh,
    auth: parsed.data.subscription.keys.auth,
    deviceLabel: parsed.data.deviceLabel || `${parsed.data.browser || 'Browser'} on ${parsed.data.platform || 'Device'}`,
    platform: parsed.data.platform,
    browser: parsed.data.browser,
  });
  return res.status(201).json(saved);
});

app.delete('/api/push/subscriptions/:id', requireAuth, notifyRateLimiter, (req: AuthRequest, res) => {
  const subId = String(req.params.id || '').trim();
  const engine = getNotificationEngine();
  const revoked = engine.revokeUserSubscription(req.authUser!.uid, subId);
  if (!revoked) {
    return res.status(404).json({ error: 'Device push subscription not found.' });
  }
  return res.json({ ok: true });
});

app.post('/api/push/test', requireAuth, testDispatchLimiter, async (req: AuthRequest, res) => {
  const engine = getNotificationEngine();
  const subs = engine.listUserSubscriptionsSanitized(req.authUser!.uid).filter((s) => s.status === 'active');
  if (subs.length === 0) {
    return res.status(400).json({ error: 'No active push subscription found on your account. Enable push notifications first.' });
  }

  engine.enqueueNotificationEvent({
    eventType: 'admin_announcement',
    category: 'accountSecurity',
    priority: 'normal',
    recipients: [{ uid: req.authUser!.uid, email: req.authUser!.email, fullName: req.authUser!.fullName }],
    title: 'Aviance Ghana Test Notification',
    message: 'Push notification delivery test.',
    linkUrl: '/portal/notifications',
    channels: { email: false, push: true },
  });

  const result = await engine.processTick();
  return res.json({
    ok: result.sent > 0,
    dispatchedDevices: subs.length,
    ...result,
  });
});

app.put('/api/notify/preferences', requireAuth, notifyRateLimiter, (req: AuthRequest, res) => {
  const schema = z.object({
    pushEnabled: z.boolean().optional(),
    emailEnabled: z.boolean().optional(),
    inAppEnabled: z.boolean().optional(),
    departmentName: z.string().max(160).nullable().optional(),
    categories: z
      .object({
        courseAssignments: z.boolean().optional(),
        trainingSchedules: z.boolean().optional(),
        trainingReminders: z.boolean().optional(),
        learningMaterials: z.boolean().optional(),
        assessmentsDeadlines: z.boolean().optional(),
        resultsPublished: z.boolean().optional(),
        certificatesIssued: z.boolean().optional(),
        announcements: z.boolean().optional(),
        accountSecurity: z.boolean().optional(),
      })
      .optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid notification preferences.' });
  }

  const engine = getNotificationEngine();
  const saved = engine.upsertUserPreferences({
    userUid: req.authUser!.uid,
    email: req.authUser!.email,
    fullName: req.authUser!.fullName,
    role: req.authUser!.role,
    departmentName: parsed.data.departmentName ?? null,
    preferences: {
      pushEnabled: parsed.data.pushEnabled,
      emailEnabled: parsed.data.emailEnabled,
      inAppEnabled: parsed.data.inAppEnabled,
      categories: parsed.data.categories as Record<NotificationCategory, boolean> | undefined,
    },
  });
  return res.json(saved);
});

app.post(
  '/api/notify/dispatch',
  requireAuth,
  requireRole('SUPER_ADMIN', 'TRAINING_ADMIN', 'TRAINER'),
  notifyRateLimiter,
  async (req: AuthRequest, res) => {
    const schema = z.object({
      eventType: z.string().min(2).max(80),
      category: z
        .enum([
          'courseAssignments',
          'trainingSchedules',
          'trainingReminders',
          'learningMaterials',
          'assessmentsDeadlines',
          'resultsPublished',
          'certificatesIssued',
          'announcements',
          'accountSecurity',
        ])
        .optional(),
      priority: z.enum(['normal', 'high', 'urgent']).optional(),
      recipients: z
        .array(
          z.object({
            uid: z.string().min(1).max(160),
            email: z.string().email().nullable().optional(),
            fullName: z.string().max(160).nullable().optional(),
            role: z.string().max(60).nullable().optional(),
            departmentName: z.string().max(120).nullable().optional(),
          })
        )
        .min(1)
        .max(500),
      title: z.string().trim().min(1).max(200),
      message: z.string().trim().min(1).max(4000),
      linkUrl: z.string().max(400).nullable().optional(),
      variables: z.record(z.string(), z.union([z.string(), z.number(), z.null()])).optional(),
      channels: z
        .object({
          email: z.boolean().optional(),
          push: z.boolean().optional(),
        })
        .optional(),
      idempotencyScope: z.string().max(160).optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid notification dispatch request.' });
    }

    const gmailAccessToken = String(req.headers['x-gmail-token'] || '').trim() || null;
    const engine = getNotificationEngine();
    const enqueueRes = engine.enqueueNotificationEvent({
      ...parsed.data,
      linkUrl: sanitizeDestinationUrl(parsed.data.linkUrl, '/portal/notifications'),
      gmailAccessToken,
    });

    // Trigger non-blocking immediate flush in background so interactive notifications arrive within ~1s
    void engine.processTick();

    return res.status(202).json({ ok: true, ...enqueueRes });
  }
);

app.post(
  '/api/notify/sessions/sync',
  requireAuth,
  requireRole('SUPER_ADMIN', 'TRAINING_ADMIN'),
  notifyRateLimiter,
  (req: AuthRequest, res) => {
    const schema = z.object({
      sessionId: z.string().min(1).max(128),
      courseId: z.string().min(1).max(128),
      courseCode: z.string().max(60).nullable().optional(),
      courseTitle: z.string().min(1).max(240),
      sessionTitle: z.string().min(1).max(240),
      startTime: z.string().min(4).max(80),
      endTime: z.string().min(4).max(80),
      venueName: z.string().max(200).nullable().optional(),
      trainerName: z.string().max(160).nullable().optional(),
      status: z.string().min(2).max(40),
      recipients: z.array(
        z.object({
          uid: z.string().min(1).max(160),
          email: z.string().email().nullable().optional(),
          fullName: z.string().max(160).nullable().optional(),
        })
      ),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid training session sync payload.' });
    }

    const engine = getNotificationEngine();
    const result = engine.syncSessionReminders(parsed.data);
    return res.json({ ok: true, ...result });
  }
);

app.get(
  '/api/notify/admin/overview',
  requireAuth,
  requireRole('SUPER_ADMIN', 'TRAINING_ADMIN'),
  (_req: AuthRequest, res) => {
    const engine = getNotificationEngine();
    return res.json(engine.getAdminOverview());
  }
);

app.post(
  '/api/notify/admin/retry/:deliveryId',
  requireAuth,
  requireRole('SUPER_ADMIN', 'TRAINING_ADMIN'),
  notifyRateLimiter,
  async (req: AuthRequest, res) => {
    const deliveryId = String(req.params.deliveryId || '').trim();
    const engine = getNotificationEngine();
    const ok = engine.retryDelivery(deliveryId);
    if (!ok) {
      return res.status(404).json({ error: 'Delivery record not found.' });
    }
    const tick = await engine.processTick();
    return res.json({ ok: true, ...tick });
  }
);

app.put(
  '/api/notify/admin/settings',
  requireAuth,
  requireRole('SUPER_ADMIN'),
  notifyRateLimiter,
  (req: AuthRequest, res) => {
    const schema = z.object({
      reminderIntervals: z.array(z.enum(['7d', '3d', '1d', '2h'])),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid reminder settings.' });
    }
    const engine = getNotificationEngine();
    const updated = engine.setReminderIntervals(parsed.data.reminderIntervals as ReminderIntervalCode[]);
    return res.json({ ok: true, reminderIntervals: updated });
  }
);

app.put(
  '/api/notify/admin/templates/:eventType',
  requireAuth,
  requireRole('SUPER_ADMIN', 'TRAINING_ADMIN'),
  notifyRateLimiter,
  (req: AuthRequest, res) => {
    const eventType = String(req.params.eventType || '').trim();
    if (!eventType || !/^[a-z0-9_]+$/.test(eventType)) {
      return res.status(400).json({ error: 'Invalid template event type.' });
    }
    const schema = z.object({
      emailSubject: z.string().trim().min(2).max(240),
      emailHeading: z.string().trim().min(2).max(240),
      emailBody: z.string().trim().min(2).max(4000),
      ctaLabel: z.string().trim().min(1).max(80),
      pushTitle: z.string().trim().min(2).max(120),
      pushPrivacyBody: z.string().trim().min(4).max(240),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid notification template fields.' });
    }
    const engine = getNotificationEngine();
    const updated = engine.updateTemplate(eventType, parsed.data);
    return res.json(updated);
  }
);

app.post(
  '/api/notify/admin/preview-email',
  requireAuth,
  requireRole('SUPER_ADMIN', 'TRAINING_ADMIN'),
  (req: AuthRequest, res) => {
    const schema = z.object({
      eventType: z.string().default('course_assigned'),
      emailSubject: z.string().optional(),
      emailHeading: z.string().optional(),
      emailBody: z.string().optional(),
      ctaLabel: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid template preview parameters.' });
    }
    const engine = getNotificationEngine();
    const tpl = engine.getTemplates()[parsed.data.eventType];
    const sampleVars = {
      recipientName: req.authUser!.fullName || 'Kwame Mensah',
      courseCode: 'AVSEC-101',
      courseTitle: 'Aviation Security & Ramp Safety Awareness',
      sessionTitle: 'Kotoka Cohort A — Briefing',
      startTime: '28 Nov 2026, 09:00 GMT',
      venueName: 'Kotoka Training Hall 1',
      trainerName: 'Capt. Akosua Boateng',
      materialTitle: 'ICAO Ramp Safety SOP Handbook v4.pdf',
      assessmentTitle: 'Final Competency Assessment',
      assessmentDate: '2026-12-05',
      intervalLabel: '24 hours',
      code: 'AV4K-9M2P',
      title: 'Mandatory Safety Briefing Notice',
      message: 'All ramp operations personnel must review the updated safety checklist prior to Friday.',
      status: 'active',
    };

    const subject = interpolateTemplate(parsed.data.emailSubject || tpl?.emailSubject || 'Aviance Training Notice', sampleVars);
    const heading = interpolateTemplate(parsed.data.emailHeading || tpl?.emailHeading || 'Aviance Training Notification', sampleVars);
    const paragraphs = interpolateTemplate(parsed.data.emailBody || tpl?.emailBody || 'Notification preview body.', sampleVars)
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const rendered = buildBrandedEmail({
      subject,
      heading,
      recipientName: sampleVars.recipientName,
      bodyParagraphs: paragraphs,
      ctaLabel: parsed.data.ctaLabel || tpl?.ctaLabel || 'Open Training Portal',
      ctaUrl: `${resolveBasePortalOrigin()}${tpl?.defaultLinkUrl || '/portal'}`,
    });

    return res.json(rendered);
  }
);

app.post(
  '/api/notify/admin/test-email',
  requireAuth,
  requireRole('SUPER_ADMIN', 'TRAINING_ADMIN'),
  testDispatchLimiter,
  async (req: AuthRequest, res) => {
    const schema = z.object({
      toEmail: z.string().trim().email().optional(),
      eventType: z.string().default('course_assigned'),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid test email payload.' });
    }

    const toEmail = parsed.data.toEmail || req.authUser!.email;
    const gmailAccessToken = String(req.headers['x-gmail-token'] || '').trim() || null;
    const engine = getNotificationEngine();
    const tpl = engine.getTemplates()[parsed.data.eventType];
    const rendered = buildBrandedEmail({
      subject: `[TEST] ${tpl?.emailSubject?.replace(/\{\{[^}]+\}\}/g, 'Sample Training') || 'Aviance Ghana Test Notification'}`,
      heading: tpl?.emailHeading?.replace(/\{\{[^}]+\}\}/g, 'Sample Training') || 'Aviance Ghana Notification Test',
      recipientName: req.authUser!.fullName || 'Administrator',
      bodyParagraphs: [
        'This is an automated verification email from the Aviance Ghana Staff Training & Development Multi-Channel Notification System.',
        'If you received this message cleanly in your inbox, transactional email delivery and Aviance template formatting are operational.',
      ],
      ctaLabel: tpl?.ctaLabel || 'Open Notification Control Centre',
      ctaUrl: `${resolveBasePortalOrigin()}/portal/notification-admin`,
    });

    const result = await sendTransactionalEmail({
      toEmail,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      gmailAccessToken,
    });

    engine.recordImmediateEmailDelivery({
      eventType: `test_${parsed.data.eventType}`,
      recipientUid: req.authUser!.uid,
      recipientEmail: toEmail,
      recipientName: req.authUser!.fullName,
      subject: rendered.subject,
      provider: result.provider,
      status: result.ok ? 'sent' : 'failed',
      messageId: result.messageId,
      error: result.error,
    });

    if (!result.ok) {
      return res.status(result.provider === 'unconfigured' ? 400 : 502).json({
        error: result.error || 'Unable to dispatch test email.',
      });
    }
    return res.json({ ok: true, provider: result.provider, messageId: result.messageId });
  }
);

app.post(
  '/api/notify/admin/announcements',
  requireAuth,
  requireRole('SUPER_ADMIN', 'TRAINING_ADMIN'),
  notifyRateLimiter,
  async (req: AuthRequest, res) => {
    const schema = z.object({
      id: z.string().min(2).max(128).optional(),
      title: z.string().trim().min(2).max(180),
      message: z.string().trim().min(2).max(4000),
      priority: z.enum(['normal', 'high', 'urgent']).default('normal'),
      targetRole: z.string().max(60).nullable().optional(),
      targetDepartment: z.string().max(120).nullable().optional(),
      recipients: z.array(
        z.object({
          uid: z.string().min(1).max(160),
          email: z.string().email().nullable().optional(),
          fullName: z.string().max(160).nullable().optional(),
        })
      ),
      channels: z.object({
        email: z.boolean().default(true),
        push: z.boolean().default(true),
      }),
      scheduledFor: z.string().max(80).nullable().optional(),
      expiresAt: z.string().max(80).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid announcement dispatch payload.' });
    }

    const engine = getNotificationEngine();
    const announcementId = parsed.data.id || `ann-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const result = engine.scheduleOrDispatchAnnouncement({
      id: announcementId,
      title: parsed.data.title,
      message: parsed.data.message,
      priority: parsed.data.priority,
      targetRole: parsed.data.targetRole,
      targetDepartment: parsed.data.targetDepartment,
      recipients: parsed.data.recipients,
      channels: parsed.data.channels,
      scheduledFor: parsed.data.scheduledFor,
      expiresAt: parsed.data.expiresAt,
      createdByUid: req.authUser!.uid,
    });

    if (!result.scheduled) {
      void engine.processTick();
    }

    return res.status(202).json({ ok: true, id: announcementId, ...result });
  }
);

app.post('/api/webhooks/email-events', (req, res) => {
  const configuredSecret = String(process.env.EMAIL_WEBHOOK_SECRET || '').trim();
  if (configuredSecret) {
    const provided = String(req.headers['x-webhook-secret'] || '').trim();
    const bufA = Buffer.from(provided);
    const bufB = Buffer.from(configuredSecret);
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }
  } else {
    return res.status(503).json({ error: 'Webhook verification secret not configured.' });
  }

  const body = req.body || {};
  const rawType = String(body.type || body.eventType || '').toLowerCase();
  const data = body.data || body;
  const providerMessageId = data.email_id || data.messageId || body.messageId || null;
  const recipientEmail = Array.isArray(data.to) ? data.to[0] : data.email || data.recipientEmail || null;

  let eventType: 'delivered' | 'bounced' | 'complained' | 'deferred' = 'delivered';
  if (rawType.includes('bounce')) eventType = 'bounced';
  else if (rawType.includes('complain') || rawType.includes('spam')) eventType = 'complained';
  else if (rawType.includes('defer') || rawType.includes('delay')) eventType = 'deferred';

  const reason = data.bounce?.message || data.reason || body.reason || null;
  const updated = getNotificationEngine().recordEmailWebhookEvent({
    providerMessageId,
    recipientEmail,
    eventType,
    reason,
  });

  return res.json({ ok: true, updated });
});

// API 404 fallback
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Centralized JSON error handler for /api
app.use('/api', (err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled API error:', err);
  if (res.headersSent) return;
  const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
  const message =
    status >= 500
      ? 'An unexpected server error occurred. Please try again shortly.'
      : err?.message || 'Request could not be processed.';
  res.status(status).json({ error: message });
});

async function startServer() {
  const engine = getNotificationEngine();

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Aviance Ghana Training Portal running on http://0.0.0.0:${PORT}`);
    // Start durable server-side notification delivery & reminder scheduler worker
    setTimeout(() => {
      void engine.processTick();
    }, 3000);
    setInterval(() => {
      void engine.processTick();
    }, 15_000);
  });
}

startServer();
