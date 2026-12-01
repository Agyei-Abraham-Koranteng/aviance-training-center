import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import * as webPush from 'web-push';
import {
  buildBrandedEmail,
  getEmailProviderConfiguration,
  interpolateTemplate,
  sendTransactionalEmail,
} from './emailTemplates.ts';

export type NotificationCategory =
  | 'courseAssignments'
  | 'trainingSchedules'
  | 'trainingReminders'
  | 'learningMaterials'
  | 'assessmentsDeadlines'
  | 'resultsPublished'
  | 'certificatesIssued'
  | 'announcements'
  | 'accountSecurity';

export type ReminderIntervalCode = '7d' | '3d' | '1d' | '2h';

export interface NotificationPreferenceSettings {
  pushEnabled: boolean;
  emailEnabled: boolean;
  inAppEnabled: boolean;
  categories: Record<NotificationCategory, boolean>;
}

export interface NotificationRecipientInput {
  uid: string;
  email?: string | null;
  fullName?: string | null;
  role?: string | null;
  departmentName?: string | null;
}

export interface EnqueueNotificationInput {
  eventType: string;
  category?: NotificationCategory;
  priority?: 'normal' | 'high' | 'urgent';
  recipients: NotificationRecipientInput[];
  title: string;
  message: string;
  linkUrl?: string | null;
  emailSubject?: string;
  emailHeading?: string;
  emailParagraphs?: string[];
  highlightLabel?: string;
  highlightValue?: string;
  ctaLabel?: string;
  variables?: Record<string, string | number | null | undefined>;
  channels?: { email?: boolean; push?: boolean };
  idempotencyScope?: string;
  gmailAccessToken?: string | null;
}

export interface SessionSyncInput {
  sessionId: string;
  courseId: string;
  courseCode?: string | null;
  courseTitle: string;
  sessionTitle: string;
  startTime: string;
  endTime: string;
  venueName?: string | null;
  trainerName?: string | null;
  status: string;
  recipients: NotificationRecipientInput[];
}

export interface EmailPushTemplateConfig {
  eventType: string;
  label: string;
  category: NotificationCategory;
  emailSubject: string;
  emailHeading: string;
  emailBody: string;
  ctaLabel: string;
  pushTitle: string;
  pushPrivacyBody: string;
  defaultLinkUrl: string;
  updatedAt: string;
}

export const DEFAULT_PREFERENCES: NotificationPreferenceSettings = {
  pushEnabled: true,
  emailEnabled: true,
  inAppEnabled: true,
  categories: {
    courseAssignments: true,
    trainingSchedules: true,
    trainingReminders: true,
    learningMaterials: true,
    assessmentsDeadlines: true,
    resultsPublished: true,
    certificatesIssued: true,
    announcements: true,
    accountSecurity: true, // mandatory security communications cannot be disabled
  },
};

export const REMINDER_OFFSET_MS: Record<ReminderIntervalCode, number> = {
  '7d': 7 * 24 * 60 * 60 * 1000,
  '3d': 3 * 24 * 60 * 60 * 1000,
  '1d': 24 * 60 * 60 * 1000,
  '2h': 2 * 60 * 60 * 1000,
};

export const RETRY_BACKOFF_MS = [30_000, 2 * 60_000, 10 * 60_000, 30 * 60_000];
export const MAX_DELIVERY_ATTEMPTS = 4;

export const DEFAULT_TEMPLATE_CATALOG: Record<string, EmailPushTemplateConfig> = {
  course_assigned: {
    eventType: 'course_assigned',
    label: 'Course Assignment & Enrolment',
    category: 'courseAssignments',
    emailSubject: 'Aviance Training Enrolment: {{courseCode}} — {{courseTitle}}',
    emailHeading: 'You Have Been Enrolled in a Training Programme',
    emailBody:
      'You have been assigned to {{courseCode}} — {{courseTitle}}.\nPlease review the training schedule, course syllabus, and preparatory learning materials in your Aviance Training Portal.',
    ctaLabel: 'Open My Courses',
    pushTitle: 'Aviance Ghana Training',
    pushPrivacyBody: 'You have a new course assignment. Sign in to view details.',
    defaultLinkUrl: '/portal/my-courses',
    updatedAt: new Date(0).toISOString(),
  },
  upcoming_training: {
    eventType: 'upcoming_training',
    label: 'Training Session Scheduled',
    category: 'trainingSchedules',
    emailSubject: 'Training Session Scheduled: {{sessionTitle}} ({{courseTitle}})',
    emailHeading: 'New Training Session Scheduled',
    emailBody:
      'A session for {{courseTitle}} has been scheduled: {{sessionTitle}}.\nTime (Africa/Accra): {{startTime}} | Venue: {{venueName}} | Instructor: {{trainerName}}.',
    ctaLabel: 'View Training Calendar',
    pushTitle: 'Training Schedule Notice',
    pushPrivacyBody: 'A new training session has been scheduled. Sign in to view details.',
    defaultLinkUrl: '/portal/calendar',
    updatedAt: new Date(0).toISOString(),
  },
  schedule_changed: {
    eventType: 'schedule_changed',
    label: 'Training Schedule / Venue / Trainer Updated',
    category: 'trainingSchedules',
    emailSubject: 'Schedule Update: {{sessionTitle}} ({{courseTitle}})',
    emailHeading: 'Training Session Schedule Updated',
    emailBody:
      'Details for {{sessionTitle}} ({{courseTitle}}) have been updated.\nUpdated Time (Africa/Accra): {{startTime}} | Venue: {{venueName}} | Instructor: {{trainerName}}.',
    ctaLabel: 'Check Updated Schedule',
    pushTitle: 'Training Schedule Updated',
    pushPrivacyBody: 'A scheduled training session has been updated. Sign in to view details.',
    defaultLinkUrl: '/portal/calendar',
    updatedAt: new Date(0).toISOString(),
  },
  session_cancelled: {
    eventType: 'session_cancelled',
    label: 'Training Session Cancelled',
    category: 'trainingSchedules',
    emailSubject: 'Session Cancelled: {{sessionTitle}} ({{courseTitle}})',
    emailHeading: 'Training Session Cancelled',
    emailBody:
      'Please note that the training session "{{sessionTitle}}" for {{courseTitle}} originally scheduled for {{startTime}} has been cancelled.\nCheck your Training Calendar for future cohort dates.',
    ctaLabel: 'View Training Calendar',
    pushTitle: 'Training Schedule Notice',
    pushPrivacyBody: 'A training schedule update requires your attention. Sign in to view details.',
    defaultLinkUrl: '/portal/calendar',
    updatedAt: new Date(0).toISOString(),
  },
  training_reminder: {
    eventType: 'training_reminder',
    label: 'Automated Training Reminder',
    category: 'trainingReminders',
    emailSubject: 'Reminder: {{sessionTitle}} starts in {{intervalLabel}}',
    emailHeading: 'Upcoming Training Session Reminder',
    emailBody:
      'This is an automated reminder that "{{sessionTitle}}" ({{courseTitle}}) is scheduled to begin in {{intervalLabel}}.\nDate & Time (Africa/Accra): {{startTime}} | Venue: {{venueName}}.',
    ctaLabel: 'Open Training Calendar',
    pushTitle: 'Upcoming Training Reminder',
    pushPrivacyBody: 'You have an upcoming scheduled training session. Sign in to view details.',
    defaultLinkUrl: '/portal/calendar',
    updatedAt: new Date(0).toISOString(),
  },
  material_uploaded: {
    eventType: 'material_uploaded',
    label: 'New Learning Material Published',
    category: 'learningMaterials',
    emailSubject: 'New Learning Material: {{materialTitle}} ({{courseTitle}})',
    emailHeading: 'New Course Learning Material Available',
    emailBody:
      'New training material ("{{materialTitle}}") has been uploaded to {{courseTitle}}.\nSign in to the portal to review or download this resource before your session.',
    ctaLabel: 'Open Course Materials',
    pushTitle: 'New Learning Material',
    pushPrivacyBody: 'New learning material has been published for your course. Sign in to view details.',
    defaultLinkUrl: '/portal/materials',
    updatedAt: new Date(0).toISOString(),
  },
  assessment_deadline: {
    eventType: 'assessment_deadline',
    label: 'Assessment Created / Deadline Notice',
    category: 'assessmentsDeadlines',
    emailSubject: 'Assessment Notice: {{assessmentTitle}} ({{courseTitle}})',
    emailHeading: 'Training Assessment Scheduled',
    emailBody:
      'An assessment ("{{assessmentTitle}}") has been published for {{courseTitle}} scheduled on {{assessmentDate}}.\nReview instructions and preparation materials inside your portal.',
    ctaLabel: 'View Course Details',
    pushTitle: 'Assessment Notice',
    pushPrivacyBody: 'You have a new training assessment update. Sign in to view details.',
    defaultLinkUrl: '/portal/my-courses',
    updatedAt: new Date(0).toISOString(),
  },
  results_published: {
    eventType: 'results_published',
    label: 'Assessment Results Published',
    category: 'resultsPublished',
    emailSubject: 'Assessment Results Published: {{courseTitle}}',
    emailHeading: 'Your Assessment Result Is Available',
    emailBody:
      'Your evaluation for "{{assessmentTitle}}" in {{courseTitle}} has been published by your instructor.\nFor your privacy, exact scores and feedback are available inside your authenticated portal.',
    ctaLabel: 'View My Results',
    pushTitle: 'Aviance Ghana Training',
    pushPrivacyBody: 'You have a new assessment result update. Sign in to view details.',
    defaultLinkUrl: '/portal/results',
    updatedAt: new Date(0).toISOString(),
  },
  certificate_issued: {
    eventType: 'certificate_issued',
    label: 'Training Certificate Issued',
    category: 'certificatesIssued',
    emailSubject: 'Training Certificate Issued: {{courseTitle}}',
    emailHeading: 'Congratulations — Certificate Issued',
    emailBody:
      'Your official Aviance Ghana Training Centre certificate for {{courseTitle}} has been issued.\nSign in to download your PDF certificate or share your verification code.',
    ctaLabel: 'Download My Certificate',
    pushTitle: 'Aviance Ghana Training',
    pushPrivacyBody: 'Your training certificate is ready. Sign in to view details.',
    defaultLinkUrl: '/portal/certificates',
    updatedAt: new Date(0).toISOString(),
  },
  admin_announcement: {
    eventType: 'admin_announcement',
    label: 'Administrative Announcement',
    category: 'announcements',
    emailSubject: 'Aviance Training Notice: {{title}}',
    emailHeading: '{{title}}',
    emailBody: '{{message}}',
    ctaLabel: 'Open Notification Centre',
    pushTitle: 'Aviance Training Announcement',
    pushPrivacyBody: 'You have a new administrative announcement. Sign in to view details.',
    defaultLinkUrl: '/portal/notifications',
    updatedAt: new Date(0).toISOString(),
  },
  account_created: {
    eventType: 'account_created',
    label: 'Account Invitation Provisioned',
    category: 'accountSecurity',
    emailSubject: 'Aviance Ghana Training Centre — Account Activation Code ({{code}})',
    emailHeading: 'Activate Your Training Portal Account',
    emailBody:
      'Your Aviance Ghana Staff Training & Development Portal account has been provisioned. Use your one-time activation code to verify your Google email and activate portal access.',
    ctaLabel: 'Activate Portal Account',
    pushTitle: 'Aviance Account Security',
    pushPrivacyBody: 'Important account security notice. Sign in to view details.',
    defaultLinkUrl: '/activate',
    updatedAt: new Date(0).toISOString(),
  },
  account_activated: {
    eventType: 'account_activated',
    label: 'Account Activated Confirmation',
    category: 'accountSecurity',
    emailSubject: 'Aviance Ghana Training Portal — Account Activated',
    emailHeading: 'Your Training Portal Account Is Now Active',
    emailBody:
      'Welcome to the Aviance Ghana Staff Training & Development Management System. Your account is now active and you can configure push and email notification preferences anytime.',
    ctaLabel: 'Open Training Portal',
    pushTitle: 'Aviance Account Active',
    pushPrivacyBody: 'Your portal account is active. Sign in to view your workspace.',
    defaultLinkUrl: '/portal',
    updatedAt: new Date(0).toISOString(),
  },
  account_suspended: {
    eventType: 'account_suspended',
    label: 'Account Status Security Update',
    category: 'accountSecurity',
    emailSubject: 'Aviance Ghana Training Portal — Account Status Update',
    emailHeading: 'Portal Account Access Status Changed',
    emailBody:
      'Your Aviance Ghana Training Portal account access status has changed to {{status}}.\nIf you believe this was unexpected, contact a Training Administrator or Super Administrator.',
    ctaLabel: 'Portal Access Information',
    pushTitle: 'Account Security Notice',
    pushPrivacyBody: 'There is an important update regarding your portal account.',
    defaultLinkUrl: '/portal/profile',
    updatedAt: new Date(0).toISOString(),
  },
};

export function inferCategoryFromEventType(eventType: string): NotificationCategory {
  switch (eventType) {
    case 'course_assigned':
      return 'courseAssignments';
    case 'upcoming_training':
    case 'schedule_changed':
    case 'session_cancelled':
      return 'trainingSchedules';
    case 'training_reminder':
      return 'trainingReminders';
    case 'material_uploaded':
      return 'learningMaterials';
    case 'assessment_deadline':
      return 'assessmentsDeadlines';
    case 'results_published':
      return 'resultsPublished';
    case 'certificate_issued':
      return 'certificatesIssued';
    case 'account_created':
    case 'account_activated':
    case 'account_suspended':
    case 'account_security':
      return 'accountSecurity';
    case 'admin_announcement':
    default:
      return 'announcements';
  }
}

export function sanitizeDestinationUrl(rawUrl: string | null | undefined, fallback = '/portal/notifications'): string {
  const candidate = String(rawUrl || '').trim();
  if (!candidate) return fallback;
  if (candidate.startsWith('//') || candidate.includes('\\') || /[\r\n]/.test(candidate)) {
    return fallback;
  }
  if (candidate.startsWith('/portal') || candidate.startsWith('/activate')) {
    return candidate;
  }
  try {
    const parsed = new URL(candidate);
    if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      (parsed.pathname.startsWith('/portal') || parsed.pathname.startsWith('/activate'))) {
      return `${parsed.pathname}${parsed.search}`;
    }
  } catch {
    // ignore non-URL
  }
  return fallback;
}

export function buildPrivacySafePushPayload(params: {
  eventType: string;
  title?: string;
  linkUrl?: string | null;
  templates?: Record<string, EmailPushTemplateConfig>;
}): { title: string; body: string; url: string; icon: string; badge: string; tag: string; timestamp: number } {
  const catalog = params.templates || DEFAULT_TEMPLATE_CATALOG;
  const tpl = catalog[params.eventType];
  const safeUrl = sanitizeDestinationUrl(params.linkUrl, tpl?.defaultLinkUrl || '/portal/notifications');

  // Lock-screen notifications NEVER disclose exam marks, personal health/HR records, codes, or private notes.
  const title = tpl?.pushTitle || 'Aviance Ghana Training';
  const body =
    tpl?.pushPrivacyBody || 'You have a new training portal update. Sign in to view details.';

  return {
    title,
    body,
    url: safeUrl,
    icon: '/pwa-192x192.png',
    badge: '/badge-96x96.png',
    tag: `aviance-${params.eventType}`,
    timestamp: Date.now(),
  };
}

export function normalizePreferences(raw: Partial<NotificationPreferenceSettings> | null | undefined): NotificationPreferenceSettings {
  const categories = {
    ...DEFAULT_PREFERENCES.categories,
    ...(raw?.categories || {}),
    accountSecurity: true, // Always enforced
  };
  return {
    pushEnabled: raw?.pushEnabled !== undefined ? Boolean(raw.pushEnabled) : true,
    emailEnabled: raw?.emailEnabled !== undefined ? Boolean(raw.emailEnabled) : true,
    inAppEnabled: raw?.inAppEnabled !== undefined ? Boolean(raw.inAppEnabled) : true,
    categories,
  };
}

export function maskEmail(email: string | null | undefined): string {
  const val = String(email || '').trim();
  const at = val.indexOf('@');
  if (at <= 1) return val ? `***${val.slice(at)}` : '—';
  return `${val.slice(0, 2)}***${val.slice(at)}`;
}

export function resolveBasePortalOrigin(): string {
  const candidate = String(process.env.APP_URL || '').trim();
  if (candidate && candidate !== 'MY_APP_URL') {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // ignore invalid APP_URL
    }
  }
  return 'http://localhost:3000';
}

export function formatAccraDateTimeServer(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Accra',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d) + ' GMT';
}

export function hashEndpoint(endpoint: string): string {
  return crypto.createHash('sha256').update(endpoint).digest('hex');
}

export interface NotificationEngineOptions {
  dbPath?: string;
  pushSender?: (
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payloadJson: string
  ) => Promise<{ statusCode: number }>;
  emailSender?: typeof sendTransactionalEmail;
}

export class NotificationEngine {
  private db: DatabaseSync;
  private vapidPublicKey = '';
  private vapidPrivateKey = '';
  private vapidSubject = 'mailto:training@avianceghana.com';
  private customPushSender?: NotificationEngineOptions['pushSender'];
  private customEmailSender: typeof sendTransactionalEmail;
  private processingLock = false;

  constructor(options: NotificationEngineOptions = {}) {
    const resolvedPath =
      options.dbPath ||
      process.env.NOTIFICATION_SQLITE_PATH ||
      path.resolve(process.cwd(), '.data', 'notifications.sqlite');

    if (resolvedPath !== ':memory:') {
      fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    }

    this.db = new DatabaseSync(resolvedPath);
    this.customPushSender = options.pushSender;
    this.customEmailSender = options.emailSender || sendTransactionalEmail;
    this.initSchema();
    this.initVapid();
    this.ensureDefaultConfigs();
  }

  private initSchema() {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS notification_config (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id TEXT PRIMARY KEY,
        user_uid TEXT NOT NULL,
        user_email TEXT,
        device_label TEXT NOT NULL,
        platform TEXT,
        browser TEXT,
        endpoint TEXT NOT NULL,
        endpoint_hash TEXT NOT NULL,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        failure_count INTEGER NOT NULL DEFAULT 0,
        last_success_at TEXT,
        last_error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(user_uid, endpoint_hash)
      );

      CREATE INDEX IF NOT EXISTS idx_push_sub_user ON push_subscriptions(user_uid, status);

      CREATE TABLE IF NOT EXISTS user_preferences_mirror (
        user_uid TEXT PRIMARY KEY,
        email TEXT,
        full_name TEXT,
        role TEXT,
        department_name TEXT,
        push_enabled INTEGER NOT NULL DEFAULT 1,
        email_enabled INTEGER NOT NULL DEFAULT 1,
        in_app_enabled INTEGER NOT NULL DEFAULT 1,
        categories_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notification_deliveries (
        id TEXT PRIMARY KEY,
        idempotency_key TEXT UNIQUE,
        event_type TEXT NOT NULL,
        category TEXT NOT NULL,
        channel TEXT NOT NULL,
        recipient_uid TEXT,
        recipient_email TEXT,
        recipient_email_masked TEXT,
        recipient_name TEXT,
        title TEXT NOT NULL,
        email_subject TEXT,
        email_html TEXT,
        email_text TEXT,
        push_title TEXT,
        push_body TEXT,
        link_url TEXT,
        priority TEXT NOT NULL DEFAULT 'normal',
        status TEXT NOT NULL DEFAULT 'queued',
        provider TEXT,
        provider_message_id TEXT,
        attempt_count INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 4,
        next_retry_at TEXT,
        last_error TEXT,
        bounce_type TEXT,
        gmail_token_ephemeral TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        delivered_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_deliveries_queue ON notification_deliveries(status, next_retry_at);
      CREATE INDEX IF NOT EXISTS idx_deliveries_created ON notification_deliveries(created_at);

      CREATE TABLE IF NOT EXISTS scheduled_reminders (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        course_id TEXT NOT NULL,
        course_title TEXT NOT NULL,
        session_title TEXT NOT NULL,
        start_time TEXT NOT NULL,
        venue_name TEXT,
        trainer_name TEXT,
        interval_code TEXT NOT NULL,
        trigger_at TEXT NOT NULL,
        recipients_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_reminders_due ON scheduled_reminders(status, trigger_at);
      CREATE INDEX IF NOT EXISTS idx_reminders_session ON scheduled_reminders(session_id);

      CREATE TABLE IF NOT EXISTS scheduled_announcements (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        priority TEXT NOT NULL DEFAULT 'normal',
        target_role TEXT,
        target_department TEXT,
        recipients_json TEXT NOT NULL,
        channels_json TEXT NOT NULL,
        scheduled_for TEXT NOT NULL,
        expires_at TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        created_by_uid TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_ann_due ON scheduled_announcements(status, scheduled_for);
    `);
  }

  private initVapid() {
    const envPublic = String(process.env.VAPID_PUBLIC_KEY || '').trim();
    const envPrivate = String(process.env.VAPID_PRIVATE_KEY || '').trim();
    const envSubject = String(process.env.VAPID_SUBJECT || 'mailto:training@avianceghana.com').trim();
    this.vapidSubject = envSubject.startsWith('mailto:') || envSubject.startsWith('https://')
      ? envSubject
      : 'mailto:training@avianceghana.com';

    if (envPublic && envPrivate) {
      this.vapidPublicKey = envPublic;
      this.vapidPrivateKey = envPrivate;
    } else {
      const row = this.db
        .prepare('SELECT value_json FROM notification_config WHERE key = ?')
        .get('vapid_keys') as { value_json: string } | undefined;
      if (row) {
        const parsed = JSON.parse(row.value_json) as { publicKey: string; privateKey: string };
        this.vapidPublicKey = parsed.publicKey;
        this.vapidPrivateKey = parsed.privateKey;
      } else {
        const generated = webPush.generateVAPIDKeys();
        this.vapidPublicKey = generated.publicKey;
        this.vapidPrivateKey = generated.privateKey;
        const now = new Date().toISOString();
        this.db
          .prepare('INSERT INTO notification_config (key, value_json, updated_at) VALUES (?, ?, ?)')
          .run('vapid_keys', JSON.stringify(generated), now);
      }
    }

    webPush.setVapidDetails(this.vapidSubject, this.vapidPublicKey, this.vapidPrivateKey);
  }

  private ensureDefaultConfigs() {
    const now = new Date().toISOString();
    const existingIntervals = this.db
      .prepare('SELECT key FROM notification_config WHERE key = ?')
      .get('reminder_intervals');
    if (!existingIntervals) {
      this.db
        .prepare('INSERT INTO notification_config (key, value_json, updated_at) VALUES (?, ?, ?)')
        .run('reminder_intervals', JSON.stringify(['7d', '3d', '1d', '2h']), now);
    }

    const existingTemplates = this.db
      .prepare('SELECT key FROM notification_config WHERE key = ?')
      .get('templates');
    if (!existingTemplates) {
      this.db
        .prepare('INSERT INTO notification_config (key, value_json, updated_at) VALUES (?, ?, ?)')
        .run('templates', JSON.stringify(DEFAULT_TEMPLATE_CATALOG), now);
    }
  }

  close() {
    this.db.close();
  }

  getVapidPublicKey(): string {
    return this.vapidPublicKey;
  }

  getReminderIntervals(): ReminderIntervalCode[] {
    const row = this.db
      .prepare('SELECT value_json FROM notification_config WHERE key = ?')
      .get('reminder_intervals') as { value_json: string } | undefined;
    if (!row) return ['7d', '3d', '1d', '2h'];
    try {
      const parsed = JSON.parse(row.value_json);
      return Array.isArray(parsed)
        ? parsed.filter((v): v is ReminderIntervalCode => v in REMINDER_OFFSET_MS)
        : ['7d', '3d', '1d', '2h'];
    } catch {
      return ['7d', '3d', '1d', '2h'];
    }
  }

  setReminderIntervals(intervals: ReminderIntervalCode[]) {
    const unique = Array.from(new Set(intervals)).filter((v) => v in REMINDER_OFFSET_MS);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO notification_config (key, value_json, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
      )
      .run('reminder_intervals', JSON.stringify(unique), now);
    return unique;
  }

  getTemplates(): Record<string, EmailPushTemplateConfig> {
    const row = this.db
      .prepare('SELECT value_json FROM notification_config WHERE key = ?')
      .get('templates') as { value_json: string } | undefined;
    if (!row) return { ...DEFAULT_TEMPLATE_CATALOG };
    try {
      return { ...DEFAULT_TEMPLATE_CATALOG, ...JSON.parse(row.value_json) };
    } catch {
      return { ...DEFAULT_TEMPLATE_CATALOG };
    }
  }

  updateTemplate(
    eventType: string,
    patch: Partial<Omit<EmailPushTemplateConfig, 'eventType' | 'updatedAt'>>
  ): EmailPushTemplateConfig {
    const templates = this.getTemplates();
    const base = templates[eventType] || {
      eventType,
      label: eventType.replace(/_/g, ' '),
      category: inferCategoryFromEventType(eventType),
      emailSubject: 'Aviance Ghana Training Notification',
      emailHeading: 'Training Portal Notification',
      emailBody: '{{message}}',
      ctaLabel: 'Open Portal',
      pushTitle: 'Aviance Ghana Training',
      pushPrivacyBody: 'You have a new training update. Sign in to view details.',
      defaultLinkUrl: '/portal/notifications',
      updatedAt: new Date().toISOString(),
    };
    const updated: EmailPushTemplateConfig = {
      ...base,
      ...patch,
      eventType,
      updatedAt: new Date().toISOString(),
    };
    templates[eventType] = updated;
    this.db
      .prepare(
        `INSERT INTO notification_config (key, value_json, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
      )
      .run('templates', JSON.stringify(templates), updated.updatedAt);
    return updated;
  }

  upsertUserPreferences(params: {
    userUid: string;
    email?: string | null;
    fullName?: string | null;
    role?: string | null;
    departmentName?: string | null;
    preferences: Partial<NotificationPreferenceSettings>;
  }): NotificationPreferenceSettings {
    const normalized = normalizePreferences(params.preferences);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO user_preferences_mirror
          (user_uid, email, full_name, role, department_name, push_enabled, email_enabled, in_app_enabled, categories_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_uid) DO UPDATE SET
           email = COALESCE(excluded.email, user_preferences_mirror.email),
           full_name = COALESCE(excluded.full_name, user_preferences_mirror.full_name),
           role = COALESCE(excluded.role, user_preferences_mirror.role),
           department_name = COALESCE(excluded.department_name, user_preferences_mirror.department_name),
           push_enabled = excluded.push_enabled,
           email_enabled = excluded.email_enabled,
           in_app_enabled = excluded.in_app_enabled,
           categories_json = excluded.categories_json,
           updated_at = excluded.updated_at`
      )
      .run(
        params.userUid,
        params.email || null,
        params.fullName || null,
        params.role || null,
        params.departmentName || null,
        normalized.pushEnabled ? 1 : 0,
        normalized.emailEnabled ? 1 : 0,
        normalized.inAppEnabled ? 1 : 0,
        JSON.stringify(normalized.categories),
        now
      );
    return normalized;
  }

  getUserPreferences(userUid: string): NotificationPreferenceSettings {
    const row = this.db
      .prepare('SELECT push_enabled, email_enabled, in_app_enabled, categories_json FROM user_preferences_mirror WHERE user_uid = ?')
      .get(userUid) as
      | {
          push_enabled: number;
          email_enabled: number;
          in_app_enabled: number;
          categories_json: string;
        }
      | undefined;
    if (!row) return normalizePreferences(DEFAULT_PREFERENCES);
    try {
      return normalizePreferences({
        pushEnabled: Boolean(row.push_enabled),
        emailEnabled: Boolean(row.email_enabled),
        inAppEnabled: Boolean(row.in_app_enabled),
        categories: JSON.parse(row.categories_json),
      });
    } catch {
      return normalizePreferences(DEFAULT_PREFERENCES);
    }
  }

  savePushSubscription(params: {
    userUid: string;
    userEmail: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    deviceLabel: string;
    platform?: string;
    browser?: string;
  }): { id: string; deviceLabel: string; status: string } {
    const now = new Date().toISOString();
    const eHash = hashEndpoint(params.endpoint);
    const existing = this.db
      .prepare('SELECT id FROM push_subscriptions WHERE user_uid = ? AND endpoint_hash = ?')
      .get(params.userUid, eHash) as { id: string } | undefined;
    const id = existing?.id || `sub-${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;

    if (existing) {
      this.db
        .prepare(
          `UPDATE push_subscriptions SET
             user_email = ?, device_label = ?, platform = ?, browser = ?,
             endpoint = ?, p256dh = ?, auth = ?, status = 'active',
             failure_count = 0, last_error = NULL, updated_at = ?
           WHERE id = ?`
        )
        .run(
          params.userEmail,
          params.deviceLabel.slice(0, 120),
          (params.platform || 'Unknown').slice(0, 60),
          (params.browser || 'Browser').slice(0, 60),
          params.endpoint,
          params.p256dh,
          params.auth,
          now,
          id
        );
    } else {
      this.db
        .prepare(
          `INSERT INTO push_subscriptions
            (id, user_uid, user_email, device_label, platform, browser, endpoint, endpoint_hash, p256dh, auth, status, failure_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 0, ?, ?)`
        )
        .run(
          id,
          params.userUid,
          params.userEmail,
          params.deviceLabel.slice(0, 120),
          (params.platform || 'Unknown').slice(0, 60),
          (params.browser || 'Browser').slice(0, 60),
          params.endpoint,
          eHash,
          params.p256dh,
          params.auth,
          now,
          now
        );
    }
    return { id, deviceLabel: params.deviceLabel, status: 'active' };
  }

  listUserSubscriptionsSanitized(userUid: string) {
    // Privacy & security: NEVER return raw endpoint URLs, p256dh, or auth secrets to client APIs
    const rows = this.db
      .prepare(
        `SELECT id, device_label, platform, browser, status, failure_count, last_success_at, last_error, created_at, updated_at
         FROM push_subscriptions
         WHERE user_uid = ? AND status != 'revoked'
         ORDER BY updated_at DESC`
      )
      .all(userUid) as Array<{
        id: string;
        device_label: string;
        platform: string;
        browser: string;
        status: string;
        failure_count: number;
        last_success_at: string | null;
        last_error: string | null;
        created_at: string;
        updated_at: string;
      }>;

    return rows.map((r) => ({
      id: r.id,
      deviceLabel: r.device_label,
      platform: r.platform || 'Device',
      browser: r.browser || 'Web Push',
      status: r.status,
      failureCount: r.failure_count,
      lastSuccessAt: r.last_success_at,
      lastError: r.last_error,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  revokeUserSubscription(userUid: string, subscriptionId: string): boolean {
    const row = this.db
      .prepare('SELECT id, user_uid FROM push_subscriptions WHERE id = ?')
      .get(subscriptionId) as { id: string; user_uid: string } | undefined;
    if (!row || row.user_uid !== userUid) return false;
    this.db
      .prepare(`UPDATE push_subscriptions SET status = 'revoked', updated_at = ? WHERE id = ?`)
      .run(new Date().toISOString(), subscriptionId);
    return true;
  }

  enqueueNotificationEvent(input: EnqueueNotificationInput): { queuedCount: number; skippedOptOut: number; deliveryIds: string[] } {
    const category = input.category || inferCategoryFromEventType(input.eventType);
    const isMandatorySecurity = category === 'accountSecurity';
    const templates = this.getTemplates();
    const tpl = templates[input.eventType];
    const safeLink = sanitizeDestinationUrl(input.linkUrl, tpl?.defaultLinkUrl || '/portal/notifications');
    const portalOrigin = resolveBasePortalOrigin();
    const ctaAbsoluteUrl = `${portalOrigin}${safeLink}`;

    const wantEmail = input.channels?.email !== false;
    const wantPush = input.channels?.push !== false;

    const now = new Date().toISOString();
    const deliveryIds: string[] = [];
    let queuedCount = 0;
    let skippedOptOut = 0;

    // Deduplicate recipient list per dispatch call
    const seenRecipients = new Set<string>();

    for (const recipient of input.recipients) {
      if (!recipient?.uid || seenRecipients.has(recipient.uid)) continue;
      seenRecipients.add(recipient.uid);

      const prefs = this.getUserPreferences(recipient.uid);
      const categoryEnabled = isMandatorySecurity || prefs.categories[category] !== false;

      const mirrorRow = this.db
        .prepare('SELECT email, full_name FROM user_preferences_mirror WHERE user_uid = ?')
        .get(recipient.uid) as { email?: string; full_name?: string } | undefined;

      const recipientEmail = (recipient.email || mirrorRow?.email || '').trim().toLowerCase();
      const recipientName = (recipient.fullName || mirrorRow?.full_name || recipientEmail || 'Colleague').trim();

      const vars: Record<string, string | number | null | undefined> = {
        recipientName,
        title: input.title,
        message: input.message,
        ...(input.variables || {}),
      };

      // Queue Email
      if (wantEmail && recipientEmail && (isMandatorySecurity || (prefs.emailEnabled && categoryEnabled))) {
        const idempKey = input.idempotencyScope
          ? `${input.idempotencyScope}:email:${recipient.uid}`
          : null;

        const existing = idempKey
          ? this.db.prepare('SELECT id FROM notification_deliveries WHERE idempotency_key = ?').get(idempKey)
          : null;

        if (!existing) {
          const subject = interpolateTemplate(
            input.emailSubject || tpl?.emailSubject || input.title,
            vars
          );
          const heading = interpolateTemplate(
            input.emailHeading || tpl?.emailHeading || input.title,
            vars
          );
          const paragraphs =
            input.emailParagraphs && input.emailParagraphs.length > 0
              ? input.emailParagraphs.map((p) => interpolateTemplate(p, vars))
              : interpolateTemplate(tpl?.emailBody || input.message, vars)
                  .split(/\n+/)
                  .map((s) => s.trim())
                  .filter(Boolean);

          const rendered = buildBrandedEmail({
            subject,
            heading,
            recipientName,
            bodyParagraphs: paragraphs,
            highlightLabel: input.highlightLabel,
            highlightValue: input.highlightValue,
            ctaLabel: input.ctaLabel || tpl?.ctaLabel || 'Open Training Portal',
            ctaUrl: ctaAbsoluteUrl,
            priority: input.priority || 'normal',
            unsubscribeHint: isMandatorySecurity
              ? 'This is a mandatory account security notification from Aviance Ghana Training Centre.'
              : undefined,
          });

          const deliveryId = `dlv-${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
          this.db
            .prepare(
              `INSERT INTO notification_deliveries
                (id, idempotency_key, event_type, category, channel, recipient_uid, recipient_email, recipient_email_masked,
                 recipient_name, title, email_subject, email_html, email_text, link_url, priority, status, next_retry_at, gmail_token_ephemeral, created_at, updated_at)
               VALUES (?, ?, ?, ?, 'email', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?, ?)`
            )
            .run(
              deliveryId,
              idempKey,
              input.eventType,
              category,
              recipient.uid,
              recipientEmail,
              maskEmail(recipientEmail),
              recipientName,
              input.title.slice(0, 180),
              rendered.subject,
              rendered.html,
              rendered.text,
              safeLink,
              input.priority || 'normal',
              now,
              input.gmailAccessToken || null,
              now,
              now
            );
          deliveryIds.push(deliveryId);
          queuedCount += 1;
        }
      } else if (wantEmail && recipientEmail && !(isMandatorySecurity || (prefs.emailEnabled && categoryEnabled))) {
        skippedOptOut += 1;
      }

      // Queue Web Push (checks active push subscriptions for user)
      if (wantPush && (isMandatorySecurity || (prefs.pushEnabled && categoryEnabled))) {
        const activeSubs = this.db
          .prepare(`SELECT id FROM push_subscriptions WHERE user_uid = ? AND status = 'active'`)
          .all(recipient.uid) as Array<{ id: string }>;

        if (activeSubs.length > 0) {
          const idempKey = input.idempotencyScope
            ? `${input.idempotencyScope}:push:${recipient.uid}`
            : null;
          const existing = idempKey
            ? this.db.prepare('SELECT id FROM notification_deliveries WHERE idempotency_key = ?').get(idempKey)
            : null;

          if (!existing) {
            const safePush = buildPrivacySafePushPayload({
              eventType: input.eventType,
              title: input.title,
              linkUrl: safeLink,
              templates,
            });
            const deliveryId = `dlv-${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
            this.db
              .prepare(
                `INSERT INTO notification_deliveries
                  (id, idempotency_key, event_type, category, channel, recipient_uid, recipient_email_masked, recipient_name,
                   title, push_title, push_body, link_url, priority, status, next_retry_at, created_at, updated_at)
                 VALUES (?, ?, ?, ?, 'push', ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?)`
              )
              .run(
                deliveryId,
                idempKey,
                input.eventType,
                category,
                recipient.uid,
                recipientEmail ? maskEmail(recipientEmail) : 'Device',
                recipientName,
                input.title.slice(0, 180),
                safePush.title,
                safePush.body,
                safePush.url,
                input.priority || 'normal',
                now,
                now,
                now
              );
            deliveryIds.push(deliveryId);
            queuedCount += 1;
          }
        }
      } else if (wantPush && !(isMandatorySecurity || (prefs.pushEnabled && categoryEnabled))) {
        skippedOptOut += 1;
      }
    }

    return { queuedCount, skippedOptOut, deliveryIds };
  }

  recordImmediateEmailDelivery(params: {
    eventType: string;
    recipientUid?: string | null;
    recipientEmail: string;
    recipientName: string;
    subject: string;
    provider: string;
    status: 'sent' | 'failed';
    messageId?: string | null;
    error?: string | null;
  }) {
    const now = new Date().toISOString();
    const id = `dlv-${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
    this.db
      .prepare(
        `INSERT INTO notification_deliveries
          (id, event_type, category, channel, recipient_uid, recipient_email, recipient_email_masked, recipient_name,
           title, email_subject, status, provider, provider_message_id, attempt_count, last_error, created_at, updated_at, delivered_at)
         VALUES (?, ?, 'accountSecurity', 'email', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`
      )
      .run(
        id,
        params.eventType,
        params.recipientUid || null,
        params.recipientEmail,
        maskEmail(params.recipientEmail),
        params.recipientName,
        params.subject.slice(0, 180),
        params.subject.slice(0, 240),
        params.status,
        params.provider,
        params.messageId || null,
        params.error || null,
        now,
        now,
        params.status === 'sent' ? now : null
      );
    return id;
  }

  syncSessionReminders(input: SessionSyncInput): { scheduledCount: number; cancelledCount: number } {
    const now = new Date();
    const nowIso = now.toISOString();

    // Cancel any existing pending reminders for this session so edits/cancellations remain clean
    const cancelRes = this.db
      .prepare(`UPDATE scheduled_reminders SET status = 'cancelled', updated_at = ? WHERE session_id = ? AND status = 'pending'`)
      .run(nowIso, input.sessionId);
    const cancelledCount = Number(cancelRes.changes || 0);

    if (input.status === 'cancelled' || input.status === 'completed') {
      return { scheduledCount: 0, cancelledCount };
    }

    const startMs = new Date(input.startTime).getTime();
    if (isNaN(startMs) || startMs <= now.getTime()) {
      return { scheduledCount: 0, cancelledCount };
    }

    const intervals = this.getReminderIntervals();
    let scheduledCount = 0;

    for (const code of intervals) {
      const offset = REMINDER_OFFSET_MS[code];
      const triggerMs = startMs - offset;
      // Do not schedule reminders for windows already far in the past (>5 mins old)
      if (triggerMs < now.getTime() - 5 * 60_000) continue;

      const reminderId = `rem-${input.sessionId}-${code}`;
      const triggerIso = new Date(Math.max(triggerMs, now.getTime())).toISOString();
      this.db
        .prepare(
          `INSERT INTO scheduled_reminders
            (id, session_id, course_id, course_title, session_title, start_time, venue_name, trainer_name, interval_code, trigger_at, recipients_json, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             course_title = excluded.course_title,
             session_title = excluded.session_title,
             start_time = excluded.start_time,
             venue_name = excluded.venue_name,
             trainer_name = excluded.trainer_name,
             trigger_at = excluded.trigger_at,
             recipients_json = excluded.recipients_json,
             status = CASE WHEN scheduled_reminders.status = 'dispatched' AND scheduled_reminders.start_time = excluded.start_time THEN 'dispatched' ELSE 'pending' END,
             updated_at = excluded.updated_at`
        )
        .run(
          reminderId,
          input.sessionId,
          input.courseId,
          input.courseTitle,
          input.sessionTitle,
          input.startTime,
          input.venueName || 'Venue TBD',
          input.trainerName || 'Assigned Instructor',
          code,
          triggerIso,
          JSON.stringify(input.recipients || []),
          nowIso,
          nowIso
        );
      scheduledCount += 1;
    }

    return { scheduledCount, cancelledCount };
  }

  scheduleOrDispatchAnnouncement(params: {
    id: string;
    title: string;
    message: string;
    priority: 'normal' | 'high' | 'urgent';
    targetRole?: string | null;
    targetDepartment?: string | null;
    recipients: NotificationRecipientInput[];
    channels: { email: boolean; push: boolean };
    scheduledFor?: string | null;
    expiresAt?: string | null;
    createdByUid: string;
  }) {
    const now = new Date();
    const nowIso = now.toISOString();
    const scheduledMs = params.scheduledFor ? new Date(params.scheduledFor).getTime() : now.getTime();
    const isDueNow = isNaN(scheduledMs) || scheduledMs <= now.getTime();

    this.db
      .prepare(
        `INSERT INTO scheduled_announcements
          (id, title, message, priority, target_role, target_department, recipients_json, channels_json, scheduled_for, expires_at, status, created_by_uid, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        params.id,
        params.title.slice(0, 180),
        params.message.slice(0, 4000),
        params.priority,
        params.targetRole || 'ALL',
        params.targetDepartment || null,
        JSON.stringify(params.recipients),
        JSON.stringify(params.channels),
        params.scheduledFor || nowIso,
        params.expiresAt || null,
        isDueNow ? 'dispatched' : 'pending',
        params.createdByUid,
        nowIso,
        nowIso
      );

    if (isDueNow) {
      return {
        scheduled: false,
        ...this.enqueueNotificationEvent({
          eventType: 'admin_announcement',
          category: 'announcements',
          priority: params.priority,
          recipients: params.recipients,
          title: params.title,
          message: params.message,
          linkUrl: '/portal/notifications',
          channels: params.channels,
          idempotencyScope: `ann-${params.id}`,
          variables: { title: params.title, message: params.message },
        }),
      };
    }

    return { scheduled: true, queuedCount: 0, skippedOptOut: 0, deliveryIds: [] };
  }

  private async deliverPushRow(row: any) {
    const subs = this.db
      .prepare(`SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_uid = ? AND status = 'active'`)
      .all(row.recipient_uid) as Array<{ id: string; endpoint: string; p256dh: string; auth: string }>;

    if (subs.length === 0) {
      return { ok: false, expiredAll: true, error: 'No active device push subscriptions remaining.' };
    }

    const payloadJson = JSON.stringify({
      title: row.push_title || 'Aviance Ghana Training',
      body: row.push_body || 'You have a new training update. Sign in to view details.',
      url: sanitizeDestinationUrl(row.link_url, '/portal/notifications'),
      icon: '/pwa-192x192.png',
      badge: '/badge-96x96.png',
      tag: `aviance-${row.event_type}`,
      timestamp: Date.now(),
    });

    const now = new Date().toISOString();
    let successCount = 0;
    let lastError = '';
    let nonExpiredFailure = false;

    for (const sub of subs) {
      try {
        if (this.customPushSender) {
          await this.customPushSender(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payloadJson
          );
        } else {
          await webPush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payloadJson,
            { TTL: 86400 }
          );
        }
        successCount += 1;
        this.db
          .prepare(`UPDATE push_subscriptions SET last_success_at = ?, failure_count = 0, last_error = NULL, updated_at = ? WHERE id = ?`)
          .run(now, now, sub.id);
      } catch (err: any) {
        const statusCode = Number(err?.statusCode || err?.code || 0);
        const msg = err?.body || err?.message || `Push error (${statusCode || 'unknown'})`;
        lastError = String(msg).slice(0, 300);

        if (statusCode === 404 || statusCode === 410) {
          // Subscription gone/uninstalled -> automatically expire and revoke
          this.db
            .prepare(`UPDATE push_subscriptions SET status = 'expired', failure_count = failure_count + 1, last_error = ?, updated_at = ? WHERE id = ?`)
            .run(`HTTP ${statusCode}: Subscription expired/unsubscribed`, now, sub.id);
        } else {
          nonExpiredFailure = true;
          this.db
            .prepare(`UPDATE push_subscriptions SET failure_count = failure_count + 1, last_error = ?, updated_at = ? WHERE id = ?`)
            .run(lastError, now, sub.id);
        }
      }
    }

    if (successCount > 0) {
      return { ok: true, expiredAll: false, error: null };
    }
    return {
      ok: false,
      expiredAll: !nonExpiredFailure,
      error: lastError || 'Web Push delivery failed.',
    };
  }

  async processTick(nowOverride?: Date): Promise<{
    remindersTriggered: number;
    announcementsTriggered: number;
    deliveriesProcessed: number;
    sent: number;
    failed: number;
    deadLettered: number;
  }> {
    if (this.processingLock) {
      return { remindersTriggered: 0, announcementsTriggered: 0, deliveriesProcessed: 0, sent: 0, failed: 0, deadLettered: 0 };
    }
    this.processingLock = true;
    const now = nowOverride || new Date();
    const nowIso = now.toISOString();

    let remindersTriggered = 0;
    let announcementsTriggered = 0;
    let deliveriesProcessed = 0;
    let sent = 0;
    let failed = 0;
    let deadLettered = 0;

    try {
      // 1. Trigger due scheduled training reminders
      const dueReminders = this.db
        .prepare(`SELECT * FROM scheduled_reminders WHERE status = 'pending' AND trigger_at <= ?`)
        .all(nowIso) as any[];

      const intervalLabels: Record<string, string> = {
        '7d': '7 days',
        '3d': '3 days',
        '1d': '24 hours',
        '2h': '2 hours',
      };

      for (const rem of dueReminders) {
        const recipients = JSON.parse(rem.recipients_json || '[]') as NotificationRecipientInput[];
        const startTimeFormatted = formatAccraDateTimeServer(rem.start_time);
        this.enqueueNotificationEvent({
          eventType: 'training_reminder',
          category: 'trainingReminders',
          priority: rem.interval_code === '2h' ? 'high' : 'normal',
          recipients,
          title: `Reminder: ${rem.session_title}`,
          message: `${rem.course_title} begins in ${intervalLabels[rem.interval_code] || rem.interval_code} (${startTimeFormatted}) at ${rem.venue_name || 'Venue TBD'}.`,
          linkUrl: '/portal/calendar',
          idempotencyScope: `rem-${rem.session_id}-${rem.interval_code}-${rem.start_time}`,
          variables: {
            courseTitle: rem.course_title,
            sessionTitle: rem.session_title,
            startTime: startTimeFormatted,
            venueName: rem.venue_name || 'Venue TBD',
            trainerName: rem.trainer_name || 'Assigned Instructor',
            intervalLabel: intervalLabels[rem.interval_code] || rem.interval_code,
          },
        });
        this.db
          .prepare(`UPDATE scheduled_reminders SET status = 'dispatched', updated_at = ? WHERE id = ?`)
          .run(nowIso, rem.id);
        remindersTriggered += 1;
      }

      // 2. Trigger due scheduled announcements
      const dueAnnouncements = this.db
        .prepare(`SELECT * FROM scheduled_announcements WHERE status = 'pending' AND scheduled_for <= ?`)
        .all(nowIso) as any[];

      for (const ann of dueAnnouncements) {
        if (ann.expires_at && new Date(ann.expires_at).getTime() <= now.getTime()) {
          this.db
            .prepare(`UPDATE scheduled_announcements SET status = 'expired', updated_at = ? WHERE id = ?`)
            .run(nowIso, ann.id);
          continue;
        }
        const recipients = JSON.parse(ann.recipients_json || '[]') as NotificationRecipientInput[];
        const channels = JSON.parse(ann.channels_json || '{"email":true,"push":true}');
        this.enqueueNotificationEvent({
          eventType: 'admin_announcement',
          category: 'announcements',
          priority: ann.priority || 'normal',
          recipients,
          title: ann.title,
          message: ann.message,
          linkUrl: '/portal/notifications',
          channels,
          idempotencyScope: `ann-${ann.id}`,
          variables: { title: ann.title, message: ann.message },
        });
        this.db
          .prepare(`UPDATE scheduled_announcements SET status = 'dispatched', updated_at = ? WHERE id = ?`)
          .run(nowIso, ann.id);
        announcementsTriggered += 1;
      }

      // 3. Deliver queued or retry-eligible failed deliveries
      const dueDeliveries = this.db
        .prepare(
          `SELECT * FROM notification_deliveries
           WHERE status IN ('queued', 'failed')
             AND (next_retry_at IS NULL OR next_retry_at <= ?)
           ORDER BY created_at ASC
           LIMIT 50`
        )
        .all(nowIso) as any[];

      for (const dlv of dueDeliveries) {
        deliveriesProcessed += 1;
        this.db
          .prepare(`UPDATE notification_deliveries SET status = 'processing', updated_at = ? WHERE id = ?`)
          .run(nowIso, dlv.id);

        const nextAttempt = Number(dlv.attempt_count || 0) + 1;
        const maxAttempts = Number(dlv.max_attempts || MAX_DELIVERY_ATTEMPTS);

        if (dlv.channel === 'email') {
          const emailRes = await this.customEmailSender({
            toEmail: dlv.recipient_email,
            subject: dlv.email_subject || dlv.title,
            html: dlv.email_html || `<p>${dlv.title}</p>`,
            text: dlv.email_text || dlv.title,
            gmailAccessToken: dlv.gmail_token_ephemeral || null,
          });

          if (emailRes.ok) {
            this.db
              .prepare(
                `UPDATE notification_deliveries SET
                   status = 'sent', provider = ?, provider_message_id = ?, attempt_count = ?,
                   last_error = NULL, gmail_token_ephemeral = NULL, delivered_at = ?, updated_at = ?
                 WHERE id = ?`
              )
              .run(emailRes.provider, emailRes.messageId || null, nextAttempt, nowIso, nowIso, dlv.id);
            sent += 1;
          } else {
            const isDead = nextAttempt >= maxAttempts || emailRes.provider === 'unconfigured';
            const backoffMs = RETRY_BACKOFF_MS[Math.min(nextAttempt - 1, RETRY_BACKOFF_MS.length - 1)];
            const retryIso = isDead ? null : new Date(now.getTime() + backoffMs).toISOString();
            const nextStatus = isDead ? 'dead_letter' : 'failed';
            this.db
              .prepare(
                `UPDATE notification_deliveries SET
                   status = ?, provider = ?, attempt_count = ?, next_retry_at = ?, last_error = ?, gmail_token_ephemeral = NULL, updated_at = ?
                 WHERE id = ?`
              )
              .run(nextStatus, emailRes.provider, nextAttempt, retryIso, emailRes.error || 'Email send failed', nowIso, dlv.id);
            if (isDead) deadLettered += 1;
            else failed += 1;
          }
        } else if (dlv.channel === 'push') {
          const pushRes = await this.deliverPushRow(dlv);
          if (pushRes.ok) {
            this.db
              .prepare(
                `UPDATE notification_deliveries SET
                   status = 'delivered', provider = 'web-push', attempt_count = ?,
                   last_error = NULL, delivered_at = ?, updated_at = ?
                 WHERE id = ?`
              )
              .run(nextAttempt, nowIso, nowIso, dlv.id);
            sent += 1;
          } else if (pushRes.expiredAll) {
            this.db
              .prepare(
                `UPDATE notification_deliveries SET
                   status = 'expired', provider = 'web-push', attempt_count = ?, last_error = ?, next_retry_at = NULL, updated_at = ?
                 WHERE id = ?`
              )
              .run(nextAttempt, pushRes.error || 'Subscription expired', nowIso, dlv.id);
            failed += 1;
          } else {
            const isDead = nextAttempt >= maxAttempts;
            const backoffMs = RETRY_BACKOFF_MS[Math.min(nextAttempt - 1, RETRY_BACKOFF_MS.length - 1)];
            const retryIso = isDead ? null : new Date(now.getTime() + backoffMs).toISOString();
            const nextStatus = isDead ? 'dead_letter' : 'failed';
            this.db
              .prepare(
                `UPDATE notification_deliveries SET
                   status = ?, provider = 'web-push', attempt_count = ?, next_retry_at = ?, last_error = ?, updated_at = ?
                 WHERE id = ?`
              )
              .run(nextStatus, nextAttempt, retryIso, pushRes.error || 'Push error', nowIso, dlv.id);
            if (isDead) deadLettered += 1;
            else failed += 1;
          }
        }
      }
    } finally {
      this.processingLock = false;
    }

    return {
      remindersTriggered,
      announcementsTriggered,
      deliveriesProcessed,
      sent,
      failed,
      deadLettered,
    };
  }

  retryDelivery(deliveryId: string): boolean {
    const row = this.db
      .prepare(`SELECT id, status FROM notification_deliveries WHERE id = ?`)
      .get(deliveryId) as { id: string; status: string } | undefined;
    if (!row) return false;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE notification_deliveries SET status = 'queued', attempt_count = 0, next_retry_at = ?, last_error = NULL, updated_at = ? WHERE id = ?`
      )
      .run(now, now, deliveryId);
    return true;
  }

  recordEmailWebhookEvent(params: {
    providerMessageId?: string | null;
    recipientEmail?: string | null;
    eventType: 'delivered' | 'bounced' | 'complained' | 'deferred';
    reason?: string | null;
  }): number {
    const now = new Date().toISOString();
    const statusMap: Record<string, string> = {
      delivered: 'delivered',
      bounced: 'failed',
      complained: 'failed',
      deferred: 'failed',
    };
    const nextStatus = statusMap[params.eventType] || 'failed';
    const bounceType =
      params.eventType === 'bounced'
        ? 'hard_bounce'
        : params.eventType === 'complained'
        ? 'spam_complaint'
        : null;

    if (params.providerMessageId) {
      const res = this.db
        .prepare(
          `UPDATE notification_deliveries SET
             status = ?, bounce_type = COALESCE(?, bounce_type),
             last_error = COALESCE(?, last_error),
             delivered_at = CASE WHEN ? = 'delivered' THEN COALESCE(delivered_at, ?) ELSE delivered_at END,
             updated_at = ?
           WHERE provider_message_id = ?`
        )
        .run(
          nextStatus,
          bounceType,
          params.reason || null,
          nextStatus,
          now,
          now,
          params.providerMessageId
        );
      if (Number(res.changes || 0) > 0) return Number(res.changes);
    }

    if (params.recipientEmail) {
      const latest = this.db
        .prepare(
          `SELECT id FROM notification_deliveries WHERE recipient_email = ? AND channel = 'email' ORDER BY created_at DESC LIMIT 1`
        )
        .get(params.recipientEmail.toLowerCase()) as { id: string } | undefined;
      if (latest) {
        this.db
          .prepare(
            `UPDATE notification_deliveries SET status = ?, bounce_type = COALESCE(?, bounce_type), last_error = COALESCE(?, last_error), updated_at = ? WHERE id = ?`
          )
          .run(nextStatus, bounceType, params.reason || null, now, latest.id);
        return 1;
      }
    }

    return 0;
  }

  getAdminOverview() {
    const deliveryStats = this.db
      .prepare(`SELECT status, channel, COUNT(*) AS count FROM notification_deliveries GROUP BY status, channel`)
      .all() as Array<{ status: string; channel: string; count: number }>;

    const countsByStatus = {
      queued: 0,
      processing: 0,
      sent: 0,
      delivered: 0,
      failed: 0,
      expired: 0,
      dead_letter: 0,
    };
    const channelTotals = { email: 0, push: 0 };

    for (const row of deliveryStats) {
      if (row.status in countsByStatus) {
        const key = row.status as keyof typeof countsByStatus;
        countsByStatus[key] += Number(row.count);
      }
      if (row.channel === 'email' || row.channel === 'push') {
        channelTotals[row.channel] += Number(row.count);
      }
    }

    const activeSubsRow = this.db
      .prepare(`SELECT COUNT(*) AS count FROM push_subscriptions WHERE status = 'active'`)
      .get() as { count: number };
    const expiredSubsRow = this.db
      .prepare(`SELECT COUNT(*) AS count FROM push_subscriptions WHERE status = 'expired'`)
      .get() as { count: number };
    const pendingRemindersRow = this.db
      .prepare(`SELECT COUNT(*) AS count FROM scheduled_reminders WHERE status = 'pending'`)
      .get() as { count: number };
    const bounceCountRow = this.db
      .prepare(`SELECT COUNT(*) AS count FROM notification_deliveries WHERE bounce_type IS NOT NULL`)
      .get() as { count: number };

    // Privacy check: Admin delivery logs expose operational telemetry ONLY (never raw subscription keys or sensitive personal content)
    const recentDeliveries = this.db
      .prepare(
        `SELECT id, event_type, category, channel, recipient_email_masked, status, provider,
                attempt_count, max_attempts, last_error, bounce_type, created_at, delivered_at
         FROM notification_deliveries
         ORDER BY created_at DESC
         LIMIT 60`
      )
      .all() as any[];

    const scheduledReminders = this.db
      .prepare(
        `SELECT id, session_id, course_title, session_title, start_time, interval_code, trigger_at, status
         FROM scheduled_reminders
         WHERE status = 'pending'
         ORDER BY trigger_at ASC
         LIMIT 30`
      )
      .all() as any[];

    const scheduledAnnouncements = this.db
      .prepare(
        `SELECT id, title, priority, target_role, target_department, scheduled_for, expires_at, status, created_at
         FROM scheduled_announcements
         ORDER BY created_at DESC
         LIMIT 25`
      )
      .all() as any[];

    return {
      stats: {
        ...countsByStatus,
        emailTotal: channelTotals.email || 0,
        pushTotal: channelTotals.push || 0,
        activePushDevices: Number(activeSubsRow?.count || 0),
        expiredPushDevices: Number(expiredSubsRow?.count || 0),
        pendingReminders: Number(pendingRemindersRow?.count || 0),
        bouncesAndComplaints: Number(bounceCountRow?.count || 0),
      },
      emailProvider: getEmailProviderConfiguration(),
      vapidConfigured: Boolean(this.vapidPublicKey && this.vapidPrivateKey),
      reminderIntervals: this.getReminderIntervals(),
      templates: Object.values(this.getTemplates()),
      recentDeliveries: recentDeliveries.map((d) => ({
        id: d.id,
        eventType: d.event_type,
        category: d.category,
        channel: d.channel,
        recipientMasked: d.recipient_email_masked || 'User',
        status: d.status,
        provider: d.provider || 'pending',
        attemptCount: d.attempt_count,
        maxAttempts: d.max_attempts,
        lastError: d.last_error,
        bounceType: d.bounce_type,
        createdAt: d.created_at,
        deliveredAt: d.delivered_at,
      })),
      scheduledReminders: scheduledReminders.map((r) => ({
        id: r.id,
        sessionId: r.session_id,
        courseTitle: r.course_title,
        sessionTitle: r.session_title,
        startTime: r.start_time,
        intervalCode: r.interval_code,
        triggerAt: r.trigger_at,
        status: r.status,
      })),
      scheduledAnnouncements: scheduledAnnouncements.map((a) => ({
        id: a.id,
        title: a.title,
        priority: a.priority,
        targetRole: a.target_role,
        targetDepartment: a.target_department,
        scheduledFor: a.scheduled_for,
        expiresAt: a.expires_at,
        status: a.status,
        createdAt: a.created_at,
      })),
    };
  }
}

let sharedEngine: NotificationEngine | null = null;
export function getNotificationEngine(): NotificationEngine {
  if (!sharedEngine) {
    sharedEngine = new NotificationEngine();
  }
  return sharedEngine;
}
