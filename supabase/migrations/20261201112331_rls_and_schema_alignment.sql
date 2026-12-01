-- ==============================================================================
-- Aviance Ghana Training & Development — Schema Alignment & Hardened RLS
-- ==============================================================================
-- Fixes:
--   1. Missing tables referenced by the portal (management, trainers_acl,
--      training_cost_records, announcements).
--   2. Missing / legacy NOT NULL columns across users, courses,
--      course_assignments, course_sessions, learning_materials, attendance,
--      assessments, assessment_results, certificates, certificate_verifications,
--      notifications, notification_preferences, contact_enquiries, audit_logs.
--   3. Least-privilege RLS policies across all 22 tables using private
--      SECURITY DEFINER RBAC helpers (fixes 403 / 42501 on admins & portal writes).
--   4. Reconciles any seeded 'superadmin_root' placeholder with the real
--      auth.users UUID for the bootstrapped Super Admin email.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Missing Tables
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.management (
  uid text PRIMARY KEY,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'MANAGEMENT',
  invite_id text,
  assigned_by_uid text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_management_email ON public.management (email);

CREATE TABLE IF NOT EXISTS public.trainers_acl (
  uid text PRIMARY KEY,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'TRAINER',
  invite_id text,
  trainer_code text,
  assigned_by_uid text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_trainers_acl_email ON public.trainers_acl (email);

CREATE TABLE IF NOT EXISTS public.training_cost_records (
  id text PRIMARY KEY,
  assignment_id text NOT NULL,
  employee_uid text NOT NULL,
  employee_code text,
  employee_name text,
  department_name text,
  course_code text,
  course_title text,
  cost_category text NOT NULL DEFAULT 'Training Allocation',
  recorded_value_ghs numeric(10,2) NOT NULL DEFAULT 0.00,
  recorded_at text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cost_records_assignment ON public.training_cost_records (assignment_id);
CREATE INDEX IF NOT EXISTS idx_cost_records_employee ON public.training_cost_records (employee_uid);

CREATE TABLE IF NOT EXISTS public.announcements (
  id text PRIMARY KEY,
  title text NOT NULL,
  message text NOT NULL,
  priority text NOT NULL DEFAULT 'normal',
  target_role text DEFAULT 'ALL',
  target_department text,
  channels jsonb NOT NULL DEFAULT '{}'::jsonb,
  scheduled_for text,
  expires_at text,
  status text NOT NULL DEFAULT 'published',
  recipient_count int NOT NULL DEFAULT 0,
  created_by_uid text,
  created_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_announcements_status ON public.announcements (status);

-- ------------------------------------------------------------------------------
-- 2. Align Existing Table Columns with Application Payloads
-- ------------------------------------------------------------------------------

-- users
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS uid text,
  ADD COLUMN IF NOT EXISTS invite_id text;

UPDATE public.users SET uid = id WHERE uid IS NULL;
CREATE INDEX IF NOT EXISTS idx_users_uid ON public.users (uid);

-- courses
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS objectives text,
  ADD COLUMN IF NOT EXISTS syllabus text,
  ADD COLUMN IF NOT EXISTS intended_audience text,
  ADD COLUMN IF NOT EXISTS duration_label text,
  ADD COLUMN IF NOT EXISTS default_venue_id text,
  ADD COLUMN IF NOT EXISTS venue_name text,
  ADD COLUMN IF NOT EXISTS primary_trainer_id text,
  ADD COLUMN IF NOT EXISTS trainer_uid text,
  ADD COLUMN IF NOT EXISTS trainer_name text,
  ADD COLUMN IF NOT EXISTS capacity int DEFAULT 25,
  ADD COLUMN IF NOT EXISTS prerequisites text,
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'published',
  ADD COLUMN IF NOT EXISTS image_url text;

UPDATE public.courses
SET status = CASE WHEN is_published THEN 'published' ELSE 'draft' END
WHERE status IS NULL;

CREATE INDEX IF NOT EXISTS idx_courses_trainer_uid ON public.courses (trainer_uid);

-- course_assignments
ALTER TABLE public.course_assignments
  ADD COLUMN IF NOT EXISTS category_name text,
  ADD COLUMN IF NOT EXISTS delivery_mode text,
  ADD COLUMN IF NOT EXISTS duration_hours int DEFAULT 8,
  ADD COLUMN IF NOT EXISTS duration_label text,
  ADD COLUMN IF NOT EXISTS venue_name text,
  ADD COLUMN IF NOT EXISTS trainer_uid text,
  ADD COLUMN IF NOT EXISTS employee_code text,
  ADD COLUMN IF NOT EXISTS assigned_date text,
  ADD COLUMN IF NOT EXISTS completion_date text,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_assignments_trainer_uid ON public.course_assignments (trainer_uid);

-- course_sessions
ALTER TABLE public.course_sessions
  ADD COLUMN IF NOT EXISTS venue_id text,
  ADD COLUMN IF NOT EXISTS timezone text DEFAULT 'Africa/Accra',
  ADD COLUMN IF NOT EXISTS created_by_uid text;

-- learning_materials
ALTER TABLE public.learning_materials
  ALTER COLUMN file_type DROP NOT NULL,
  ALTER COLUMN file_type SET DEFAULT 'PDF';

ALTER TABLE public.learning_materials
  ADD COLUMN IF NOT EXISTS course_title text,
  ADD COLUMN IF NOT EXISTS trainer_uid text,
  ADD COLUMN IF NOT EXISTS material_type text DEFAULT 'PDF',
  ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_materials_trainer_uid ON public.learning_materials (trainer_uid);
CREATE INDEX IF NOT EXISTS idx_materials_published ON public.learning_materials (is_published);

-- attendance
ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS session_title text,
  ADD COLUMN IF NOT EXISTS start_time text,
  ADD COLUMN IF NOT EXISTS course_id text,
  ADD COLUMN IF NOT EXISTS course_title text,
  ADD COLUMN IF NOT EXISTS trainer_uid text,
  ADD COLUMN IF NOT EXISTS assignment_id text,
  ADD COLUMN IF NOT EXISTS recorded_by_uid text,
  ADD COLUMN IF NOT EXISTS updated_by_uid text,
  ADD COLUMN IF NOT EXISTS recorded_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_attendance_trainer_uid ON public.attendance (trainer_uid);
CREATE INDEX IF NOT EXISTS idx_attendance_course_id ON public.attendance (course_id);

-- assessments
ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS course_title text,
  ADD COLUMN IF NOT EXISTS trainer_uid text,
  ADD COLUMN IF NOT EXISTS instructions text,
  ADD COLUMN IF NOT EXISTS assessment_date text,
  ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_by_uid text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_assessments_trainer_uid ON public.assessments (trainer_uid);

-- assessment_results
ALTER TABLE public.assessment_results
  ADD COLUMN IF NOT EXISTS assessment_title text,
  ADD COLUMN IF NOT EXISTS assessment_type text,
  ADD COLUMN IF NOT EXISTS course_title text,
  ADD COLUMN IF NOT EXISTS trainer_uid text,
  ADD COLUMN IF NOT EXISTS assignment_id text,
  ADD COLUMN IF NOT EXISTS max_score numeric(6,2) DEFAULT 100.00,
  ADD COLUMN IF NOT EXISTS pass_score numeric(6,2) DEFAULT 70.00,
  ADD COLUMN IF NOT EXISTS feedback text,
  ADD COLUMN IF NOT EXISTS published_to_trainee boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS graded_by_uid text,
  ADD COLUMN IF NOT EXISTS graded_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_results_assessment ON public.assessment_results (assessment_id);
CREATE INDEX IF NOT EXISTS idx_results_trainer_uid ON public.assessment_results (trainer_uid);
CREATE INDEX IF NOT EXISTS idx_results_assignment_id ON public.assessment_results (assignment_id);

-- certificates FK indexes
CREATE INDEX IF NOT EXISTS idx_certificates_assignment ON public.certificates (assignment_id);
CREATE INDEX IF NOT EXISTS idx_certificates_course ON public.certificates (course_id);

-- certificates
ALTER TABLE public.certificates
  ALTER COLUMN issue_date DROP NOT NULL;

ALTER TABLE public.certificates
  ADD COLUMN IF NOT EXISTS course_code text,
  ADD COLUMN IF NOT EXISTS issued_date text,
  ADD COLUMN IF NOT EXISTS signatory_name text,
  ADD COLUMN IF NOT EXISTS signatory_title text,
  ADD COLUMN IF NOT EXISTS issued_by_uid text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- certificate_verifications
ALTER TABLE public.certificate_verifications
  ALTER COLUMN issue_date DROP NOT NULL;

ALTER TABLE public.certificate_verifications
  ADD COLUMN IF NOT EXISTS issued_date text,
  ADD COLUMN IF NOT EXISTS issued_by text DEFAULT 'Aviance Ghana Training Centre';

-- notifications
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS reference_type text,
  ADD COLUMN IF NOT EXISTS reference_id text,
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS expires_at text,
  ADD COLUMN IF NOT EXISTS email_queued boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS created_by_uid text,
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- notification_preferences
ALTER TABLE public.notification_preferences
  ADD COLUMN IF NOT EXISTS push_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS email_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS in_app_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS categories jsonb NOT NULL DEFAULT '{}'::jsonb;

-- contact_enquiries
ALTER TABLE public.contact_enquiries
  ALTER COLUMN name DROP NOT NULL;

ALTER TABLE public.contact_enquiries
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS assigned_email text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- audit_logs
ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS summary text;

-- ------------------------------------------------------------------------------
-- 3. Private Schema & Security-Hardened RBAC Helpers (not exposed via Data API)
-- ------------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;

REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.current_email()
RETURNS text
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT lower(coalesce((SELECT auth.jwt() ->> 'email'), ''));
$$;

CREATE OR REPLACE FUNCTION private.is_verified_email()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM auth.users u
      WHERE u.id = (SELECT auth.uid())
        AND u.email_confirmed_at IS NOT NULL
    );
$$;

CREATE OR REPLACE FUNCTION private.is_bootstrap_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.is_verified_email()
    AND private.current_email() = 'korantengabrahamagyei@gmail.com';
$$;

CREATE OR REPLACE FUNCTION private.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.is_bootstrap_super_admin()
    OR (
      private.is_verified_email()
      AND EXISTS (
        SELECT 1
        FROM public.admins a
        WHERE a.uid = (SELECT auth.uid())::text
          AND a.admin_role = 'SUPER_ADMIN'
      )
    );
$$;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.is_bootstrap_super_admin()
    OR (
      private.is_verified_email()
      AND EXISTS (
        SELECT 1
        FROM public.admins a
        WHERE a.uid = (SELECT auth.uid())::text
          AND a.admin_role IN ('SUPER_ADMIN', 'TRAINING_ADMIN')
      )
    );
$$;

CREATE OR REPLACE FUNCTION private.is_management()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.is_verified_email()
    AND (
      EXISTS (
        SELECT 1
        FROM public.management m
        WHERE m.uid = (SELECT auth.uid())::text
      )
      OR EXISTS (
        SELECT 1
        FROM public.users u
        WHERE (u.id = (SELECT auth.uid())::text OR u.uid = (SELECT auth.uid())::text)
          AND u.role = 'MANAGEMENT'
          AND u.status = 'active'
      )
    );
$$;

CREATE OR REPLACE FUNCTION private.is_trainer()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.is_verified_email()
    AND (
      EXISTS (
        SELECT 1
        FROM public.trainers_acl t
        WHERE t.uid = (SELECT auth.uid())::text
      )
      OR EXISTS (
        SELECT 1
        FROM public.users u
        WHERE (u.id = (SELECT auth.uid())::text OR u.uid = (SELECT auth.uid())::text)
          AND u.role = 'TRAINER'
          AND u.status = 'active'
      )
    );
$$;

CREATE OR REPLACE FUNCTION private.has_valid_pending_invite(p_invite_id text, p_expected_role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.is_verified_email()
    AND p_invite_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.invites i
      WHERE i.id = p_invite_id
        AND lower(i.email) = private.current_email()
        AND i.role = p_expected_role
        AND i.status IN ('pending', 'accepted')
        AND (i.accepted_by_uid IS NULL OR i.accepted_by_uid = (SELECT auth.uid())::text)
        AND i.expires_at_ms > (extract(epoch FROM now()) * 1000)::bigint
    );
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC, anon;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 4. Integrity & Security Guard Triggers
-- ------------------------------------------------------------------------------

-- Keep users.id and users.uid synchronized, and block self-elevation on users UPDATE
CREATE OR REPLACE FUNCTION private.guard_users_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, NEW.uid);
    NEW.uid := COALESCE(NEW.uid, NEW.id);
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    NEW.id := OLD.id;
    NEW.uid := COALESCE(NEW.uid, OLD.uid, OLD.id);
    IF (SELECT auth.uid()) IS NOT NULL AND NOT private.is_admin() THEN
      IF NEW.role IS DISTINCT FROM OLD.role
        OR NEW.status IS DISTINCT FROM OLD.status
        OR lower(NEW.email) IS DISTINCT FROM lower(OLD.email)
        OR NEW.invite_id IS DISTINCT FROM OLD.invite_id THEN
        RAISE EXCEPTION 'Forbidden: only administrators may modify account role, status, email, or invite binding.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_users_write ON public.users;
CREATE TRIGGER trg_guard_users_write
  BEFORE INSERT OR UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_users_write();

-- Guard immutable enrolment fields (price_snapshot_ghs, course_id, employee_uid)
CREATE OR REPLACE FUNCTION private.guard_course_assignments_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NOT NULL AND NOT private.is_admin() THEN
    IF NEW.price_snapshot_ghs IS DISTINCT FROM OLD.price_snapshot_ghs
      OR NEW.course_id IS DISTINCT FROM OLD.course_id
      OR NEW.employee_uid IS DISTINCT FROM OLD.employee_uid THEN
      RAISE EXCEPTION 'Forbidden: immutable enrolment fields (course, employee, price snapshot) cannot be modified.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_course_assignments_update ON public.course_assignments;
CREATE TRIGGER trg_guard_course_assignments_update
  BEFORE UPDATE ON public.course_assignments
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_course_assignments_update();

-- Guard immutable invite fields so non-admins cannot alter invite role/email/hash during activation
CREATE OR REPLACE FUNCTION private.guard_invites_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NOT NULL AND NOT private.is_admin() THEN
    IF NEW.id IS DISTINCT FROM OLD.id
      OR lower(NEW.email) IS DISTINCT FROM lower(OLD.email)
      OR NEW.role IS DISTINCT FROM OLD.role
      OR NEW.short_code_hash IS DISTINCT FROM OLD.short_code_hash
      OR NEW.expires_at_ms IS DISTINCT FROM OLD.expires_at_ms
      OR NEW.created_by_uid IS DISTINCT FROM OLD.created_by_uid THEN
      RAISE EXCEPTION 'Forbidden: only administrators may modify invitation role, email, or security metadata.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_invites_update ON public.invites;
CREATE TRIGGER trg_guard_invites_update
  BEFORE UPDATE ON public.invites
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_invites_update();

-- Keep legacy name/full_name and issue_date/issued_date columns in sync
CREATE OR REPLACE FUNCTION private.sync_legacy_aliases()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_TABLE_NAME = 'contact_enquiries' THEN
    NEW.full_name := COALESCE(NEW.full_name, NEW.name);
    NEW.name := COALESCE(NEW.name, NEW.full_name);
  ELSIF TG_TABLE_NAME = 'certificates' OR TG_TABLE_NAME = 'certificate_verifications' THEN
    NEW.issued_date := COALESCE(NEW.issued_date, NEW.issue_date);
    NEW.issue_date := COALESCE(NEW.issue_date, NEW.issued_date);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_enquiries_name ON public.contact_enquiries;
CREATE TRIGGER trg_sync_enquiries_name
  BEFORE INSERT OR UPDATE ON public.contact_enquiries
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_legacy_aliases();

DROP TRIGGER IF EXISTS trg_sync_certificates_date ON public.certificates;
CREATE TRIGGER trg_sync_certificates_date
  BEFORE INSERT OR UPDATE ON public.certificates
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_legacy_aliases();

DROP TRIGGER IF EXISTS trg_sync_cert_verifications_date ON public.certificate_verifications;
CREATE TRIGGER trg_sync_cert_verifications_date
  BEFORE INSERT OR UPDATE ON public.certificate_verifications
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_legacy_aliases();

-- ------------------------------------------------------------------------------
-- 5. Enable RLS & Grants on All Public Tables
-- ------------------------------------------------------------------------------
ALTER TABLE public.portal_indexes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_site ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.management ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainers_acl ENABLE ROW LEVEL SECURITY;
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
ALTER TABLE public.training_cost_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 6. Clean, Role-Scoped RLS Policies
-- ------------------------------------------------------------------------------

-- public_site
DROP POLICY IF EXISTS "Public read on public_site" ON public.public_site;
DROP POLICY IF EXISTS "Super admin write on public_site" ON public.public_site;
DROP POLICY IF EXISTS "Super admin insert on public_site" ON public.public_site;
DROP POLICY IF EXISTS "Super admin update on public_site" ON public.public_site;
DROP POLICY IF EXISTS "Super admin delete on public_site" ON public.public_site;
CREATE POLICY "Public read on public_site"
  ON public.public_site FOR SELECT
  TO anon, authenticated
  USING (true);
CREATE POLICY "Super admin insert on public_site"
  ON public.public_site FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_super_admin()));
CREATE POLICY "Super admin update on public_site"
  ON public.public_site FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_super_admin()))
  WITH CHECK ((SELECT private.is_super_admin()));
CREATE POLICY "Super admin delete on public_site"
  ON public.public_site FOR DELETE
  TO authenticated
  USING ((SELECT private.is_super_admin()));

-- portal_indexes (no anonymous access to internal portal indexes)
DROP POLICY IF EXISTS "Public read on portal_indexes" ON public.portal_indexes;
DROP POLICY IF EXISTS "Authenticated read on portal_indexes" ON public.portal_indexes;
DROP POLICY IF EXISTS "Admin write on portal_indexes" ON public.portal_indexes;
DROP POLICY IF EXISTS "Admin update on portal_indexes" ON public.portal_indexes;
DROP POLICY IF EXISTS "Super admin delete on portal_indexes" ON public.portal_indexes;

CREATE POLICY "Authenticated read on portal_indexes"
  ON public.portal_indexes FOR SELECT
  TO authenticated
  USING (
    key IN ('courses', 'sessions', 'catalog_options', 'announcements')
    OR (SELECT private.is_admin())
    OR (SELECT private.is_management())
    OR (SELECT private.is_trainer())
  );
CREATE POLICY "Admin write on portal_indexes"
  ON public.portal_indexes FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Admin update on portal_indexes"
  ON public.portal_indexes FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Super admin delete on portal_indexes"
  ON public.portal_indexes FOR DELETE
  TO authenticated
  USING ((SELECT private.is_super_admin()));

-- admins
DROP POLICY IF EXISTS "Admins read policy" ON public.admins;
DROP POLICY IF EXISTS "Admins insert policy" ON public.admins;
DROP POLICY IF EXISTS "Admins update policy" ON public.admins;
DROP POLICY IF EXISTS "Admins delete policy" ON public.admins;

CREATE POLICY "Admins read policy"
  ON public.admins FOR SELECT
  TO authenticated
  USING (uid = (SELECT auth.uid())::text OR (SELECT private.is_admin()));

CREATE POLICY "Admins insert policy"
  ON public.admins FOR INSERT
  TO authenticated
  WITH CHECK (
    (
      uid = (SELECT auth.uid())::text
      AND (SELECT private.is_bootstrap_super_admin())
      AND admin_role = 'SUPER_ADMIN'
    )
    OR (
      uid = (SELECT auth.uid())::text
      AND invite_id IS NOT NULL
      AND admin_role IN ('SUPER_ADMIN', 'TRAINING_ADMIN')
      AND private.has_valid_pending_invite(invite_id, admin_role)
    )
    OR (SELECT private.is_super_admin())
  );

CREATE POLICY "Admins update policy"
  ON public.admins FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_super_admin()))
  WITH CHECK ((SELECT private.is_super_admin()));

CREATE POLICY "Admins delete policy"
  ON public.admins FOR DELETE
  TO authenticated
  USING ((SELECT private.is_super_admin()));

-- management
DROP POLICY IF EXISTS "Management read policy" ON public.management;
DROP POLICY IF EXISTS "Management insert policy" ON public.management;
DROP POLICY IF EXISTS "Management update delete policy" ON public.management;
DROP POLICY IF EXISTS "Management update policy" ON public.management;
DROP POLICY IF EXISTS "Management delete policy" ON public.management;

CREATE POLICY "Management read policy"
  ON public.management FOR SELECT
  TO authenticated
  USING (uid = (SELECT auth.uid())::text OR (SELECT private.is_admin()));

CREATE POLICY "Management insert policy"
  ON public.management FOR INSERT
  TO authenticated
  WITH CHECK (
    (
      uid = (SELECT auth.uid())::text
      AND invite_id IS NOT NULL
      AND private.has_valid_pending_invite(invite_id, 'MANAGEMENT')
    )
    OR (SELECT private.is_super_admin())
  );

CREATE POLICY "Management update policy"
  ON public.management FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_super_admin()))
  WITH CHECK ((SELECT private.is_super_admin()));

CREATE POLICY "Management delete policy"
  ON public.management FOR DELETE
  TO authenticated
  USING ((SELECT private.is_super_admin()));

-- trainers_acl
DROP POLICY IF EXISTS "Trainers ACL read policy" ON public.trainers_acl;
DROP POLICY IF EXISTS "Trainers ACL insert policy" ON public.trainers_acl;
DROP POLICY IF EXISTS "Trainers ACL manage policy" ON public.trainers_acl;

CREATE POLICY "Trainers ACL read policy"
  ON public.trainers_acl FOR SELECT
  TO authenticated
  USING (uid = (SELECT auth.uid())::text OR (SELECT private.is_admin()));

CREATE POLICY "Trainers ACL insert policy"
  ON public.trainers_acl FOR INSERT
  TO authenticated
  WITH CHECK (
    (
      uid = (SELECT auth.uid())::text
      AND invite_id IS NOT NULL
      AND private.has_valid_pending_invite(invite_id, 'TRAINER')
    )
    OR (SELECT private.is_admin())
  );

CREATE POLICY "Trainers ACL manage policy"
  ON public.trainers_acl FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- users
DROP POLICY IF EXISTS "Users can read own profile" ON public.users;
DROP POLICY IF EXISTS "Users can update own profile" ON public.users;
DROP POLICY IF EXISTS "Users insert policy" ON public.users;

CREATE POLICY "Users can read own profile"
  ON public.users FOR SELECT
  TO authenticated
  USING (
    id = (SELECT auth.uid())::text
    OR uid = (SELECT auth.uid())::text
    OR (SELECT private.is_admin())
  );

CREATE POLICY "Users insert policy"
  ON public.users FOR INSERT
  TO authenticated
  WITH CHECK (
    (
      id = (SELECT auth.uid())::text
      AND (uid IS NULL OR uid = (SELECT auth.uid())::text)
      AND (
        ((SELECT private.is_bootstrap_super_admin()) AND role = 'SUPER_ADMIN')
        OR (invite_id IS NOT NULL AND private.has_valid_pending_invite(invite_id, role))
      )
    )
    OR (SELECT private.is_admin())
  );

CREATE POLICY "Users can update own profile"
  ON public.users FOR UPDATE
  TO authenticated
  USING (
    id = (SELECT auth.uid())::text
    OR uid = (SELECT auth.uid())::text
    OR (SELECT private.is_admin())
  )
  WITH CHECK (
    id = (SELECT auth.uid())::text
    OR uid = (SELECT auth.uid())::text
    OR (SELECT private.is_admin())
  );

-- invites
DROP POLICY IF EXISTS "Invites read policy" ON public.invites;
DROP POLICY IF EXISTS "Invites insert policy" ON public.invites;
DROP POLICY IF EXISTS "Invites update policy" ON public.invites;
DROP POLICY IF EXISTS "Invites delete policy" ON public.invites;

CREATE POLICY "Invites read policy"
  ON public.invites FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR ((SELECT private.is_verified_email()) AND lower(email) = (SELECT private.current_email()))
  );

CREATE POLICY "Invites insert policy"
  ON public.invites FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY "Invites update policy"
  ON public.invites FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.is_verified_email())
      AND status = 'pending'
      AND lower(email) = (SELECT private.current_email())
      AND expires_at_ms > (extract(epoch FROM now()) * 1000)::bigint
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      status = 'accepted'
      AND accepted_by_uid = (SELECT auth.uid())::text
      AND lower(email) = (SELECT private.current_email())
    )
  );

CREATE POLICY "Invites delete policy"
  ON public.invites FOR DELETE
  TO authenticated
  USING ((SELECT private.is_super_admin()));

-- courses
DROP POLICY IF EXISTS "Public read on courses" ON public.courses;
DROP POLICY IF EXISTS "Authenticated read on courses" ON public.courses;
DROP POLICY IF EXISTS "Admin insert on courses" ON public.courses;
DROP POLICY IF EXISTS "Admin update on courses" ON public.courses;
DROP POLICY IF EXISTS "Super admin delete on courses" ON public.courses;

CREATE POLICY "Authenticated read on courses"
  ON public.courses FOR SELECT
  TO authenticated
  USING (true);
CREATE POLICY "Admin insert on courses"
  ON public.courses FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Admin update on courses"
  ON public.courses FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Super admin delete on courses"
  ON public.courses FOR DELETE
  TO authenticated
  USING ((SELECT private.is_super_admin()));

-- course_assignments
DROP POLICY IF EXISTS "Users can read own assignments" ON public.course_assignments;
DROP POLICY IF EXISTS "Admin insert assignments" ON public.course_assignments;
DROP POLICY IF EXISTS "Admin or trainer update assignments" ON public.course_assignments;

CREATE POLICY "Users can read own assignments"
  ON public.course_assignments FOR SELECT
  TO authenticated
  USING (
    employee_uid = (SELECT auth.uid())::text
    OR trainer_uid = (SELECT auth.uid())::text
    OR (SELECT private.is_admin())
    OR (SELECT private.is_management())
  );
CREATE POLICY "Admin insert assignments"
  ON public.course_assignments FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Admin or trainer update assignments"
  ON public.course_assignments FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR ((SELECT private.is_trainer()) AND trainer_uid = (SELECT auth.uid())::text)
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR ((SELECT private.is_trainer()) AND trainer_uid = (SELECT auth.uid())::text)
  );

-- course_sessions
DROP POLICY IF EXISTS "Authenticated read sessions" ON public.course_sessions;
DROP POLICY IF EXISTS "Admin manage sessions" ON public.course_sessions;
DROP POLICY IF EXISTS "Admin update sessions" ON public.course_sessions;

CREATE POLICY "Authenticated read sessions"
  ON public.course_sessions FOR SELECT
  TO authenticated
  USING (true);
CREATE POLICY "Admin manage sessions"
  ON public.course_sessions FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Admin update sessions"
  ON public.course_sessions FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- learning_materials
DROP POLICY IF EXISTS "Authenticated read materials" ON public.learning_materials;
DROP POLICY IF EXISTS "Trainer or admin write materials" ON public.learning_materials;
DROP POLICY IF EXISTS "Trainer or admin update materials" ON public.learning_materials;
DROP POLICY IF EXISTS "Trainer or admin delete materials" ON public.learning_materials;

CREATE POLICY "Authenticated read materials"
  ON public.learning_materials FOR SELECT
  TO authenticated
  USING (
    is_published = true
    OR trainer_uid = (SELECT auth.uid())::text
    OR (SELECT private.is_admin())
  );
CREATE POLICY "Trainer or admin write materials"
  ON public.learning_materials FOR INSERT
  TO authenticated
  WITH CHECK (
    ((SELECT private.is_trainer()) AND trainer_uid = (SELECT auth.uid())::text)
    OR (SELECT private.is_admin())
  );
CREATE POLICY "Trainer or admin update materials"
  ON public.learning_materials FOR UPDATE
  TO authenticated
  USING (
    ((SELECT private.is_trainer()) AND trainer_uid = (SELECT auth.uid())::text)
    OR (SELECT private.is_admin())
  )
  WITH CHECK (
    ((SELECT private.is_trainer()) AND trainer_uid = (SELECT auth.uid())::text)
    OR (SELECT private.is_admin())
  );
CREATE POLICY "Trainer or admin delete materials"
  ON public.learning_materials FOR DELETE
  TO authenticated
  USING (
    ((SELECT private.is_trainer()) AND trainer_uid = (SELECT auth.uid())::text)
    OR (SELECT private.is_admin())
  );

-- attendance
DROP POLICY IF EXISTS "Read attendance policy" ON public.attendance;
DROP POLICY IF EXISTS "Write attendance policy" ON public.attendance;
DROP POLICY IF EXISTS "Update attendance policy" ON public.attendance;

CREATE POLICY "Read attendance policy"
  ON public.attendance FOR SELECT
  TO authenticated
  USING (
    employee_uid = (SELECT auth.uid())::text
    OR trainer_uid = (SELECT auth.uid())::text
    OR (SELECT private.is_admin())
    OR (SELECT private.is_management())
  );
CREATE POLICY "Write attendance policy"
  ON public.attendance FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_trainer()) OR (SELECT private.is_admin()));
CREATE POLICY "Update attendance policy"
  ON public.attendance FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_trainer()) OR (SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_trainer()) OR (SELECT private.is_admin()));

-- assessments
DROP POLICY IF EXISTS "Read assessments policy" ON public.assessments;
DROP POLICY IF EXISTS "Write assessments policy" ON public.assessments;
DROP POLICY IF EXISTS "Update assessments policy" ON public.assessments;

CREATE POLICY "Read assessments policy"
  ON public.assessments FOR SELECT
  TO authenticated
  USING (
    is_published = true
    OR trainer_uid = (SELECT auth.uid())::text
    OR (SELECT private.is_admin())
  );
CREATE POLICY "Write assessments policy"
  ON public.assessments FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_trainer()) OR (SELECT private.is_admin()));
CREATE POLICY "Update assessments policy"
  ON public.assessments FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_trainer()) OR (SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_trainer()) OR (SELECT private.is_admin()));

-- assessment_results
DROP POLICY IF EXISTS "Users can read own results" ON public.assessment_results;
DROP POLICY IF EXISTS "Write assessment results policy" ON public.assessment_results;
DROP POLICY IF EXISTS "Update assessment results policy" ON public.assessment_results;

CREATE POLICY "Users can read own results"
  ON public.assessment_results FOR SELECT
  TO authenticated
  USING (
    employee_uid = (SELECT auth.uid())::text
    OR trainer_uid = (SELECT auth.uid())::text
    OR (SELECT private.is_admin())
    OR (SELECT private.is_management())
  );
CREATE POLICY "Write assessment results policy"
  ON public.assessment_results FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_trainer()) OR (SELECT private.is_admin()));
CREATE POLICY "Update assessment results policy"
  ON public.assessment_results FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_trainer()) OR (SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_trainer()) OR (SELECT private.is_admin()));

-- certificates
DROP POLICY IF EXISTS "Users can read own certificates" ON public.certificates;
DROP POLICY IF EXISTS "Admin write certificates" ON public.certificates;
DROP POLICY IF EXISTS "Admin update certificates" ON public.certificates;

CREATE POLICY "Users can read own certificates"
  ON public.certificates FOR SELECT
  TO authenticated
  USING (
    employee_uid = (SELECT auth.uid())::text
    OR (SELECT private.is_admin())
    OR (SELECT private.is_management())
  );
CREATE POLICY "Admin write certificates"
  ON public.certificates FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Admin update certificates"
  ON public.certificates FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- certificate_verifications
DROP POLICY IF EXISTS "Public read on certificate_verifications" ON public.certificate_verifications;
DROP POLICY IF EXISTS "Admin write certificate_verifications" ON public.certificate_verifications;
DROP POLICY IF EXISTS "Admin update certificate_verifications" ON public.certificate_verifications;

CREATE POLICY "Public read on certificate_verifications"
  ON public.certificate_verifications FOR SELECT
  TO anon, authenticated
  USING (true);
CREATE POLICY "Admin write certificate_verifications"
  ON public.certificate_verifications FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Admin update certificate_verifications"
  ON public.certificate_verifications FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- notifications (strictly owner-isolated reads/updates/deletes)
DROP POLICY IF EXISTS "Users can read own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can delete own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Insert notifications policy" ON public.notifications;

CREATE POLICY "Users can read own notifications"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (recipient_uid = (SELECT auth.uid())::text);

CREATE POLICY "Insert notifications policy"
  ON public.notifications FOR INSERT
  TO authenticated
  WITH CHECK (
    recipient_uid = (SELECT auth.uid())::text
    OR (SELECT private.is_admin())
    OR (SELECT private.is_trainer())
  );

CREATE POLICY "Users can update own notifications"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (recipient_uid = (SELECT auth.uid())::text)
  WITH CHECK (recipient_uid = (SELECT auth.uid())::text);

CREATE POLICY "Users can delete own notifications"
  ON public.notifications FOR DELETE
  TO authenticated
  USING (recipient_uid = (SELECT auth.uid())::text);

-- notification_preferences
DROP POLICY IF EXISTS "Users can manage own preferences" ON public.notification_preferences;
CREATE POLICY "Users can manage own preferences"
  ON public.notification_preferences FOR ALL
  TO authenticated
  USING (uid = (SELECT auth.uid())::text)
  WITH CHECK (uid = (SELECT auth.uid())::text);

-- contact_enquiries
DROP POLICY IF EXISTS "Public insert on contact_enquiries" ON public.contact_enquiries;
DROP POLICY IF EXISTS "Admin read contact_enquiries" ON public.contact_enquiries;
DROP POLICY IF EXISTS "Admin update contact_enquiries" ON public.contact_enquiries;

CREATE POLICY "Public insert on contact_enquiries"
  ON public.contact_enquiries FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'new'
    AND length(coalesce(message, '')) >= 10
    AND length(coalesce(message, '')) <= 4000
  );
CREATE POLICY "Admin read contact_enquiries"
  ON public.contact_enquiries FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));
CREATE POLICY "Admin update contact_enquiries"
  ON public.contact_enquiries FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- audit_logs (append-only immutable ledger)
DROP POLICY IF EXISTS "Admin read audit_logs" ON public.audit_logs;
DROP POLICY IF EXISTS "Anon insert public enquiry audit_log" ON public.audit_logs;
DROP POLICY IF EXISTS "Authenticated insert audit_logs" ON public.audit_logs;

CREATE POLICY "Admin read audit_logs"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

CREATE POLICY "Anon insert public enquiry audit_log"
  ON public.audit_logs FOR INSERT
  TO anon
  WITH CHECK (
    actor_uid IS NULL
    AND actor_role = 'PUBLIC_VISITOR'
    AND action = 'PUBLIC_ENQUIRY_SUBMITTED'
  );

CREATE POLICY "Authenticated insert audit_logs"
  ON public.audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (
    actor_uid = (SELECT auth.uid())::text
    OR (actor_uid IS NULL AND actor_role = 'PUBLIC_VISITOR' AND action = 'PUBLIC_ENQUIRY_SUBMITTED')
    OR (SELECT private.is_admin())
  );

-- training_cost_records (append-only financial ledger)
DROP POLICY IF EXISTS "Read training cost records" ON public.training_cost_records;
DROP POLICY IF EXISTS "Admin insert training cost records" ON public.training_cost_records;

CREATE POLICY "Read training cost records"
  ON public.training_cost_records FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (SELECT private.is_management())
    OR employee_uid = (SELECT auth.uid())::text
  );
CREATE POLICY "Admin insert training cost records"
  ON public.training_cost_records FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

-- announcements
DROP POLICY IF EXISTS "Authenticated read announcements" ON public.announcements;
DROP POLICY IF EXISTS "Admin write announcements" ON public.announcements;
DROP POLICY IF EXISTS "Admin update announcements" ON public.announcements;

CREATE POLICY "Authenticated read announcements"
  ON public.announcements FOR SELECT
  TO authenticated
  USING (true);
CREATE POLICY "Admin write announcements"
  ON public.announcements FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Admin update announcements"
  ON public.announcements FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- ------------------------------------------------------------------------------
-- 7. Reconcile 'superadmin_root' Seed Record with Real auth.users UUID
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_auth_uid text;
  v_dir_items jsonb;
  v_updated_items jsonb;
BEGIN
  SELECT id::text INTO v_auth_uid
  FROM auth.users
  WHERE lower(email) = 'korantengabrahamagyei@gmail.com'
  LIMIT 1;

  IF v_auth_uid IS NOT NULL THEN
    -- Update or insert real Super Admin user row
    IF EXISTS (SELECT 1 FROM public.users WHERE id = 'superadmin_root')
       AND NOT EXISTS (SELECT 1 FROM public.users WHERE id = v_auth_uid) THEN
      UPDATE public.users
      SET id = v_auth_uid, uid = v_auth_uid, updated_at = now()
      WHERE id = 'superadmin_root';
    ELSE
      DELETE FROM public.users WHERE id = 'superadmin_root';
    END IF;

    -- Update or insert real Super Admin admins row
    IF EXISTS (SELECT 1 FROM public.admins WHERE uid = 'superadmin_root')
       AND NOT EXISTS (SELECT 1 FROM public.admins WHERE uid = v_auth_uid) THEN
      UPDATE public.admins
      SET uid = v_auth_uid, assigned_by_uid = v_auth_uid, updated_at = now()
      WHERE uid = 'superadmin_root';
    ELSE
      DELETE FROM public.admins WHERE uid = 'superadmin_root';
    END IF;

    -- Reconcile portal_indexes/directory if it still references 'superadmin_root'
    SELECT data->'items' INTO v_dir_items
    FROM public.portal_indexes
    WHERE key = 'directory';

    IF v_dir_items IS NOT NULL AND jsonb_typeof(v_dir_items) = 'array' THEN
      SELECT jsonb_agg(
        CASE
          WHEN lower(coalesce(elem->>'email', '')) = 'korantengabrahamagyei@gmail.com'
            THEN elem || jsonb_build_object('id', v_auth_uid, 'uid', v_auth_uid)
          ELSE elem
        END
      ) INTO v_updated_items
      FROM jsonb_array_elements(v_dir_items) AS elem;

      UPDATE public.portal_indexes
      SET data = jsonb_set(data, '{items}', COALESCE(v_updated_items, '[]'::jsonb)),
          updated_at = now()
      WHERE key = 'directory';
    END IF;
  END IF;
END;
$$;
