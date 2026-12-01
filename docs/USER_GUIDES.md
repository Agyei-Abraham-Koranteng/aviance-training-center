# Aviance Ghana Training Portal — User Guides

## Part A: Administrator User Guide (`SUPER_ADMIN` & `TRAINING_ADMIN`)

### 1. Provisioning Staff, Trainers & Portal Users
1. Sign in at `/portal-access` and open **Staff & Users**.
2. Click **Register Account** for an individual user or **Import Staff CSV** for bulk onboarding (duplicate emails, usernames, or employee codes are automatically detected and skipped).
3. Copy the generated one-time **Activation Link** (`/activate?token=...`) and send it to the employee so they can set their password.
4. Use **Suspend** / **Activate** to control access; suspending an account immediately invalidates active sessions.

### 2. Managing Courses, Venues & Categories
1. Open **Courses & Venues**.
2. Use **Add Category** or **Add Venue** to configure training areas and classrooms (defaults include Large Classroom 25, Standard Classroom 12, Small Classroom 6).
3. Click **New Course** to create an internal course with code, hours, capacity, primary trainer, and internal GHS allocation value. Updating a course's allocation later never alters historical enrolment cost snapshots.

### 3. Enrolling Staff & Scheduling Sessions
1. Open **Course Enrolments** and click **Enrol Staff (Individual / Bulk)**.
2. Select the course and check one or more employees. The backend enforces seat capacity, prevents duplicate enrolments, checks session schedule conflicts, records an immutable `priceSnapshotGhs` and `training_cost_records` row, and notifies enrolled staff.
3. Open **Training Calendar** and click **Schedule Session** to book `Africa/Accra` (GMT) training times; venue and trainer double-booking conflicts are blocked automatically.

### 4. Issuing Certificates & Reviewing Costs
- Open **Certificates**, choose an active or completed enrolment, and click **Issue Official Certificate** to generate a unique certificate number and public verification ID (`VER-...`).
- Open **Training Costs** to audit recorded training expenditures in GHS by employee and department.

### 5. Public Website CMS & Branding (`SUPER_ADMIN` only)
- Open **Public Website CMS** to update Homepage/Page copy & SEO, feature/publish Public Catalogue programmes, manage News (supports `published`, `draft`, `scheduled`), Gallery, FAQs, and Navigation visibility.
- Click **Preview Public Site** (`/?preview=1`) to inspect drafts before clicking **Publish Live**.
- Open **Settings & Branding** to upload the official Aviance Ghana logo, adjust corporate colour tokens, configure session timeout, edit notification templates, and check PostgreSQL system health.

---

## Part B: Employee, Trainer & Management Guide

### 1. Staff / Trainee Workspace (`STAFF`)
- **Account Activation**: Open your invitation link (`/activate`), set a strong password (10+ characters with uppercase, lowercase, number, and symbol), and sign in at `/portal-access`.
- **My Courses & Learning Materials**: View assigned courses, download course documents, and review session schedules in `Africa/Accra` time.
- **Results & Certificates**: Track attendance and assessment feedback, download branded Certificate PDFs, and export or print your full **Training Passport** (`/portal/passport`).
- **My Profile**: Update permitted contact fields (telephone and emergency contact). Core HR fields (Employee ID, station, department, role) are read-only.

### 2. Trainer / Instructor Workspace (`TRAINER`)
- Open **Assigned Courses** to manage only courses assigned to you.
- **Attendance**: Open a scheduled session and mark participants as `Present`, `Absent`, `Late`, or `Excused`.
- **Learning Materials**: Upload PDF, DOCX, PPTX, or image resources directly to your assigned course.
- **Assessments & Grading**: Create practical or written assessments and record trainee scores (`pass`/`fail` computed automatically against the pass mark) with written feedback.

### 3. Executive Management Workspace (`MANAGEMENT`)
- Access **Executive Reports** and **Training Costs** in read-only mode.
- Inspect KPIs (employees trained, completion rates, delivered training hours, recorded training expenditure in GHS), departmental participation charts, monthly trends, and trainer performance.
- Export tabular reports to **CSV / Excel** or **Print / PDF**.
