-- Email notification delivery, templates, preferences and webhook audit trail.

CREATE TABLE IF NOT EXISTS public.email_templates (
  event_type text PRIMARY KEY,
  subject_template text NOT NULL,
  heading_template text NOT NULL,
  body_template text NOT NULL,
  cta_label text NOT NULL DEFAULT 'Open Portal',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.email_preferences (
  uid text PRIMARY KEY,
  email_notifications boolean NOT NULL DEFAULT true,
  categories jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.email_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_uid text,
  recipient_email text NOT NULL,
  category text NOT NULL,
  event_type text NOT NULL,
  subject text NOT NULL,
  template_key text,
  related_type text,
  related_id text,
  idempotency_key text UNIQUE,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','processing','sent','delivered','bounced','failed','retrying','cancelled')),
  provider text,
  provider_message_id text,
  failure_reason text,
  retry_count integer NOT NULL DEFAULT 0,
  created_by_uid text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  delivered_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_notifications_status ON public.email_notifications(status);
CREATE INDEX IF NOT EXISTS idx_email_notifications_recipient ON public.email_notifications(recipient_email);
CREATE INDEX IF NOT EXISTS idx_email_notifications_related ON public.email_notifications(related_type, related_id);
CREATE INDEX IF NOT EXISTS idx_email_notifications_provider_message ON public.email_notifications(provider_message_id);

CREATE TABLE IF NOT EXISTS public.email_delivery_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid REFERENCES public.email_notifications(id) ON DELETE CASCADE,
  provider text,
  provider_message_id text,
  event_type text NOT NULL,
  recipient_email text,
  status text NOT NULL,
  failure_reason text,
  provider_payload jsonb,
  event_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(event_id)
);

CREATE INDEX IF NOT EXISTS idx_email_delivery_logs_notification ON public.email_delivery_logs(notification_id);
CREATE INDEX IF NOT EXISTS idx_email_delivery_logs_message ON public.email_delivery_logs(provider_message_id);

ALTER TABLE public.email_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_delivery_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage their own email preferences" ON public.email_preferences;
CREATE POLICY "Users manage their own email preferences"
  ON public.email_preferences FOR ALL TO authenticated
  USING (uid = (SELECT auth.uid())::text)
  WITH CHECK (uid = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS "Admins read email preferences" ON public.email_preferences;
CREATE POLICY "Admins read email preferences"
  ON public.email_preferences FOR SELECT TO authenticated
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins manage email templates" ON public.email_templates;
CREATE POLICY "Admins manage email templates"
  ON public.email_templates FOR ALL TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Users read own email notifications" ON public.email_notifications;
CREATE POLICY "Users read own email notifications"
  ON public.email_notifications FOR SELECT TO authenticated
  USING (recipient_uid = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS "Admins manage email notifications" ON public.email_notifications;
CREATE POLICY "Admins manage email notifications"
  ON public.email_notifications FOR ALL TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins read email delivery logs" ON public.email_delivery_logs;
CREATE POLICY "Admins read email delivery logs"
  ON public.email_delivery_logs FOR SELECT TO authenticated
  USING ((SELECT private.is_admin()));

INSERT INTO public.email_templates (event_type, subject_template, heading_template, body_template, cta_label)
VALUES
  ('staff_invitation', 'Aviance Ghana — Staff Portal Invitation', 'Activate Your Training Portal Account', 'Your authorised Aviance Ghana staff portal account has been provisioned. Use the secure link below to activate your account.', 'Activate Account'),
  ('account_activation', 'Aviance Ghana — Account Activated', 'Welcome to the Training Portal', 'Your Aviance Ghana staff training portal account is active.', 'Open Portal'),
  ('password_reset', 'Aviance Ghana — Password Reset', 'Reset Your Password', 'A secure password reset was requested for your account. Use the button below within the link validity period.', 'Reset Password'),
  ('course_assigned', 'Aviance Ghana — Course Assigned', 'New Course Assignment', '{{courseTitle}} has been assigned to you.', 'View Assignment'),
  ('course_enrolled', 'Aviance Ghana — Enrolment Confirmed', 'Enrolment Confirmed', 'Your enrolment in {{courseTitle}} is confirmed.', 'View Course'),
  ('schedule_created', 'Aviance Ghana — Training Schedule', 'Training Scheduled', 'A training session has been scheduled for {{courseTitle}}.', 'View Schedule'),
  ('schedule_changed', 'Aviance Ghana — Schedule Change', 'Training Schedule Updated', 'The schedule for {{courseTitle}} has changed.', 'View Schedule'),
  ('training_cancelled', 'Aviance Ghana — Training Cancelled', 'Training Session Cancelled', 'The training session for {{courseTitle}} has been cancelled.', 'View Notifications'),
  ('training_reminder', 'Aviance Ghana — Training Reminder', 'Upcoming Training Reminder', 'Your training session for {{courseTitle}} begins soon.', 'View Schedule'),
  ('material_uploaded', 'Aviance Ghana — Training Material Uploaded', 'New Training Material', 'A new training material is available for {{courseTitle}}.', 'Open Materials'),
  ('assessment_announced', 'Aviance Ghana — Assessment Announcement', 'Assessment Announced', 'An assessment for {{courseTitle}} has been announced.', 'View Assessment'),
  ('assessment_deadline', 'Aviance Ghana — Assessment Deadline', 'Assessment Deadline Reminder', 'The deadline for {{assessmentTitle}} is approaching.', 'View Assessment'),
  ('results_published', 'Aviance Ghana — Results Published', 'Training Results Published', 'Results for {{assessmentTitle}} are now available.', 'View Results'),
  ('certificate_issued', 'Aviance Ghana — Certificate Issued', 'Certificate Issued', 'Your certificate for {{courseTitle}} is now available.', 'View Certificate'),
  ('administrative_announcement', 'Aviance Ghana — Administrative Announcement', 'Administrative Notice', '{{message}}', 'Open Portal')
ON CONFLICT (event_type) DO NOTHING;
