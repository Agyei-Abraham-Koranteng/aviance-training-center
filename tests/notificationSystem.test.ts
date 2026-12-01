import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NotificationEngine,
  buildPrivacySafePushPayload,
  sanitizeDestinationUrl,
} from '../src/server/notificationEngine.ts';
import { buildBrandedEmail } from '../src/server/emailTemplates.ts';

test('enqueueNotificationEvent enforces idempotency across repeated calls', () => {
  const engine = new NotificationEngine({
    dbPath: ':memory:',
    emailSender: async () => ({ ok: true, provider: 'smtp', status: 'sent', messageId: 'msg-1' }),
  });

  try {
    const first = engine.enqueueNotificationEvent({
      eventType: 'course_assigned',
      recipients: [{ uid: 'staff-1', email: 'staff1@avianceghana.com', fullName: 'Kwame Mensah' }],
      title: 'Assigned to AVSEC-101',
      message: 'Please complete AVSEC-101.',
      linkUrl: '/portal/my-courses',
      idempotencyScope: 'enrol-123',
    });
    assert.equal(first.queuedCount, 1);

    const duplicate = engine.enqueueNotificationEvent({
      eventType: 'course_assigned',
      recipients: [{ uid: 'staff-1', email: 'staff1@avianceghana.com', fullName: 'Kwame Mensah' }],
      title: 'Assigned to AVSEC-101',
      message: 'Please complete AVSEC-101.',
      linkUrl: '/portal/my-courses',
      idempotencyScope: 'enrol-123',
    });
    assert.equal(duplicate.queuedCount, 0);
  } finally {
    engine.close();
  }
});

test('user notification preferences block opted-out channels while keeping accountSecurity mandatory', () => {
  const engine = new NotificationEngine({
    dbPath: ':memory:',
    emailSender: async () => ({ ok: true, provider: 'resend', status: 'sent', messageId: 'msg-2' }),
  });

  try {
    engine.upsertUserPreferences({
      userUid: 'staff-2',
      email: 'staff2@avianceghana.com',
      fullName: 'Ama Boateng',
      preferences: {
        pushEnabled: false,
        emailEnabled: false,
        inAppEnabled: true,
        categories: {
          courseAssignments: false,
          trainingSchedules: true,
          trainingReminders: true,
          learningMaterials: true,
          assessmentsDeadlines: true,
          resultsPublished: true,
          certificatesIssued: true,
          announcements: true,
          accountSecurity: false as unknown as boolean, // attempt to disable mandatory security
        },
      },
    });

    const stored = engine.getUserPreferences('staff-2');
    assert.equal(stored.categories.accountSecurity, true);

    engine.savePushSubscription({
      userUid: 'staff-2',
      userEmail: 'staff2@avianceghana.com',
      endpoint: 'https://push.example/device-1',
      p256dh: 'dummy-p256dh-key-123456',
      auth: 'dummy-auth-key-123456',
      deviceLabel: 'Chrome on Windows',
    });

    const courseRes = engine.enqueueNotificationEvent({
      eventType: 'course_assigned',
      recipients: [{ uid: 'staff-2', email: 'staff2@avianceghana.com', fullName: 'Ama Boateng' }],
      title: 'Course Assigned',
      message: 'New course available',
    });
    assert.equal(courseRes.queuedCount, 0);
    assert.equal(courseRes.skippedOptOut, 2);

    const securityRes = engine.enqueueNotificationEvent({
      eventType: 'account_suspended',
      category: 'accountSecurity',
      recipients: [{ uid: 'staff-2', email: 'staff2@avianceghana.com', fullName: 'Ama Boateng' }],
      title: 'Account Access Suspended',
      message: 'Contact administration.',
      variables: { status: 'suspended' },
    });
    assert.equal(securityRes.queuedCount, 2); // mandatory email + push dispatched despite opt-out
  } finally {
    engine.close();
  }
});

test('privacy-safe Web Push payload excludes scores, grades, and PII', () => {
  const payload = buildPrivacySafePushPayload({
    eventType: 'results_published',
    title: 'Kwame Mensah scored 92/100 (Distinction) on Dangerous Goods Exam',
    linkUrl: '/portal/results',
  });

  assert.equal(payload.url, '/portal/results');
  assert.ok(!payload.body.includes('92/100'));
  assert.ok(!payload.body.includes('Kwame Mensah'));
  assert.ok(!payload.title.includes('92/100'));
  assert.match(payload.body, /sign in/i);
});

test('sanitizeDestinationUrl rejects open redirects and dangerous protocols', () => {
  assert.equal(sanitizeDestinationUrl('//evil.example.com/steal'), '/portal/notifications');
  assert.equal(sanitizeDestinationUrl('javascript:alert(1)'), '/portal/notifications');
  assert.equal(sanitizeDestinationUrl('https://evil.com/phish'), '/portal/notifications');
  assert.equal(sanitizeDestinationUrl('/portal/certificates?id=12'), '/portal/certificates?id=12');
  assert.equal(sanitizeDestinationUrl('/activate?code=ABCD-1234'), '/activate?code=ABCD-1234');
});

test('retry backoff transitions failed deliveries to dead_letter after max attempts and supports manual retry', async () => {
  let attempts = 0;
  const engine = new NotificationEngine({
    dbPath: ':memory:',
    emailSender: async () => {
      attempts += 1;
      return { ok: false, provider: 'smtp', status: 'failed', error: 'Transient 421 SMTP timeout' };
    },
  });

  try {
    const enq = engine.enqueueNotificationEvent({
      eventType: 'admin_announcement',
      recipients: [{ uid: 'u-1', email: 'u1@avianceghana.com', fullName: 'User One' }],
      title: 'Safety Drill',
      message: 'Terminal drill at 10:00 GMT.',
    });
    assert.equal(enq.deliveryIds.length, 1);

    const t0 = new Date('2026-12-01T08:00:00.000Z');
    await engine.processTick(t0);
    await engine.processTick(new Date(t0.getTime() + 35_000)); // after 30s backoff
    await engine.processTick(new Date(t0.getTime() + 3 * 60_000)); // after 2m backoff
    const fourth = await engine.processTick(new Date(t0.getTime() + 15 * 60_000)); // after 10m backoff

    assert.equal(attempts, 4);
    assert.equal(fourth.deadLettered, 1);

    const overview = engine.getAdminOverview();
    assert.equal(overview.stats.dead_letter, 1);
    assert.equal(overview.recentDeliveries[0].recipientMasked, 'u1***@avianceghana.com');

    assert.equal(engine.retryDelivery(enq.deliveryIds[0]), true);
    const afterRequeue = engine.getAdminOverview();
    assert.equal(afterRequeue.stats.queued, 1);
  } finally {
    engine.close();
  }
});

test('HTTP 410 Gone Web Push response automatically expires subscription without leaking keys', async () => {
  const engine = new NotificationEngine({
    dbPath: ':memory:',
    pushSender: async () => {
      const err: any = new Error('Subscription unsubscribed');
      err.statusCode = 410;
      throw err;
    },
    emailSender: async () => ({ ok: true, provider: 'smtp', status: 'sent', messageId: 'ok' }),
  });

  try {
    engine.savePushSubscription({
      userUid: 'staff-push',
      userEmail: 'push@avianceghana.com',
      endpoint: 'https://fcm.googleapis.com/fcm/send/secret-token-xyz',
      p256dh: 'secret-p256dh',
      auth: 'secret-auth',
      deviceLabel: 'iPhone Safari PWA',
      platform: 'iOS',
      browser: 'Safari',
    });

    const listBefore = engine.listUserSubscriptionsSanitized('staff-push');
    assert.equal(listBefore.length, 1);
    assert.equal((listBefore[0] as any).endpoint, undefined);
    assert.equal((listBefore[0] as any).p256dh, undefined);
    assert.equal((listBefore[0] as any).auth, undefined);

    engine.enqueueNotificationEvent({
      eventType: 'material_uploaded',
      recipients: [{ uid: 'staff-push', email: 'push@avianceghana.com', fullName: 'Staff Push' }],
      title: 'SOP Uploaded',
      message: 'New SOP added.',
      channels: { email: false, push: true },
    });

    await engine.processTick(new Date());

    const listAfter = engine.listUserSubscriptionsSanitized('staff-push');
    assert.equal(listAfter[0].status, 'expired');
  } finally {
    engine.close();
  }
});

test('scheduled training reminders fire at 2h window and are cleared when session is cancelled', async () => {
  const sentEmails: string[] = [];
  const engine = new NotificationEngine({
    dbPath: ':memory:',
    emailSender: async (params) => {
      sentEmails.push(params.toEmail);
      return { ok: true, provider: 'resend', status: 'sent', messageId: 'rem-msg' };
    },
  });

  try {
    const startIso = '2026-12-10T12:00:00.000Z';
    const sync = engine.syncSessionReminders({
      sessionId: 'ses-100',
      courseId: 'crs-1',
      courseTitle: 'Ramp Safety Operations',
      sessionTitle: 'Cohort B Practical',
      startTime: startIso,
      endTime: '2026-12-10T15:00:00.000Z',
      venueName: 'Kotoka Hangar 2',
      trainerName: 'Capt. Mensah',
      status: 'scheduled',
      recipients: [{ uid: 'trainee-1', email: 'trainee1@avianceghana.com', fullName: 'Trainee One' }],
    });

    assert.equal(sync.scheduledCount, 4); // 7d, 3d, 1d, 2h

    // Cancel session before any reminder triggers -> clears pending reminders
    const cancelSync = engine.syncSessionReminders({
      sessionId: 'ses-100',
      courseId: 'crs-1',
      courseTitle: 'Ramp Safety Operations',
      sessionTitle: 'Cohort B Practical',
      startTime: startIso,
      endTime: '2026-12-10T15:00:00.000Z',
      status: 'cancelled',
      recipients: [{ uid: 'trainee-1', email: 'trainee1@avianceghana.com', fullName: 'Trainee One' }],
    });
    assert.equal(cancelSync.cancelledCount, 4);

    // Tick at 1h before start -> no reminders fire because session was cancelled
    const resCancelled = await engine.processTick(new Date('2026-12-10T11:00:00.000Z'));
    assert.equal(resCancelled.remindersTriggered, 0);
    assert.equal(sentEmails.length, 0);
  } finally {
    engine.close();
  }
});

test('branded HTML email escapes untrusted input and webhook records bounce telemetry', () => {
  const rendered = buildBrandedEmail({
    subject: 'Update',
    heading: '<script>alert(1)</script>',
    recipientName: '<b>Bob</b>',
    bodyParagraphs: ['Click <img src=x onerror=alert(1)> for details.'],
    ctaLabel: 'Open',
    ctaUrl: 'javascript:alert(1)',
  });

  assert.ok(!rendered.html.includes('<script>'));
  assert.ok(rendered.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!rendered.html.includes('javascript:alert(1)'));

  const engine = new NotificationEngine({ dbPath: ':memory:' });
  try {
    engine.recordImmediateEmailDelivery({
      eventType: 'account_created',
      recipientEmail: 'bounced@avianceghana.com',
      recipientName: 'Bounced User',
      subject: 'Account Activation',
      provider: 'resend',
      status: 'sent',
      messageId: 'resend-msg-999',
    });

    const updated = engine.recordEmailWebhookEvent({
      providerMessageId: 'resend-msg-999',
      eventType: 'bounced',
      reason: '550 5.1.1 Mailbox unavailable',
    });
    assert.equal(updated, 1);

    const overview = engine.getAdminOverview();
    assert.equal(overview.stats.bouncesAndComplaints, 1);
    assert.equal(overview.recentDeliveries[0].bounceType, 'hard_bounce');
  } finally {
    engine.close();
  }
});
