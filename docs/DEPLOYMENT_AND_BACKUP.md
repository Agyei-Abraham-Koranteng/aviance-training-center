# Aviance Ghana Staff Training & Development Management System
## Deployment, Environment Configuration & Cloud SQL Backup Runbook

### 1. Runtime & Architecture Overview
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query, Motion for React, Recharts, jsPDF.
- **Backend**: Express (`server.ts`) serving both `/api/*` endpoints and the compiled Vite SPA (`dist/`) in production, running on port `3000`.
- **Database**: Cloud SQL for PostgreSQL (managed via Drizzle ORM in `src/db/schema.ts` and `pg.Pool` in `src/db/index.ts`).
- **Authentication**: Firebase Auth (Google SSO) + enterprise `scrypt` credential authentication with HMAC-SHA256 bearer session tokens held in memory.

### 2. Required Environment Variables
See `.env.example` for placeholders (never commit secrets):
- For local development, store actual values in `.env.local`; it is excluded by `.gitignore`.
- For Vercel, add the variables in **Project Settings → Environment Variables**. Redeploy after changing them.
- Variables prefixed with `VITE_` are compiled into browser code and are public. Use them only for client configuration and public keys.
- Keep `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `SESSION_SECRET`, `VAPID_PRIVATE_KEY`, email credentials, and database passwords server-side; never use a `VITE_` prefix for these.
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_SUPABASE_PUBLISHABLE_KEY`: public Supabase client configuration; protect data with Row Level Security policies.
- For Vercel activation emails, configure server-side `SUPABASE_SERVICE_ROLE_KEY` and choose a delivery mode: `EMAIL_PROVIDER=resend` with `RESEND_API_KEY`, `EMAIL_PROVIDER=smtp` with SMTP credentials, or temporary interactive Gmail OAuth with `EMAIL_PROVIDER=gmail`. Gmail mode ignores configured Resend/SMTP providers for interactive sends; connect the Super Admin Gmail account from `/portal/users`. It needs Google sign-in enabled in Firebase Authentication, the Vercel hostname added to Authorized domains, the Gmail API enabled, and consent for `gmail.send`; it does not need an SMTP password or sender-domain DNS changes. Background password resets and scheduled messages still need a server-side provider. To fully disable hosted Resend delivery, set `EMAIL_PROVIDER=gmail` in Vercel and remove the Resend key from Vercel/Supabase secrets. Never use a `VITE_` prefix for server credentials.
- `SQL_HOST`: Cloud SQL instance host / Unix socket path
- `SQL_USER`: PostgreSQL username
- `SQL_PASSWORD`: PostgreSQL password
- `SQL_DB_NAME`: Target PostgreSQL database name
- `SESSION_SECRET`: Cryptographic secret for signing enterprise session tokens
- `APP_URL`: Public application URL
- `PORT`: Listening HTTP port (`3000` default)

Firebase client/project configuration is loaded from `/firebase-applet-config.json`. Its web API key and OAuth client ID are public client identifiers, not service-account credentials; restrict API-key usage and enforce access through Firebase Security Rules. Never commit Firebase service-account JSON or private keys.

### 3. Build & Deployment Procedure
1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Push Drizzle schema to Cloud SQL PostgreSQL**:
   - In AI Studio Build, apply schema changes via the `cloudsql.UpdateSchema` skill/tool targeting `src/db/schema.ts` and `src/db/drizzle.config.ts`.
3. **Verify TypeScript & Production Bundle**:
   ```bash
   npm run lint
   npm run build
   ```
   - Vercel deployments use `vercel.json` to serve the SPA for direct client-side routes (such as `/portal`) while leaving `/api/*` requests untouched.
4. **Start Production Server**:
   ```bash
   npm start
   ```
   - On the first `/api/*` request, `ensureDatabaseSeeded()` (`src/db/seed.ts`) idempotently initializes departments, the 9 Aviance Ghana training areas, Accra classroom capacities (25, 12, 6), 5 RBAC roles and permission rules, notification templates, public CMS pages, and the bootstrap Super Administrator account (`korantengabrahamagyei@gmail.com`).

### 4. First-Run Super Administrator Initialization
1. Navigate to `/portal-access`.
2. Either:
   - Complete the one-time **Initial Super Administrator Setup** form using `korantengabrahamagyei@gmail.com` and a strong 10+ character password (which atomically initializes `password_hash` only if currently null), **or**
   - Sign in with Google SSO using `korantengabrahamagyei@gmail.com`.
3. Subsequent Super Admin, Training Admin, Trainer, Staff, and Management accounts are provisioned exclusively via **Portal → Staff & Users** using invitation activation links.

### 5. Cloud SQL Backup & Recovery Strategy
- **Automated Daily Backups**: Enable Cloud SQL automated daily backups with Point-in-Time Recovery (PITR) binary/WAL transaction logging enabled in region `europe-west2` with a minimum 7–30 day retention window.
- **Logical Snapshot Exports**: Before major schema or bulk data imports, schedule a Cloud SQL managed SQL export (`pg_dump` compatible) to a restricted GCS bucket in `europe-west2`.
- **Recovery Drill**:
  1. Restore backup or PITR timestamp into a separate staging Cloud SQL instance.
  2. Verify row counts across `profiles`, `employees`, `courses`, `course_assignments`, `certificates`, `training_cost_records`, and `audit_logs`.
  3. Point `SQL_HOST` / `SQL_DB_NAME` to the validated instance and confirm `/api/admin/system-health` returns `databaseConnected: true`.
- **Audit Log Retention**: `audit_logs` rows are append-only (`SUPER_ADMIN` cannot edit or delete audit permissions) and must be retained across backups for aviation regulatory compliance.
