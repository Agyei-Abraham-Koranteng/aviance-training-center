# Testing & Quality Assurance Documentation

## 1. Automated Verification Suite (`tests/rbac-security.test.ts`)
Run against the live application (`http://localhost:3000`):
```bash
npx tsx tests/rbac-security.test.ts
```

### Automated Assertions Covered
1. **Public Route Isolation**:
   - `/api/public/bootstrap` and `/api/public/courses` succeed without auth and contain zero internal `priceGhs` or private participant data.
   - Public contact form honeypot silently discards bot submissions without creating enquiries.
   - Unauthenticated certificate verification returns `404` for unknown codes and minimal safe metadata for valid codes.
2. **Authentication & No Self-Registration**:
   - Protected `/api/auth/me`, `/api/admin/*`, `/api/staff/*`, `/api/trainer/*`, `/api/reports/*` reject unauthenticated requests with `401`.
   - Invalid credentials fail with `401` and log `LOGIN_FAILED`.
   - Public `/activate` rejects malformed/invalid tokens (`400`).
3. **5-Role RBAC & Course Ownership Enforcement**:
   - Provisioned `STAFF` cannot access `/api/admin/users`, `/api/admin/enrolments`, `/api/trainer/dashboard`, or `/api/reports/executive` (`403`).
   - Provisioned `TRAINER` can access `/api/trainer/dashboard` and `/api/trainer/courses/:courseId/details` for assigned courses only, cannot access unassigned courses (`403`), and cannot access `/api/admin/enrolments` or `/api/admin/cms/bundle` (`403`).
   - Provisioned `MANAGEMENT` can read `/api/reports/executive` and `/api/admin/training-costs` (`200`) and is blocked from mutating courses, users, or CMS (`403`).
   - Provisioned `TRAINING_ADMIN` can create courses, enrol staff (capacity & duplicate checks), schedule sessions (conflict checks), and issue certificates, while being blocked from `/api/admin/cms/bundle`, `/api/admin/audit-logs`, and `/api/admin/roles-permissions` (`403`).
   - `SUPER_ADMIN` cannot toggle `audit_logs:edit` or `audit_logs:delete` permissions (`403`).

## 2. Manual Browser & Responsive Checklist
- Verify public pages at `1440px` desktop and `390px` mobile: Home, About, Training Centre, Training Programmes, Areas, Facilities, News, Gallery, FAQs, Contact, Verify Certificate, Portal Access.
- Verify Portal collapsible sidebar, `Ctrl+K` quick search, notification bell counter, idle timeout modal, Certificate PDF download, and Training Passport PDF/print output.
