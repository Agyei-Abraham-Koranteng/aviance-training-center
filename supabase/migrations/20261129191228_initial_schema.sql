-- ==============================================================================
-- Aviance Ghana Training & Development — Supabase Postgres Schema
-- ==============================================================================

-- 1. Portal Indexes & Public Site (JSONB Document Storage for CMS & Bundles)
CREATE TABLE IF NOT EXISTS public.portal_indexes (
  key text PRIMARY KEY,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.public_site (
  key text PRIMARY KEY,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. User Profiles & Directory
CREATE TABLE IF NOT EXISTS public.users (
  id text PRIMARY KEY,
  email text NOT NULL,
  username text NOT NULL,
  full_name text NOT NULL,
  phone text,
  role text NOT NULL DEFAULT 'STAFF',
  status text NOT NULL DEFAULT 'active',
  avatar_url text,
  department_id text,
  department_name text,
  employee_id text,
  employee_code text,
  station text,
  job_title text,
  emergency_contact text,
  trainer_id text,
  trainer_code text,
  specialization text,
  bio text,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users (email);
CREATE INDEX IF NOT EXISTS idx_users_username ON public.users (username);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users (role);

-- 3. Trusted Admin Records
CREATE TABLE IF NOT EXISTS public.admins (
  uid text PRIMARY KEY,
  email text NOT NULL,
  admin_role text NOT NULL DEFAULT 'TRAINING_ADMIN',
  invite_id text,
  assigned_by_uid text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_admins_email ON public.admins (email);

-- 4. Account Invitations & Short Activation Codes
CREATE TABLE IF NOT EXISTS public.invites (
  id text PRIMARY KEY,
  email text NOT NULL,
  username text NOT NULL,
  full_name text NOT NULL,
  phone text,
  role text NOT NULL DEFAULT 'STAFF',
  department_id text,
  department_name text,
  employee_code text,
  job_title text,
  station text,
  specialization text,
  trainer_code text,
  short_code_hash text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  expires_at_ms bigint NOT NULL,
  created_by_uid text,
  accepted_by_uid text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_invites_status ON public.invites (status);
CREATE INDEX IF NOT EXISTS idx_invites_short_code_hash ON public.invites (short_code_hash);
CREATE INDEX IF NOT EXISTS idx_invites_email ON public.invites (email);

-- 5. Courses Catalog
CREATE TABLE IF NOT EXISTS public.courses (
  id text PRIMARY KEY,
  code text NOT NULL UNIQUE,
  title text NOT NULL,
  category_id text,
  category_name text,
  summary text,
  description text,
  level text DEFAULT 'All Levels',
  delivery_mode text DEFAULT 'Classroom',
  duration_hours int DEFAULT 8,
  price_ghs numeric(10,2) DEFAULT 0.00,
  is_featured boolean NOT NULL DEFAULT false,
  is_mandatory boolean NOT NULL DEFAULT false,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_courses_code ON public.courses (code);
CREATE INDEX IF NOT EXISTS idx_courses_category ON public.courses (category_id);

-- 6. Course Assignments & Enrolments
CREATE TABLE IF NOT EXISTS public.course_assignments (
  id text PRIMARY KEY,
  course_id text NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  course_code text,
  course_title text,
  employee_uid text NOT NULL,
  employee_name text,
  employee_email text,
  department_name text,
  station text,
  status text NOT NULL DEFAULT 'assigned',
  progress_percent int NOT NULL DEFAULT 0,
  price_snapshot_ghs numeric(10,2) NOT NULL DEFAULT 0.00,
  assigned_by_uid text,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_assignments_employee ON public.course_assignments (employee_uid);
CREATE INDEX IF NOT EXISTS idx_assignments_course ON public.course_assignments (course_id);
CREATE INDEX IF NOT EXISTS idx_assignments_status ON public.course_assignments (status);

-- 7. Course Sessions & Calendar
CREATE TABLE IF NOT EXISTS public.course_sessions (
  id text PRIMARY KEY,
  course_id text NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  course_code text,
  course_title text,
  session_title text NOT NULL,
  trainer_uid text,
  trainer_name text,
  venue_name text,
  capacity int DEFAULT 25,
  start_time text NOT NULL,
  end_time text NOT NULL,
  status text NOT NULL DEFAULT 'scheduled',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sessions_course ON public.course_sessions (course_id);
CREATE INDEX IF NOT EXISTS idx_sessions_trainer ON public.course_sessions (trainer_uid);

-- 8. Learning Materials
CREATE TABLE IF NOT EXISTS public.learning_materials (
  id text PRIMARY KEY,
  course_id text NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  file_type text NOT NULL,
  file_url text NOT NULL,
  file_size_label text,
  is_downloadable boolean NOT NULL DEFAULT true,
  uploaded_by_uid text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_materials_course ON public.learning_materials (course_id);

-- 9. Attendance
CREATE TABLE IF NOT EXISTS public.attendance (
  id text PRIMARY KEY,
  session_id text NOT NULL REFERENCES public.course_sessions(id) ON DELETE CASCADE,
  employee_uid text NOT NULL,
  employee_name text,
  status text NOT NULL DEFAULT 'present',
  remarks text,
  marked_by_uid text,
  marked_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_attendance_session ON public.attendance (session_id);
CREATE INDEX IF NOT EXISTS idx_attendance_employee ON public.attendance (employee_uid);

-- 10. Assessments & Results
CREATE TABLE IF NOT EXISTS public.assessments (
  id text PRIMARY KEY,
  course_id text NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  assessment_type text NOT NULL DEFAULT 'quiz',
  max_score numeric(6,2) NOT NULL DEFAULT 100.00,
  pass_score numeric(6,2) NOT NULL DEFAULT 70.00,
  duration_minutes int DEFAULT 60,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_assessments_course ON public.assessments (course_id);

CREATE TABLE IF NOT EXISTS public.assessment_results (
  id text PRIMARY KEY,
  assessment_id text NOT NULL REFERENCES public.assessments(id) ON DELETE CASCADE,
  course_id text NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  employee_uid text NOT NULL,
  employee_name text,
  score numeric(6,2) NOT NULL,
  passed boolean NOT NULL,
  attempt_number int NOT NULL DEFAULT 1,
  remarks text,
  submitted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_results_employee ON public.assessment_results (employee_uid);
CREATE INDEX IF NOT EXISTS idx_results_course ON public.assessment_results (course_id);

-- 11. Certificates & Public Verifications
CREATE TABLE IF NOT EXISTS public.certificates (
  id text PRIMARY KEY,
  certificate_number text NOT NULL UNIQUE,
  verification_code text NOT NULL UNIQUE,
  assignment_id text NOT NULL REFERENCES public.course_assignments(id) ON DELETE CASCADE,
  employee_uid text NOT NULL,
  employee_name text NOT NULL,
  course_id text NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  course_title text NOT NULL,
  issue_date text NOT NULL,
  expiry_date text,
  issuer_name text DEFAULT 'Aviance Ghana Training Centre',
  pdf_url text,
  status text NOT NULL DEFAULT 'valid',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_certificates_employee ON public.certificates (employee_uid);
CREATE INDEX IF NOT EXISTS idx_certificates_code ON public.certificates (verification_code);

CREATE TABLE IF NOT EXISTS public.certificate_verifications (
  verification_code text PRIMARY KEY,
  certificate_number text NOT NULL,
  recipient_name text NOT NULL,
  course_title text NOT NULL,
  issue_date text NOT NULL,
  expiry_date text,
  status text NOT NULL DEFAULT 'valid',
  verified_count int NOT NULL DEFAULT 0,
  last_verified_at timestamptz
);

-- 12. In-App Notifications & Preferences
CREATE TABLE IF NOT EXISTS public.notifications (
  id text PRIMARY KEY,
  recipient_uid text NOT NULL,
  event_type text NOT NULL,
  category text NOT NULL DEFAULT 'system',
  priority text NOT NULL DEFAULT 'normal',
  title text NOT NULL,
  message text NOT NULL,
  link_url text DEFAULT '/portal',
  is_read boolean NOT NULL DEFAULT false,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON public.notifications (recipient_uid);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON public.notifications (is_read);

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  uid text PRIMARY KEY,
  email_notifications boolean NOT NULL DEFAULT true,
  push_notifications boolean NOT NULL DEFAULT true,
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 13. Public Contact Enquiries
CREATE TABLE IF NOT EXISTS public.contact_enquiries (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  phone text,
  subject text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'new',
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_enquiries_status ON public.contact_enquiries (status);

-- 14. Immutable Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id text PRIMARY KEY,
  actor_uid text,
  actor_email text,
  actor_role text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  details jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON public.audit_logs (actor_uid);
CREATE INDEX IF NOT EXISTS idx_audit_action ON public.audit_logs (action);
CREATE INDEX IF NOT EXISTS idx_audit_created ON public.audit_logs (created_at DESC);

-- ==============================================================================
-- Row Level Security (RLS) & Role Grants
-- ==============================================================================
ALTER TABLE public.portal_indexes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_site ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Grant API roles full table access (RLS policies govern row access)
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

-- Allow public read access to public site, catalog, certificate verifications
CREATE POLICY "Public read on public_site" ON public.public_site FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public read on portal_indexes" ON public.portal_indexes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public read on courses" ON public.courses FOR SELECT TO anon, authenticated USING (is_published = true);
CREATE POLICY "Public read on certificate_verifications" ON public.certificate_verifications FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public insert on contact_enquiries" ON public.contact_enquiries FOR INSERT TO anon, authenticated WITH CHECK (true);

-- Allow authenticated users to view/update their own profile
CREATE POLICY "Users can read own profile" ON public.users FOR SELECT TO authenticated USING (id = (SELECT auth.uid())::text);
CREATE POLICY "Users can update own profile" ON public.users FOR UPDATE TO authenticated USING (id = (SELECT auth.uid())::text) WITH CHECK (id = (SELECT auth.uid())::text);

-- Allow authenticated users to view their own assignments, results, certs, notifications
CREATE POLICY "Users can read own assignments" ON public.course_assignments FOR SELECT TO authenticated USING (employee_uid = (SELECT auth.uid())::text);
CREATE POLICY "Users can read own results" ON public.assessment_results FOR SELECT TO authenticated USING (employee_uid = (SELECT auth.uid())::text);
CREATE POLICY "Users can read own certificates" ON public.certificates FOR SELECT TO authenticated USING (employee_uid = (SELECT auth.uid())::text);
CREATE POLICY "Users can read own notifications" ON public.notifications FOR SELECT TO authenticated USING (recipient_uid = (SELECT auth.uid())::text);
CREATE POLICY "Users can update own notifications" ON public.notifications FOR UPDATE TO authenticated USING (recipient_uid = (SELECT auth.uid())::text) WITH CHECK (recipient_uid = (SELECT auth.uid())::text);
CREATE POLICY "Users can manage own preferences" ON public.notification_preferences FOR ALL TO authenticated USING (uid = (SELECT auth.uid())::text) WITH CHECK (uid = (SELECT auth.uid())::text);

-- Service role bypasses all RLS automatically for backend operations
