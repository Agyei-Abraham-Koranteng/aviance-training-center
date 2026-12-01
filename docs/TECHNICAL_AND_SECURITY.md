# Technical Architecture, Database Schema & Security Controls

## 1. System Architecture
The application uses a unified full-stack TypeScript design:
- **Public Corporate Website**: Served at `/` and public routes without authentication. Reads published/scheduled-live CMS pages, public training catalogue entries (explicitly excluding internal prices, private schedules, and participant records), news articles, gallery items, FAQs, and public certificate verification records.
- **Role-Based Enterprise Portal**: Mounted under `/portal/*` and backed by `/api/auth/*`, `/api/staff/*`, `/api/trainer/*`, `/api/admin/*`, and `/api/reports/*`.
- **Time & Currency Standards**: Default timezone `Africa/Accra` (GMT); internal course allocations and historical enrolment cost records stored in Ghana Cedis (`GHS`).

## 2. Database Schema Summary (30 PostgreSQL Tables)
- **Identity & RBAC**: `profiles`, `user_roles`, `permissions`, `account_tokens`, `departments`, `employees`, `trainers`.
- **Training Operations**: `course_categories`, `training_venues`, `courses`, `course_assignments`, `course_sessions`, `learning_materials`, `attendance`, `assessments`, `assessment_results`, `certificates`, `training_cost_records`.
- **Notifications & Governance**: `notifications`, `notification_templates`, `audit_logs`, `application_settings`.
- **Public CMS & Enquiries**: `branding_settings`, `public_navigation`, `public_pages`, `public_courses`, `news_articles`, `gallery_images`, `faqs`, `contact_enquiries`.

## 3. Five-Role RBAC Matrix
| Role | Access Scope | Restricted / Denied Actions |
| --- | --- | --- |
| `SUPER_ADMIN` | Full platform, users/roles/permissions, CMS, branding, settings, system health, read-only audit logs, all training & reports | Cannot edit or delete immutable `audit_logs` |
| `TRAINING_ADMIN` | Staff/Trainer provisioning & CSV import, Courses/Venues, Enrolment (individual/bulk), Sessions, Certificates, Enquiries, Reports | Cannot access CMS, Branding, System Health, Audit Logs, Roles/Permissions, or create/modify `SUPER_ADMIN` accounts |
| `TRAINER` | Assigned courses only: Participants, Session Attendance, Learning Materials, Assessments & Grading/Feedback | Cannot view unassigned courses, enrol staff, issue certificates, or access admin/CMS routes |
| `STAFF` | Own dashboard, assigned courses, learning materials, attendance/assessment results, certificates, Training Passport, permitted contact fields | Cannot self-enrol, view other employees' records, modify scores/attendance, or change employee code/role/department |
| `MANAGEMENT` | Read-only Executive Analytics, Departmental/Course/Trainer reports, CSV/Print exports, recorded training expenditure (`GHS`) | Strictly read-only: cannot create/update/delete users, enrolments, courses, grades, or CMS content |

## 4. Security Controls Implemented
- **No Public Self-Registration**: Only invitation-provisioned or bootstrap accounts can activate and sign in (`POST /api/auth/firebase-session` rejects unprovisioned Google accounts with `403`).
- **Password & Token Security**: Per-user salted `scrypt` password hashes verified with `crypto.timingSafeEqual`; password complexity enforced (10+ chars, upper, lower, digit, symbol); single-use hashed `account_tokens` for activation and password reset; `sessionVersion` incremented on suspension or password change to revoke older tokens immediately.
- **In-Memory Client Auth State**: Session and Firebase ID tokens are stored exclusively in React/JS memory (`src/lib/api.ts` + Firebase `inMemoryPersistence`), avoiding `localStorage`/`sessionStorage` token exposure.
- **Upload & URL Safety**: Server-side MIME whitelist (`JPG`, `PNG`, `WEBP`, `SVG`, `PDF`, `DOCX`, `PPTX`), 10MB payload limit, UUID filenames, and `path.resolve` containment check inside `public/uploads`.
- **Abuse & Spam Protection**: In-memory sliding-window rate limiting on login, password reset, and public contact enquiries, plus a hidden honeypot field (`website`) on the public Contact form.
- **Trainer Course Ownership Enforcement**: `/api/trainer/*` routes verify that `courses.primaryTrainerId === req.authUser.trainerId` or an assigned session matches the trainer before returning participants or accepting attendance/grades.
- **Immutable Audit Trail**: `audit_logs` records all logins, failed logins, account provisioning, enrolments, attendance, grading, certificate issuance, CMS updates, and settings changes.
