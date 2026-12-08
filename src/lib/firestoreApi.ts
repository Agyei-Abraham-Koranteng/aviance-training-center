import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from './supabaseAdapter.ts';
import {
  BOOTSTRAP_SUPER_ADMIN_EMAIL,
  buildDefaultPublicBootstrap,
  DEFAULT_APP_CONFIG,
  DEFAULT_BRANDING,
  DEFAULT_CATEGORIES,
  DEFAULT_DEPARTMENTS,
  DEFAULT_FAQS,
  DEFAULT_GALLERY,
  DEFAULT_NAVIGATION,
  DEFAULT_NEWS,
  DEFAULT_NOTIFICATION_TEMPLATES,
  DEFAULT_PAGES,
  DEFAULT_PERMISSIONS,
  DEFAULT_PUBLIC_COURSES,
  DEFAULT_ROLES,
  DEFAULT_VENUES,
  ensureFirestoreSeeded,
} from './defaultSeedData.ts';

export class FirestoreApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function makeId(prefix: string): string {
  const raw = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}-${raw}`;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function toIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (val instanceof Date) return val.toISOString();
  return new Date().toISOString();
}

function normalizeActivationCode(input: string): string {
  return input.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateShortActivationCode(): { formattedCode: string; normalizedCode: string } {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const arr = new Uint8Array(8);
  crypto.getRandomValues(arr);
  let raw = '';
  for (let i = 0; i < 8; i++) {
    raw += alphabet[arr[i] % alphabet.length];
  }
  return {
    formattedCode: `${raw.slice(0, 4)}-${raw.slice(4, 8)}`,
    normalizedCode: raw,
  };
}

function resolvePublicOrigin(configuredUrl?: string | null): string {
  const tryParse = (candidate: string | null | undefined) => {
    if (!candidate) return null;
    try {
      const parsed = new URL(candidate.trim());
      return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.origin : null;
    } catch {
      return null;
    }
  };
  const explicit = tryParse(configuredUrl);
  if (explicit) return explicit;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return origin.replace(/^https:\/\/ais-dev-/i, 'https://ais-pre-');
}

const DEFAULT_USER_NOTIFICATION_PREFS = {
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
    accountSecurity: true,
  },
};

function sanitizeNotificationPrefs(raw: any) {
  return {
    pushEnabled: raw?.pushEnabled !== undefined ? Boolean(raw.pushEnabled) : true,
    emailEnabled: raw?.emailEnabled !== undefined ? Boolean(raw.emailEnabled) : true,
    inAppEnabled: raw?.inAppEnabled !== undefined ? Boolean(raw.inAppEnabled) : true,
    categories: {
      ...DEFAULT_USER_NOTIFICATION_PREFS.categories,
      ...(raw?.categories || {}),
      accountSecurity: true,
    },
  };
}

async function sendToExpressNotificationEngine(
  endpoint: string,
  method: 'POST' | 'PUT',
  payload: unknown
): Promise<void> {
  try {
    if (typeof fetch !== 'function' || !auth.currentUser) return;
    const idToken = await auth.currentUser.getIdToken();
    await fetch(endpoint, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking background queue dispatch
  }
}

async function buildEnrolledRecipientsForCourse(courseId: string): Promise<Array<{ uid: string; email?: string | null; fullName?: string | null }>> {
  const [enrIdx, dirIdx] = await Promise.all([
    readPortalIndex<{ items: any[] }>('enrolments').catch(() => null),
    readPortalIndex<{ items: any[] }>('directory').catch(() => null),
  ]);
  const dirMap = new Map<string, any>();
  for (const d of dirIdx?.items || []) {
    if (d.uid) dirMap.set(String(d.uid), d);
  }
  const seen = new Set<string>();
  const list: Array<{ uid: string; email?: string | null; fullName?: string | null }> = [];
  for (const enr of enrIdx?.items || []) {
    if (String(enr.courseId) === String(courseId) && enr.status !== 'cancelled' && enr.employeeUid) {
      const uid = String(enr.employeeUid);
      if (seen.has(uid)) continue;
      seen.add(uid);
      const userRec = dirMap.get(uid);
      list.push({
        uid,
        email: userRec?.email || null,
        fullName: enr.employeeName || userRec?.fullName || null,
      });
    }
  }
  return list;
}

function requireVerifiedAuth() {
  const current = auth.currentUser;
  if (!current || !current.email) {
    throw new FirestoreApiError('Authentication required. Please sign in through Portal Access.', 401);
  }
  if (!current.emailVerified) {
    throw new FirestoreApiError('Verified email address is required.', 403);
  }
  return current;
}

interface PortalUserRecord extends Record<string, any> {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  role: string;
  status: string;
  employeeCode: string | null;
  jobTitle: string | null;
  departmentName: string | null;
  station: string | null;
  authProvider: 'supabase';
}

async function getCurrentUserProfile(): Promise<PortalUserRecord> {
  const fbUser = requireVerifiedAuth();
  const emailLower = fbUser.email!.trim().toLowerCase();
  if (emailLower === BOOTSTRAP_SUPER_ADMIN_EMAIL) {
    await ensureFirestoreSeeded(fbUser.uid, emailLower, fbUser.displayName);
  }
  const path = `users/${fbUser.uid}`;
  let snap;
  try {
    snap = await getDoc(doc(db, 'users', fbUser.uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  if (!snap.exists()) {
    throw new FirestoreApiError(
      'Your Google account is not yet activated in the Aviance Ghana portal. If you received an activation code, open Activate Account.',
      403
    );
  }
  const data = snap.data() as Record<string, any>;
  if (data.status === 'suspended') {
    throw new FirestoreApiError('Your account is suspended. Contact a Super Administrator.', 403);
  }
  return {
    ...data,
    id: data.uid,
    uid: data.uid,
    email: data.email,
    fullName: data.fullName,
    role: data.role,
    status: data.status,
    employeeCode: data.employeeCode ?? null,
    jobTitle: data.jobTitle ?? null,
    departmentName: data.departmentName ?? null,
    station: data.station ?? null,
    authProvider: 'supabase',
  };
}

async function readPortalIndex<T = Record<string, any>>(key: string): Promise<T | null> {
  const path = `portal_indexes/${key}`;
  try {
    const snap = await getDoc(doc(db, 'portal_indexes', key));
    return snap.exists() ? (snap.data() as T) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

async function appendAuditLog(params: {
  actorUid: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
}) {
  const logId = makeId('log');
  const logPayload = {
    id: logId,
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    actorRole: params.actorRole,
    action: params.action.slice(0, 80),
    entityType: params.entityType.slice(0, 80),
    entityId: params.entityId ? String(params.entityId).slice(0, 128) : null,
    summary: params.summary.slice(0, 600),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'audit_logs', logId), logPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `audit_logs/${logId}`);
  }

  // Also keep recent logs index updated for Admin/Super Admin quick view
  if (params.actorRole === 'SUPER_ADMIN' || params.actorRole === 'TRAINING_ADMIN') {
    try {
      const idxSnap = await getDoc(doc(db, 'portal_indexes', 'audit_recent'));
      const existingLogs = idxSnap.exists() && Array.isArray(idxSnap.data().logs) ? idxSnap.data().logs : [];
      const updated = [
        {
          id: logId,
          actorEmail: params.actorEmail,
          actorRole: params.actorRole,
          action: logPayload.action,
          entityType: logPayload.entityType,
          entityId: logPayload.entityId,
          summary: logPayload.summary,
          createdAt: new Date().toISOString(),
        },
        ...existingLogs,
      ].slice(0, 150);
      await setDoc(doc(db, 'portal_indexes', 'audit_recent'), {
        key: 'audit_recent',
        logs: updated,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking audit index sync
    }
  }
}

function withDefaultBranding(rawBranding: any) {
  return {
    ...DEFAULT_BRANDING,
    ...(rawBranding || {}),
    logoUrl: rawBranding?.logoUrl || DEFAULT_BRANDING.logoUrl,
    faviconUrl: rawBranding?.faviconUrl || DEFAULT_BRANDING.faviconUrl,
  };
}

async function rebuildPublicSiteBootstrap(cmsData: Record<string, any>, categories: any[], venues: any[]) {
  const pages = Array.isArray(cmsData.pages) ? cmsData.pages : DEFAULT_PAGES;
  const publicCourses = Array.isArray(cmsData.publicCourses) ? cmsData.publicCourses : DEFAULT_PUBLIC_COURSES;
  const navigation = Array.isArray(cmsData.navigation) ? cmsData.navigation : DEFAULT_NAVIGATION;
  const news = Array.isArray(cmsData.news) ? cmsData.news : DEFAULT_NEWS;
  const faqs = Array.isArray(cmsData.faqs) ? cmsData.faqs : DEFAULT_FAQS;
  const gallery = Array.isArray(cmsData.gallery) ? cmsData.gallery : DEFAULT_GALLERY;
  const appConfig = cmsData.appConfig || DEFAULT_APP_CONFIG;
  const branding = withDefaultBranding(cmsData.branding);

  const publishedCourses = publicCourses.filter((c: any) => c.status === 'published');
  const payload = {
    branding,
    publicEnquiriesEnabled: appConfig.publicEnquiriesEnabled ?? true,
    allowGoogleSignIn: appConfig.allowGoogleSignIn ?? true,
    navigation: navigation.filter((n: any) => n.isVisible),
    pages: pages.filter((p: any) => p.status === 'published'),
    categories,
    featuredCourses: publishedCourses.filter((c: any) => c.isFeatured),
    courses: publishedCourses,
    news: news.filter((n: any) => n.status === 'published'),
    faqs: faqs.filter((f: any) => f.status === 'published'),
    gallery: gallery.filter((g: any) => g.status === 'published'),
    venues: venues.filter((v: any) => v.isActive !== false),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'public_site', 'bootstrap'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'public_site/bootstrap');
  }
}

async function syncDirectoryStatuses(items: any[]): Promise<{ items: any[]; changed: boolean }> {
  let changed = false;
  const next = [...items];
  for (let i = 0; i < next.length; i++) {
    const item = next[i];
    if (item.status === 'invited' && item.inviteId) {
      try {
        const invSnap = await getDoc(doc(db, 'invites', item.inviteId));
        if (invSnap.exists()) {
          const invData = invSnap.data() as any;
          if (invData.status === 'accepted' && invData.acceptedByUid) {
            const usrSnap = await getDoc(doc(db, 'users', invData.acceptedByUid));
            const usr = usrSnap.exists() ? (usrSnap.data() as any) : null;
            next[i] = {
              ...item,
              id: invData.acceptedByUid,
              uid: invData.acceptedByUid,
              status: usr?.status || 'active',
              employeeId: (usr?.role || item.role) === 'STAFF' ? invData.acceptedByUid : null,
              trainerId: (usr?.role || item.role) === 'TRAINER' ? invData.acceptedByUid : null,
              lastLoginAt: usr?.lastLoginAt ? toIso(usr.lastLoginAt) : new Date().toISOString(),
            };
            changed = true;
          } else if (invData.status === 'revoked') {
            next[i] = { ...item, status: 'suspended' };
            changed = true;
          }
        }
      } catch {
        // Ignore individual lookup errors
      }
    }
  }
  return { items: next, changed };
}

async function syncLiveAssignments(items: any[]): Promise<{ items: any[]; changed: boolean }> {
  let changed = false;
  const next = [...items];
  for (let i = 0; i < next.length; i++) {
    const row = next[i];
    if (!row?.id || row.status === 'cancelled') continue;
    try {
      const snap = await getDoc(doc(db, 'course_assignments', String(row.id)));
      if (snap.exists()) {
        const live = snap.data() as any;
        if (
          live.status !== row.status ||
          live.progressPercent !== row.progressPercent ||
          live.completionDate !== row.completionDate
        ) {
          next[i] = {
            ...row,
            status: live.status,
            progressPercent: live.progressPercent,
            completionDate: live.completionDate || null,
          };
          changed = true;
        }
      }
    } catch {
      // Ignore individual read gaps
    }
  }
  return { items: next, changed };
}

function buildDepartmentCourseProgressEntries(
  enrolments: any[],
  fallbackDepartmentName = 'Operations'
): Array<{
  id: string;
  code: string;
  label: string;
  departmentName: string;
  completed: number;
  inProgress: number;
  activeInProgress: number;
  assignedPending: number;
  total: number;
  avgProgressPercent: number;
}> {
  const buckets = new Map<
    string,
    {
      id: string;
      code: string;
      label: string;
      departmentName: string;
      completed: number;
      inProgress: number;
      activeInProgress: number;
      assignedPending: number;
      total: number;
      progressSum: number;
    }
  >();

  for (const a of enrolments) {
    if (!a || a.status === 'cancelled') continue;
    const dept = String(a.departmentName || fallbackDepartmentName || 'Unassigned').trim();
    const courseId = String(a.courseId || a.courseCode || a.courseTitle || 'course');
    const key = `${dept}::${courseId}`;
    const isCompleted = a.status === 'completed';
    const isActiveInProgress = !isCompleted && (a.status === 'in_progress' || Number(a.progressPercent || 0) > 0);
    const isAssignedPending = !isCompleted && !isActiveInProgress;
    const pct = isCompleted ? 100 : Math.min(100, Math.max(0, Number(a.progressPercent || 0)));

    const existing = buckets.get(key);
    if (existing) {
      if (isCompleted) existing.completed += 1;
      else existing.inProgress += 1;
      if (isActiveInProgress) existing.activeInProgress += 1;
      if (isAssignedPending) existing.assignedPending += 1;
      existing.total += 1;
      existing.progressSum += pct;
    } else {
      buckets.set(key, {
        id: courseId,
        code: String(a.courseCode || ''),
        label: String(a.courseTitle || a.courseCode || 'Training Course'),
        departmentName: dept,
        completed: isCompleted ? 1 : 0,
        inProgress: isCompleted ? 0 : 1,
        activeInProgress: isActiveInProgress ? 1 : 0,
        assignedPending: isAssignedPending ? 1 : 0,
        total: 1,
        progressSum: pct,
      });
    }
  }

  return Array.from(buckets.values()).map((b) => ({
    id: b.id,
    code: b.code,
    label: b.label,
    departmentName: b.departmentName,
    completed: b.completed,
    inProgress: b.inProgress,
    activeInProgress: b.activeInProgress,
    assignedPending: b.assignedPending,
    total: b.total,
    avgProgressPercent: b.total > 0 ? Math.round(b.progressSum / b.total) : 0,
  }));
}

export async function handleFirestoreApiRequest<T = unknown>(
  rawUrl: string,
  options: RequestInit = {}
): Promise<T> {
  const urlObj = new URL(rawUrl, 'https://aviance.local');
  const pathname = urlObj.pathname;
  const method = (options.method || 'GET').toUpperCase();
  const body: any =
    typeof options.body === 'string' && options.body.trim()
      ? JSON.parse(options.body)
      : {};

  // =====================================
  // 1. PUBLIC WEBSITE & VERIFICATION APIs
  // =====================================
  if (pathname === '/api/public/bootstrap' && method === 'GET') {
    const isPreview = urlObj.searchParams.get('preview') === '1';
    if (isPreview && auth.currentUser?.emailVerified) {
      try {
        const [cmsIdx, catIdx] = await Promise.all([
          getDoc(doc(db, 'portal_indexes', 'cms_bundle')),
          getDoc(doc(db, 'portal_indexes', 'catalog_options')),
        ]);
        if (cmsIdx.exists()) {
          const c = cmsIdx.data() as any;
          const catData = catIdx.exists() ? (catIdx.data() as any) : {};
          const pubCourses = c.publicCourses || DEFAULT_PUBLIC_COURSES;
          return {
            branding: withDefaultBranding(c.branding),
            publicEnquiriesEnabled: c.appConfig?.publicEnquiriesEnabled ?? true,
            allowGoogleSignIn: c.appConfig?.allowGoogleSignIn ?? true,
            navigation: (c.navigation || DEFAULT_NAVIGATION).filter((n: any) => n.isVisible),
            pages: c.pages || DEFAULT_PAGES,
            categories: catData.categories || DEFAULT_CATEGORIES,
            featuredCourses: pubCourses.filter((pc: any) => pc.isFeatured),
            courses: pubCourses,
            news: c.news || DEFAULT_NEWS,
            faqs: c.faqs || DEFAULT_FAQS,
            gallery: c.gallery || DEFAULT_GALLERY,
            venues: (catData.venues || DEFAULT_VENUES).filter((v: any) => v.isActive !== false),
          } as T;
        }
      } catch {
        // Fallback to published bootstrap
      }
    }

    try {
      const snap = await getDoc(doc(db, 'public_site', 'bootstrap'));
      if (snap.exists()) {
        const data = snap.data() as Record<string, any>;
        return {
          ...data,
          branding: withDefaultBranding(data.branding),
        } as T;
      }
      return buildDefaultPublicBootstrap() as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, 'public_site/bootstrap');
    }
  }

  if (pathname === '/api/public/courses' && method === 'GET') {
    try {
      const snap = await getDoc(doc(db, 'public_site', 'bootstrap'));
      const data = snap.exists() ? (snap.data() as any) : buildDefaultPublicBootstrap();
      return (data.courses || []) as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, 'public_site/bootstrap');
    }
  }

  if (pathname.startsWith('/api/public/courses/') && method === 'GET') {
    const slug = decodeURIComponent(pathname.replace('/api/public/courses/', ''));
    try {
      const snap = await getDoc(doc(db, 'public_site', 'bootstrap'));
      const data = snap.exists() ? (snap.data() as any) : buildDefaultPublicBootstrap();
      const course = (data.courses || []).find((c: any) => c.slug === slug);
      if (!course) throw new FirestoreApiError('Training programme not found.', 404);
      const cat = (data.categories || []).find((ct: any) => ct.id === course.categoryId);
      return { ...course, categoryName: cat?.name || null } as T;
    } catch (err) {
      if (err instanceof FirestoreApiError) throw err;
      handleFirestoreError(err, OperationType.GET, 'public_site/bootstrap');
    }
  }

  if (pathname.startsWith('/api/public/news/') && method === 'GET') {
    const slug = decodeURIComponent(pathname.replace('/api/public/news/', ''));
    try {
      const snap = await getDoc(doc(db, 'public_site', 'bootstrap'));
      const data = snap.exists() ? (snap.data() as any) : buildDefaultPublicBootstrap();
      const article = (data.news || []).find((n: any) => n.slug === slug);
      if (!article) throw new FirestoreApiError('News article not found.', 404);
      return article as T;
    } catch (err) {
      if (err instanceof FirestoreApiError) throw err;
      handleFirestoreError(err, OperationType.GET, 'public_site/bootstrap');
    }
  }

  if (pathname.startsWith('/api/public/certificates/verify/') && method === 'GET') {
    const code = decodeURIComponent(pathname.replace('/api/public/certificates/verify/', '')).trim().toUpperCase();
    if (!code || !/^[a-zA-Z0-9_-]+$/.test(code)) {
      return { verified: false, status: 'not_found' } as T;
    }
    try {
      const snap = await getDoc(doc(db, 'certificate_verifications', code));
      if (!snap.exists()) {
        return { verified: false, status: 'not_found' } as T;
      }
      const d = snap.data() as any;
      return {
        verified: d.status === 'valid',
        certificate: {
          certificateNumber: d.certificateNumber,
          status: d.status,
          courseTitle: d.courseTitle,
          recipientName: d.recipientName,
          issuedDate: d.issuedDate,
          expiryDate: d.expiryDate || null,
          verificationCode: d.verificationCode,
          issuedBy: d.issuedBy,
        },
      } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `certificate_verifications/${code}`);
    }
  }

  if (pathname === '/api/public/enquiries' && method === 'POST') {
    const fullName = String(body.fullName || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const phone = body.phone ? String(body.phone).trim().slice(0, 40) : null;
    const subject = String(body.subject || '').trim();
    const message = String(body.message || '').trim();
    if (fullName.length < 2 || !email.includes('@') || subject.length < 3 || message.length < 10) {
      throw new FirestoreApiError('Please provide your full name, valid email, subject, and message (at least 10 characters).', 400);
    }

    const id = makeId('enq');
    const logId = makeId('log');
    const batch = writeBatch(db);
    batch.set(doc(db, 'contact_enquiries', id), {
      id,
      fullName: fullName.slice(0, 120),
      email: email.slice(0, 160),
      phone,
      subject: subject.slice(0, 180),
      message: message.slice(0, 4000),
      status: 'new',
      assignedEmail: BOOTSTRAP_SUPER_ADMIN_EMAIL,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'audit_logs', logId), {
      id: logId,
      actorUid: null,
      actorEmail: email.slice(0, 160),
      actorRole: 'PUBLIC_VISITOR',
      action: 'PUBLIC_ENQUIRY_SUBMITTED',
      entityType: 'contact_enquiries',
      entityId: id,
      summary: `Public contact enquiry submitted by ${fullName}: ${subject}`.slice(0, 600),
      createdAt: serverTimestamp(),
    });
    try {
      await batch.commit();
      return { ok: true, id } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `contact_enquiries/${id}`);
    }
  }

  // =====================================
  // 2. AUTHENTICATION & INVITE ACTIVATION
  // =====================================
  if (pathname === '/api/auth/bootstrap-status' && method === 'GET') {
    return {
      requiresInitialSuperAdminSetup: false,
      superAdminEmail: BOOTSTRAP_SUPER_ADMIN_EMAIL,
      allowGoogleSignIn: true,
    } as T;
  }

  if (pathname === '/api/auth/firebase-session' && method === 'POST') {
    const fbUser = requireVerifiedAuth();
    const emailLower = fbUser.email!.trim().toLowerCase();

    if (emailLower === BOOTSTRAP_SUPER_ADMIN_EMAIL) {
      await ensureFirestoreSeeded(fbUser.uid, emailLower, fbUser.displayName);
    }

    let snap;
    try {
      snap = await getDoc(doc(db, 'users', fbUser.uid));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
    }

    if (!snap.exists()) {
      // Check if user has a pending invite
      try {
        const invSnap = await getDocs(query(collection(db, 'invites'), where('email', '==', emailLower)));
        const hasPending = invSnap.docs.some((d) => d.data().status === 'pending');
        if (hasPending) {
          throw new FirestoreApiError(
            'Your invited account awaits activation. Open "Activate Invited Account" and enter your 8-character activation code.',
            403
          );
        }
      } catch (err) {
        if (err instanceof FirestoreApiError) throw err;
        handleFirestoreError(err, OperationType.LIST, 'invites');
      }
      throw new FirestoreApiError(
        'This Google account is not provisioned in Aviance Ghana Training Portal. Contact an administrator.',
        403
      );
    }

    const profile = snap.data() as any;
    if (profile.status === 'suspended') {
      throw new FirestoreApiError('Your account is suspended. Contact a Super Administrator.', 403);
    }

    try {
      await updateDoc(doc(db, 'users', fbUser.uid), {
        lastLoginAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-critical login timestamp update
    }

    return {
      user: {
        ...profile,
        id: profile.uid,
        authProvider: 'supabase',
      },
    } as T;
  }

  if (pathname === '/api/auth/activate' && method === 'POST') {
    const fbUser = requireVerifiedAuth();
    const emailLower = fbUser.email!.trim().toLowerCase();
    const codeRaw = normalizeActivationCode(String(body.token || body.code || ''));
    if (codeRaw.length < 6) {
      throw new FirestoreApiError('Please enter your valid 8-character activation code.', 400);
    }
    const providedHash = await sha256Hex(codeRaw);

    let invSnap;
    try {
      invSnap = await getDocs(query(collection(db, 'invites'), where('email', '==', emailLower)));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'invites');
    }

    const matchDoc = invSnap.docs.find((d) => {
      const data = d.data() as any;
      return data.status === 'pending' && data.shortCodeHash === providedHash;
    });

    if (!matchDoc) {
      throw new FirestoreApiError(
        `No pending invitation matches this code for the currently signed-in Google account (${emailLower}). Choose the Google account the invitation was sent to, then retry.`,
        400
      );
    }

    const invite = matchDoc.data() as any;
    if (invite.expiresAtMs <= Date.now()) {
      throw new FirestoreApiError('This activation code has expired. Request a new code from an administrator.', 400);
    }

    const uid = fbUser.uid;
    const batch = writeBatch(db);
    const nowIso = new Date().toISOString();

    const userProfile = {
      uid,
      username: invite.username,
      email: emailLower,
      fullName: invite.fullName || fbUser.displayName || invite.username,
      phone: invite.phone || null,
      role: invite.role,
      status: 'active',
      avatarUrl: fbUser.photoURL ? String(fbUser.photoURL).slice(0, 500) : null,
      departmentId: invite.departmentId || null,
      departmentName: invite.departmentName || null,
      employeeId: invite.role === 'STAFF' ? uid : null,
      employeeCode: invite.employeeCode || (invite.role === 'STAFF' ? `AVG-EMP-${uid.slice(0, 6).toUpperCase()}` : null),
      station: invite.station || 'Accra',
      jobTitle: invite.jobTitle || 'Aviation Operations Staff',
      emergencyContact: null,
      trainerId: invite.role === 'TRAINER' ? uid : null,
      trainerCode: invite.trainerCode || (invite.role === 'TRAINER' ? `AVG-TRN-${uid.slice(0, 6).toUpperCase()}` : null),
      specialization: invite.specialization || null,
      bio: null,
      inviteId: invite.id,
      lastLoginAt: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    batch.set(doc(db, 'users', uid), userProfile);
    batch.update(doc(db, 'invites', invite.id), {
      status: 'accepted',
      acceptedByUid: uid,
      updatedAt: serverTimestamp(),
    });

    if (invite.role === 'SUPER_ADMIN' || invite.role === 'TRAINING_ADMIN') {
      batch.set(doc(db, 'admins', uid), {
        uid,
        email: emailLower,
        adminRole: invite.role,
        inviteId: invite.id,
        assignedByUid: invite.createdByUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (invite.role === 'MANAGEMENT') {
      batch.set(doc(db, 'management', uid), {
        uid,
        email: emailLower,
        role: 'MANAGEMENT',
        inviteId: invite.id,
        assignedByUid: invite.createdByUid,
        createdAt: serverTimestamp(),
      });
    } else if (invite.role === 'TRAINER') {
      batch.set(doc(db, 'trainers_acl', uid), {
        uid,
        email: emailLower,
        role: 'TRAINER',
        inviteId: invite.id,
        trainerCode: userProfile.trainerCode,
        assignedByUid: invite.createdByUid,
        createdAt: serverTimestamp(),
      });
    }

    const logId = makeId('log');
    batch.set(doc(db, 'audit_logs', logId), {
      id: logId,
      actorUid: uid,
      actorEmail: emailLower,
      actorRole: invite.role,
      action: 'ACCOUNT_ACTIVATED',
      entityType: 'users',
      entityId: uid,
      summary: `Activated ${invite.role} account via Google SSO for ${emailLower}.`,
      createdAt: serverTimestamp(),
    });

    const welcomeNotifId = makeId('ntf');
    batch.set(doc(db, 'notifications', welcomeNotifId), {
      id: welcomeNotifId,
      recipientUid: uid,
      eventType: 'account_activated',
      category: 'accountSecurity',
      priority: 'normal',
      title: 'Welcome to Aviance Ghana Training Portal',
      message: `Your ${invite.role.replace(/_/g, ' ')} account is now active. Configure your push and email alert preferences in Notification Settings.`,
      linkUrl: '/portal/preferences',
      isRead: false,
      isArchived: false,
      emailQueued: true,
      idempotencyKey: `acct-activated-${uid}`,
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      void sendToExpressNotificationEngine('/api/notify/preferences', 'PUT', {
        ...DEFAULT_USER_NOTIFICATION_PREFS,
        departmentName: userProfile.departmentName,
      });
      void sendToExpressNotificationEngine('/api/notify/dispatch', 'POST', {
        eventType: 'account_activated',
        category: 'accountSecurity',
        priority: 'normal',
        recipients: [{ uid, email: emailLower, fullName: userProfile.fullName, role: invite.role }],
        title: 'Aviance Ghana Training Portal — Account Activated',
        message: 'Your Aviance Ghana Training Portal account is now active.',
        linkUrl: '/portal',
        idempotencyScope: `acct-activated-${uid}`,
      });
      return {
        ok: true,
        user: {
          ...userProfile,
          id: uid,
          authProvider: 'supabase',
        },
      } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `invites/${invite.id}`);
    }
  }

  if (pathname === '/api/auth/me' && method === 'GET') {
    const profile = await getCurrentUserProfile();
    let unread = 0;
    try {
      const notifSnap = await getDocs(query(collection(db, 'notifications'), where('recipientUid', '==', profile.uid)));
      unread = notifSnap.docs.filter((d) => !d.data().isRead).length;
    } catch {
      unread = 0;
    }
    return {
      user: profile,
      unreadNotifications: unread,
      sessionTimeoutMinutes: 45,
    } as T;
  }

  if (pathname === '/api/auth/me' && method === 'PATCH') {
    const profile = await getCurrentUserProfile();
    const updates: Record<string, any> = { updatedAt: serverTimestamp() };
    if (body.phone !== undefined) updates.phone = body.phone ? String(body.phone).slice(0, 40) : null;
    if (body.emergencyContact !== undefined) updates.emergencyContact = body.emergencyContact ? String(body.emergencyContact).slice(0, 160) : null;
    if (body.bio !== undefined) updates.bio = body.bio ? String(body.bio).slice(0, 1000) : null;
    if (body.avatarUrl !== undefined) updates.avatarUrl = body.avatarUrl ? String(body.avatarUrl).slice(0, 500) : null;
    try {
      await updateDoc(doc(db, 'users', profile.uid), updates);
      return { ok: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
    }
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    throw new FirestoreApiError(
      'Invalid credentials or unsupported login flow. Sign in through Supabase Authentication or Google SSO.',
      401
    );
  }

  if (
    pathname === '/api/auth/claim-superadmin' ||
    pathname === '/api/auth/forgot-password' ||
    pathname === '/api/auth/reset-password' ||
    pathname === '/api/auth/change-password'
  ) {
    throw new FirestoreApiError(
      'Account management is handled through Supabase Authentication.',
      400
    );
  }

  // Require authenticated user for all portal routes below
  const caller = await getCurrentUserProfile();

  // =====================================
  // 3. NOTIFICATIONS, PREFERENCES & SEARCH
  // =====================================
  if (pathname === '/api/notifications' && method === 'GET') {
    try {
      const snap = await getDocs(query(collection(db, 'notifications'), where('recipientUid', '==', caller.uid)));
      const rows = snap.docs
        .map((d) => {
          const data = d.data() as any;
          return {
            ...data,
            category: data.category || 'announcements',
            priority: data.priority || 'normal',
            isArchived: Boolean(data.isArchived),
            createdAt: toIso(data.createdAt),
            readAt: data.readAt ? toIso(data.readAt) : null,
          };
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return rows as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'notifications');
    }
  }

  if (pathname === '/api/notifications/preferences' && method === 'GET') {
    try {
      const snap = await getDoc(doc(db, 'notification_preferences', caller.uid));
      if (!snap.exists()) {
        return DEFAULT_USER_NOTIFICATION_PREFS as T;
      }
      return sanitizeNotificationPrefs(snap.data()) as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `notification_preferences/${caller.uid}`);
    }
  }

  if (pathname === '/api/notifications/preferences' && method === 'PUT') {
    const clean = sanitizeNotificationPrefs(body);
    try {
      await setDoc(doc(db, 'notification_preferences', caller.uid), {
        uid: caller.uid,
        ...clean,
        updatedAt: serverTimestamp(),
      });
      await sendToExpressNotificationEngine('/api/notify/preferences', 'PUT', {
        ...clean,
        departmentName: caller.departmentName || null,
      });
      return clean as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `notification_preferences/${caller.uid}`);
    }
  }

  if (pathname === '/api/notifications/read-all' && method === 'POST') {
    try {
      const snap = await getDocs(query(collection(db, 'notifications'), where('recipientUid', '==', caller.uid)));
      const unreadDocs = snap.docs.filter((d) => !d.data().isRead);
      if (unreadDocs.length > 0) {
        const batch = writeBatch(db);
        const readAtIso = new Date().toISOString();
        for (const d of unreadDocs) {
          batch.update(d.ref, { isRead: true, readAt: readAtIso, updatedAt: serverTimestamp() });
        }
        await batch.commit();
      }
      return { ok: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications');
    }
  }

  if (pathname.startsWith('/api/notifications/') && pathname.endsWith('/read') && method === 'PATCH') {
    const id = decodeURIComponent(pathname.split('/')[3]);
    try {
      await updateDoc(doc(db, 'notifications', id), {
        isRead: true,
        readAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
      return { ok: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
    }
  }

  if (pathname.startsWith('/api/notifications/') && pathname.endsWith('/archive') && method === 'PATCH') {
    const id = decodeURIComponent(pathname.split('/')[3]);
    const archived = body.isArchived !== false;
    try {
      await updateDoc(doc(db, 'notifications', id), {
        isArchived: archived,
        isRead: true,
        archivedAt: archived ? new Date().toISOString() : null,
        updatedAt: serverTimestamp(),
      });
      return { ok: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
    }
  }

  if (pathname.startsWith('/api/notifications/') && method === 'DELETE') {
    const id = decodeURIComponent(pathname.replace('/api/notifications/', ''));
    if (!id || id === 'preferences' || id === 'read-all') {
      throw new FirestoreApiError('Invalid notification ID.', 400);
    }
    try {
      await deleteDoc(doc(db, 'notifications', id));
      return { ok: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `notifications/${id}`);
    }
  }

  if (pathname === '/api/search' && method === 'GET') {
    const q = (urlObj.searchParams.get('q') || '').trim().toLowerCase();
    if (!q || q.length < 2) return [] as T;
    const results: Array<{ type: string; title: string; subtitle: string; link: string }> = [];

    const coursesIdx = await readPortalIndex<{ items: any[] }>('courses');
    for (const c of coursesIdx?.items || []) {
      if (
        String(c.title).toLowerCase().includes(q) ||
        String(c.code).toLowerCase().includes(q)
      ) {
        results.push({
          type: 'Course',
          title: `${c.code} — ${c.title}`,
          subtitle: c.categoryName || c.deliveryMode || 'Training Course',
          link:
            caller.role === 'SUPER_ADMIN' || caller.role === 'TRAINING_ADMIN'
              ? '/portal/courses'
              : caller.role === 'TRAINER'
              ? `/portal/trainer-courses/${c.id}`
              : '/portal/my-courses',
        });
      }
    }

    if (caller.role === 'SUPER_ADMIN' || caller.role === 'TRAINING_ADMIN') {
      const dirIdx = await readPortalIndex<{ items: any[] }>('directory');
      for (const u of dirIdx?.items || []) {
        if (
          String(u.fullName).toLowerCase().includes(q) ||
          String(u.email).toLowerCase().includes(q) ||
          String(u.employeeCode || '').toLowerCase().includes(q)
        ) {
          results.push({
            type: 'User',
            title: u.fullName,
            subtitle: `${u.role} · ${u.email}`,
            link: '/portal/users',
          });
        }
      }
    }
    return results.slice(0, 12) as T;
  }

  // =====================================
  // 4. STAFF PORTAL APIs
  // =====================================
  if (pathname === '/api/staff/dashboard' && method === 'GET') {
    try {
      const [asgSnap, attSnap, resSnap, certSnap, sessIdx] = await Promise.all([
        getDocs(query(collection(db, 'course_assignments'), where('employeeUid', '==', caller.uid))),
        getDocs(query(collection(db, 'attendance'), where('employeeUid', '==', caller.uid))),
        getDocs(query(collection(db, 'assessment_results'), where('employeeUid', '==', caller.uid))),
        getDocs(query(collection(db, 'certificates'), where('employeeUid', '==', caller.uid))),
        readPortalIndex<{ items: any[] }>('sessions'),
      ]);

      const assignments = asgSnap.docs.map((d) => ({ ...d.data(), createdAt: toIso(d.data().createdAt) })) as any[];
      const courseIds = new Set(assignments.filter((a) => a.status !== 'cancelled').map((a) => a.courseId));

      const attCounts: Record<string, number> = { Present: 0, Late: 0, Excused: 0, Absent: 0 };
      for (const d of attSnap.docs) {
        const st = d.data().status;
        if (st in attCounts) attCounts[st]++;
      }

      const upcomingSessions = (sessIdx?.items || [])
        .filter((s) => courseIds.has(s.courseId) && s.status === 'scheduled')
        .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime())
        .slice(0, 6);

      const recentResults = resSnap.docs
        .map((d) => ({ ...d.data(), gradedAt: toIso(d.data().gradedAt) }) as any)
        .filter((r) => r.publishedToTrainee)
        .slice(0, 6);

      const certs = certSnap.docs.map((d) => d.data());
      const totalTrainingHours = assignments
        .filter((a) => a.status === 'completed')
        .reduce((sum, a) => sum + Number(a.durationHours || 0), 0);
      const departmentCourseProgress = buildDepartmentCourseProgressEntries(
        assignments,
        caller.departmentName || 'Operations'
      );
      return {
        assignments,
        attendanceSummary: attCounts,
        upcomingSessions,
        recentResults,
        certificates: certs,
        certificatesCount: certs.length,
        totalTrainingHours,
        departmentCourseProgress,
      } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'course_assignments');
    }
  }

  if (pathname.startsWith('/api/staff/courses/') && method === 'GET') {
    const assignmentId = decodeURIComponent(pathname.replace('/api/staff/courses/', ''));
    let asgSnap;
    try {
      asgSnap = await getDoc(doc(db, 'course_assignments', assignmentId));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `course_assignments/${assignmentId}`);
    }
    if (!asgSnap.exists()) throw new FirestoreApiError('Enrolment not found.', 404);
    const assignment = asgSnap.data() as any;
    const courseId = assignment.courseId;

    try {
      const [courseSnap, sessIdx, matSnap, attSnap, resSnap] = await Promise.all([
        getDoc(doc(db, 'courses', courseId)),
        readPortalIndex<{ items: any[] }>('sessions'),
        getDocs(query(collection(db, 'learning_materials'), where('isPublished', '==', true))),
        getDocs(query(collection(db, 'attendance'), where('employeeUid', '==', caller.uid))),
        getDocs(query(collection(db, 'assessment_results'), where('employeeUid', '==', caller.uid))),
      ]);

      return {
        assignment,
        course: courseSnap.exists() ? courseSnap.data() : { title: assignment.courseTitle, code: assignment.courseCode },
        sessions: (sessIdx?.items || []).filter((s) => s.courseId === courseId),
        materials: matSnap.docs.map((d) => d.data()).filter((m: any) => m.courseId === courseId),
        attendance: attSnap.docs
          .map((d) => ({ ...d.data(), recordedAt: toIso(d.data().recordedAt) }))
          .filter((a: any) => a.courseId === courseId),
        results: resSnap.docs
          .map((d) => ({ ...d.data(), gradedAt: toIso(d.data().gradedAt) }))
          .filter((r: any) => r.courseId === courseId && r.publishedToTrainee),
      } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'learning_materials');
    }
  }

  if (pathname === '/api/staff/materials' && method === 'GET') {
    try {
      const [asgSnap, matSnap] = await Promise.all([
        getDocs(query(collection(db, 'course_assignments'), where('employeeUid', '==', caller.uid))),
        getDocs(query(collection(db, 'learning_materials'), where('isPublished', '==', true))),
      ]);
      const courseMap = new Map<string, any>();
      for (const d of asgSnap.docs) {
        const a = d.data() as any;
        if (a.status !== 'cancelled') courseMap.set(a.courseId, a);
      }
      const rows = matSnap.docs
        .map((d) => ({ ...d.data(), createdAt: toIso(d.data().createdAt) }) as any)
        .filter((m) => courseMap.has(m.courseId))
        .map((m) => ({
          ...m,
          courseTitle: m.courseTitle || courseMap.get(m.courseId)?.courseTitle || '',
          courseCode: courseMap.get(m.courseId)?.courseCode || '',
        }));
      return rows as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'learning_materials');
    }
  }

  if (pathname === '/api/staff/results' && method === 'GET') {
    try {
      const snap = await getDocs(query(collection(db, 'assessment_results'), where('employeeUid', '==', caller.uid)));
      return snap.docs
        .map((d) => ({ ...d.data(), gradedAt: toIso(d.data().gradedAt) }) as any)
        .filter((r) => r.publishedToTrainee) as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'assessment_results');
    }
  }

  if (pathname === '/api/staff/certificates' && method === 'GET') {
    try {
      const snap = await getDocs(query(collection(db, 'certificates'), where('employeeUid', '==', caller.uid)));
      return snap.docs.map((d) => d.data()) as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'certificates');
    }
  }

  if (pathname === '/api/staff/passport' && method === 'GET') {
    try {
      const [asgSnap, certSnap] = await Promise.all([
        getDocs(query(collection(db, 'course_assignments'), where('employeeUid', '==', caller.uid))),
        getDocs(query(collection(db, 'certificates'), where('employeeUid', '==', caller.uid))),
      ]);
      const assignments = asgSnap.docs.map((d) => d.data() as any);
      const totalTrainingHours = assignments
        .filter((a) => a.status === 'completed')
        .reduce((sum, a) => sum + Number(a.durationHours || 0), 0);

      return {
        employee: {
          fullName: caller.fullName,
          email: caller.email,
          employeeCode: caller.employeeCode,
          jobTitle: caller.jobTitle,
          departmentName: caller.departmentName,
          station: caller.station,
        },
        totalTrainingHours,
        assignments,
        certificates: certSnap.docs.map((d) => d.data()),
      } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'course_assignments');
    }
  }

  // =====================================
  // 5. TRAINER PORTAL APIs
  // =====================================
  if (pathname === '/api/trainer/dashboard' && method === 'GET') {
    try {
      const [courseSnap, asgSnap, sessIdx] = await Promise.all([
        getDocs(query(collection(db, 'courses'), where('trainerUid', '==', caller.uid))),
        getDocs(query(collection(db, 'course_assignments'), where('trainerUid', '==', caller.uid))),
        readPortalIndex<{ items: any[] }>('sessions'),
      ]);
      const cohortAssignments = asgSnap.docs.map((d) => d.data() as any);
      const enrolledByCourse = new Map<string, number>();
      for (const a of cohortAssignments) {
        if (a.status !== 'cancelled') {
          enrolledByCourse.set(a.courseId, (enrolledByCourse.get(a.courseId) || 0) + 1);
        }
      }
      const myCourses = courseSnap.docs.map((d) => {
        const c = d.data() as any;
        return {
          ...c,
          enrolledCount: enrolledByCourse.get(c.id) || 0,
        };
      });
      const courseIds = new Set(myCourses.map((c) => c.id));
      const upcomingSessions = (sessIdx?.items || []).filter(
        (s) => s.trainerUid === caller.uid || courseIds.has(s.courseId)
      );
      return {
        courses: myCourses,
        sessions: upcomingSessions,
        upcomingSessions,
        departmentCourseProgress: buildDepartmentCourseProgressEntries(
          cohortAssignments,
          caller.departmentName || 'Operations'
        ),
      } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'courses');
    }
  }

  if (pathname.startsWith('/api/trainer/courses/') && pathname.endsWith('/details') && method === 'GET') {
    const courseId = decodeURIComponent(pathname.split('/')[4]);
    try {
      const [courseSnap, asgSnap, sessIdx, matSnap, assessSnap, attSnap, resSnap] = await Promise.all([
        getDoc(doc(db, 'courses', courseId)),
        getDocs(query(collection(db, 'course_assignments'), where('trainerUid', '==', caller.uid))),
        readPortalIndex<{ items: any[] }>('sessions'),
        getDocs(query(collection(db, 'learning_materials'), where('trainerUid', '==', caller.uid))),
        getDocs(query(collection(db, 'assessments'), where('trainerUid', '==', caller.uid))),
        getDocs(query(collection(db, 'attendance'), where('trainerUid', '==', caller.uid))),
        getDocs(query(collection(db, 'assessment_results'), where('trainerUid', '==', caller.uid))),
      ]);
      if (!courseSnap.exists()) throw new FirestoreApiError('Course not found.', 404);
      const course = courseSnap.data() as any;

      const participants = asgSnap.docs
        .map((d) => d.data() as any)
        .filter((a) => a.courseId === courseId && a.status !== 'cancelled')
        .map((a) => ({
          assignmentId: a.id,
          employeeId: a.employeeUid,
          employeeCode: a.employeeCode || '—',
          fullName: a.employeeName,
          departmentName: a.departmentName || null,
          station: a.station || 'Accra',
          status: a.status,
          progressPercent: a.progressPercent || 0,
        }));

      return {
        course,
        participants,
        sessions: (sessIdx?.items || []).filter((s) => s.courseId === courseId),
        materials: matSnap.docs.map((d) => d.data()).filter((m: any) => m.courseId === courseId),
        assessments: assessSnap.docs.map((d) => d.data()).filter((a: any) => a.courseId === courseId),
        attendance: attSnap.docs.map((d) => d.data()).filter((a: any) => a.courseId === courseId),
        results: resSnap.docs.map((d) => d.data()).filter((r: any) => r.courseId === courseId),
      } as T;
    } catch (err) {
      if (err instanceof FirestoreApiError) throw err;
      handleFirestoreError(err, OperationType.GET, `courses/${courseId}`);
    }
  }

  if (pathname.startsWith('/api/trainer/sessions/') && pathname.endsWith('/attendance') && method === 'POST') {
    const sessionId = decodeURIComponent(pathname.split('/')[4]);
    const records: Array<{ assignmentId: string; employeeId: string; status: string; remarks?: string }> =
      Array.isArray(body.records) ? body.records : [];
    if (records.length === 0) throw new FirestoreApiError('No attendance records provided.', 400);

    let sessSnap;
    try {
      sessSnap = await getDoc(doc(db, 'course_sessions', sessionId));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `course_sessions/${sessionId}`);
    }
    if (!sessSnap.exists()) throw new FirestoreApiError('Training session not found.', 404);
    const session = sessSnap.data() as any;

    const batch = writeBatch(db);
    for (const r of records) {
      const empUid = String(r.employeeId);
      const attId = `${sessionId}_${empUid}`;
      const existingSnap = await getDoc(doc(db, 'attendance', attId)).catch(() => null);
      if (existingSnap?.exists()) {
        batch.update(doc(db, 'attendance', attId), {
          status: r.status,
          remarks: r.remarks ? String(r.remarks).slice(0, 400) : null,
          updatedByUid: caller.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'attendance', attId), {
          id: attId,
          sessionId,
          sessionTitle: session.sessionTitle,
          startTime: session.startTime,
          courseId: session.courseId,
          courseTitle: session.courseTitle,
          trainerUid: session.trainerUid || caller.uid,
          assignmentId: String(r.assignmentId),
          employeeUid: empUid,
          status: r.status,
          remarks: r.remarks ? String(r.remarks).slice(0, 400) : null,
          recordedByUid: caller.uid,
          updatedByUid: caller.uid,
          recordedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    try {
      await batch.commit();
      await appendAuditLog({
        actorUid: caller.uid,
        actorEmail: caller.email,
        actorRole: caller.role,
        action: 'ATTENDANCE_RECORDED',
        entityType: 'attendance',
        entityId: sessionId,
        summary: `Recorded attendance for ${records.length} trainees in session "${session.sessionTitle}".`,
      });
      return { ok: true, count: records.length } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'attendance');
    }
  }

  if (pathname.startsWith('/api/trainer/courses/') && pathname.endsWith('/materials') && method === 'POST') {
    const courseId = decodeURIComponent(pathname.split('/')[4]);
    let courseSnap;
    try {
      courseSnap = await getDoc(doc(db, 'courses', courseId));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `courses/${courseId}`);
    }
    if (!courseSnap.exists()) throw new FirestoreApiError('Course not found.', 404);
    const course = courseSnap.data() as any;

    const matId = makeId('mat');
    const payload = {
      id: matId,
      courseId,
      courseTitle: course.title,
      trainerUid: course.trainerUid || caller.uid,
      title: String(body.title || '').trim().slice(0, 180),
      description: body.description ? String(body.description).trim().slice(0, 600) : null,
      materialType: body.materialType || 'PDF',
      fileUrl: String(body.fileUrl || '').trim().slice(0, 600),
      fileSizeLabel: body.fileSizeLabel ? String(body.fileSizeLabel).slice(0, 40) : null,
      isPublished: true,
      uploadedByUid: caller.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'learning_materials', matId), payload);
      const enrolledRecipients = await buildEnrolledRecipientsForCourse(courseId);
      for (const rec of enrolledRecipients) {
        const notifId = makeId('ntf');
        batch.set(doc(db, 'notifications', notifId), {
          id: notifId,
          recipientUid: rec.uid,
          eventType: 'material_uploaded',
          category: 'learningMaterials',
          priority: 'normal',
          referenceType: 'learning_material',
          referenceId: matId,
          idempotencyKey: `mat-${matId}-${rec.uid}`,
          title: `New Learning Material: ${payload.title}`,
          message: `${caller.fullName} uploaded "${payload.title}" (${payload.materialType}) to ${course.title}.`,
          linkUrl: '/portal/materials',
          isRead: false,
          isArchived: false,
          emailQueued: true,
          createdByUid: caller.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await appendAuditLog({
        actorUid: caller.uid,
        actorEmail: caller.email,
        actorRole: caller.role,
        action: 'MATERIAL_UPLOADED',
        entityType: 'learning_materials',
        entityId: matId,
        summary: `Uploaded material "${payload.title}" to ${course.title}.`,
      });
      if (enrolledRecipients.length > 0) {
        void sendToExpressNotificationEngine('/api/notify/dispatch', 'POST', {
          eventType: 'material_uploaded',
          category: 'learningMaterials',
          priority: 'normal',
          recipients: enrolledRecipients,
          title: `New Learning Material: ${payload.title}`,
          message: `New learning material "${payload.title}" has been added to ${course.title}.`,
          linkUrl: '/portal/materials',
          idempotencyScope: `mat-${matId}`,
          variables: {
            courseTitle: course.title,
            courseCode: course.code || '',
            materialTitle: payload.title,
          },
        });
      }
      return payload as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `learning_materials/${matId}`);
    }
  }

  if (pathname.startsWith('/api/trainer/courses/') && pathname.endsWith('/assessments') && method === 'POST') {
    const courseId = decodeURIComponent(pathname.split('/')[4]);
    let courseSnap;
    try {
      courseSnap = await getDoc(doc(db, 'courses', courseId));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `courses/${courseId}`);
    }
    if (!courseSnap.exists()) throw new FirestoreApiError('Course not found.', 404);
    const course = courseSnap.data() as any;

    const assessId = makeId('asm');
    const maxScore = Number(body.maxScore || 100);
    const passScore = Number(body.passScore || 70);
    if (passScore < 0 || passScore > maxScore) {
      throw new FirestoreApiError('Pass score must be between 0 and max score.', 400);
    }

    const payload = {
      id: assessId,
      courseId,
      courseTitle: course.title,
      trainerUid: course.trainerUid || caller.uid,
      title: String(body.title || '').trim().slice(0, 180),
      assessmentType: body.assessmentType || 'Written Examination',
      instructions: body.instructions ? String(body.instructions).trim().slice(0, 2000) : null,
      maxScore,
      passScore,
      assessmentDate: String(body.assessmentDate || new Date().toISOString().split('T')[0]).slice(0, 64),
      isPublished: true,
      createdByUid: caller.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'assessments', assessId), payload);
      const enrolledRecipients = await buildEnrolledRecipientsForCourse(courseId);
      for (const rec of enrolledRecipients) {
        const notifId = makeId('ntf');
        batch.set(doc(db, 'notifications', notifId), {
          id: notifId,
          recipientUid: rec.uid,
          eventType: 'assessment_deadline',
          category: 'assessmentsDeadlines',
          priority: 'high',
          referenceType: 'assessment',
          referenceId: assessId,
          idempotencyKey: `asm-${assessId}-${rec.uid}`,
          title: `Assessment Scheduled: ${payload.title}`,
          message: `${payload.assessmentType} for ${course.title} is scheduled on ${payload.assessmentDate}.`,
          linkUrl: '/portal/my-courses',
          isRead: false,
          isArchived: false,
          emailQueued: true,
          createdByUid: caller.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await appendAuditLog({
        actorUid: caller.uid,
        actorEmail: caller.email,
        actorRole: caller.role,
        action: 'ASSESSMENT_CREATED',
        entityType: 'assessments',
        entityId: assessId,
        summary: `Created assessment "${payload.title}" for ${course.title}.`,
      });
      if (enrolledRecipients.length > 0) {
        void sendToExpressNotificationEngine('/api/notify/dispatch', 'POST', {
          eventType: 'assessment_deadline',
          category: 'assessmentsDeadlines',
          priority: 'high',
          recipients: enrolledRecipients,
          title: `Assessment Notice: ${payload.title}`,
          message: `An assessment (${payload.title}) for ${course.title} is scheduled for ${payload.assessmentDate}.`,
          linkUrl: '/portal/my-courses',
          idempotencyScope: `asm-${assessId}`,
          variables: {
            courseTitle: course.title,
            assessmentTitle: payload.title,
            assessmentDate: payload.assessmentDate,
          },
        });
      }
      return payload as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `assessments/${assessId}`);
    }
  }

  if (pathname.startsWith('/api/trainer/assessments/') && pathname.endsWith('/results') && method === 'POST') {
    const assessmentId = decodeURIComponent(pathname.split('/')[4]);
    const assignmentId = String(body.assignmentId || '');
    const score = Number(body.score || 0);
    const publishedToTrainee = body.publishedToTrainee !== false;
    const feedback = body.feedback ? String(body.feedback).trim().slice(0, 1000) : null;

    let assessSnap;
    let asgSnap;
    try {
      [assessSnap, asgSnap] = await Promise.all([
        getDoc(doc(db, 'assessments', assessmentId)),
        getDoc(doc(db, 'course_assignments', assignmentId)),
      ]);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `assessments/${assessmentId}`);
    }
    if (!assessSnap.exists() || !asgSnap.exists()) {
      throw new FirestoreApiError('Assessment or enrolment record not found.', 404);
    }

    const assessment = assessSnap.data() as any;
    const assignment = asgSnap.data() as any;
    if (score < 0 || score > assessment.maxScore) {
      throw new FirestoreApiError(`Score must be between 0 and ${assessment.maxScore}.`, 400);
    }

    const passed = score >= assessment.passScore;
    const resultId = `${assessmentId}_${assignmentId}`;
    const existingRes = await getDoc(doc(db, 'assessment_results', resultId)).catch(() => null);

    const batch = writeBatch(db);
    if (existingRes?.exists()) {
      batch.update(doc(db, 'assessment_results', resultId), {
        score,
        passed,
        feedback,
        publishedToTrainee,
        gradedByUid: caller.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(doc(db, 'assessment_results', resultId), {
        id: resultId,
        assessmentId,
        assessmentTitle: assessment.title,
        assessmentType: assessment.assessmentType,
        courseId: assessment.courseId,
        courseTitle: assessment.courseTitle || assignment.courseTitle,
        trainerUid: assessment.trainerUid || caller.uid,
        assignmentId,
        employeeUid: assignment.employeeUid,
        score,
        maxScore: assessment.maxScore,
        passScore: assessment.passScore,
        passed,
        feedback,
        publishedToTrainee,
        gradedByUid: caller.uid,
        gradedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, 'course_assignments', assignmentId), {
      status: passed ? 'completed' : 'in_progress',
      progressPercent: passed ? 100 : 75,
      completionDate: passed ? new Date().toISOString() : null,
      updatedAt: serverTimestamp(),
    });

    if (publishedToTrainee) {
      const notifId = makeId('ntf');
      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientUid: assignment.employeeUid,
        eventType: 'results_published',
        category: 'resultsPublished',
        priority: 'high',
        referenceType: 'assessment_result',
        referenceId: resultId,
        idempotencyKey: `res-${resultId}-${score}`,
        title: `Assessment Result: ${assessment.title}`,
        message: `Your evaluation for ${assignment.courseTitle} has been published (${score}/${assessment.maxScore}).`,
        linkUrl: '/portal/results',
        isRead: false,
        isArchived: false,
        emailQueued: true,
        createdByUid: caller.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      await appendAuditLog({
        actorUid: caller.uid,
        actorEmail: caller.email,
        actorRole: caller.role,
        action: 'RESULT_GRADED',
        entityType: 'assessment_results',
        entityId: resultId,
        summary: `Graded ${assignment.employeeName} in "${assessment.title}" (${score}/${assessment.maxScore}).`,
      });
      if (publishedToTrainee) {
        const dirIdx = await readPortalIndex<{ items: any[] }>('directory').catch(() => null);
        const staffRec = (dirIdx?.items || []).find((u) => String(u.uid) === String(assignment.employeeUid));
        void sendToExpressNotificationEngine('/api/notify/dispatch', 'POST', {
          eventType: 'results_published',
          category: 'resultsPublished',
          priority: 'high',
          recipients: [
            {
              uid: assignment.employeeUid,
              email: staffRec?.email || null,
              fullName: assignment.employeeName,
            },
          ],
          // Privacy rule: email/push dispatch NEVER discloses exact score on push lock screen
          title: `Assessment Results Published: ${assignment.courseTitle}`,
          message: `Your evaluation for "${assessment.title}" has been published. Sign in to view your score and feedback.`,
          linkUrl: '/portal/results',
          idempotencyScope: `res-${resultId}-${score}`,
          variables: {
            courseTitle: assignment.courseTitle,
            assessmentTitle: assessment.title,
          },
        });
      }
      return { ok: true, passed } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `assessment_results/${resultId}`);
    }
  }

  // =====================================
  // 6. ADMIN / GOVERNANCE / MANAGEMENT APIs
  // =====================================
  if (pathname === '/api/admin/system-health' && method === 'GET') {
    const start = performance.now();
    let databaseConnected = false;
    try {
      await getDocFromServer(doc(db, 'public_site', 'bootstrap'));
      databaseConnected = true;
    } catch {
      databaseConnected = false;
    }
    const latency = Math.max(1, Math.round(performance.now() - start));
    return {
      databaseConnected,
      dbLatencyMs: latency,
      timezone: 'Africa/Accra',
      engine: 'Supabase Postgres',
      memoryMb: 64,
    } as T;
  }

  if (pathname === '/api/admin/overview' && method === 'GET') {
    const [dirIdx, crsIdx, enrIdx, sesIdx, crtIdx, enqIdx, catIdx, audIdx] = await Promise.all([
      readPortalIndex<{ items: any[] }>('directory'),
      readPortalIndex<{ items: any[] }>('courses'),
      readPortalIndex<{ items: any[] }>('enrolments'),
      readPortalIndex<{ items: any[] }>('sessions'),
      readPortalIndex<{ items: any[] }>('certificates'),
      readPortalIndex<{ items: any[] }>('enquiries'),
      readPortalIndex<{ departments?: any[] }>('catalog_options'),
      caller.role === 'SUPER_ADMIN' ? readPortalIndex<{ logs: any[] }>('audit_recent') : Promise.resolve(null),
    ]);

    const dirItems = dirIdx?.items || [];
    const syncedDir = await syncDirectoryStatuses(dirItems);
    if (syncedDir.changed) {
      setDoc(doc(db, 'portal_indexes', 'directory'), {
        key: 'directory',
        items: syncedDir.items,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    const enrSynced = await syncLiveAssignments(enrIdx?.items || []);
    if (enrSynced.changed) {
      setDoc(doc(db, 'portal_indexes', 'enrolments'), {
        key: 'enrolments',
        items: enrSynced.items,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    let enquiryItems = enqIdx?.items || [];
    if (caller.email.toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL) {
      try {
        const liveEnqSnap = await getDocs(collection(db, 'contact_enquiries'));
        const liveList = liveEnqSnap.docs.map((d) => ({ ...d.data(), createdAt: toIso(d.data().createdAt) })) as any[];
        if (liveList.length !== enquiryItems.length) {
          enquiryItems = liveList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          setDoc(doc(db, 'portal_indexes', 'enquiries'), {
            key: 'enquiries',
            items: enquiryItems,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      } catch {
        // Ignore enquiry live sync error
      }
    }

    const users = syncedDir.items;
    const courses = crsIdx?.items || [];
    const enrolments = enrSynced.items;
    const sessions = sesIdx?.items || [];
    const certificates = crtIdx?.items || [];
    const departments = (catIdx?.departments || DEFAULT_DEPARTMENTS).map((d: any) => d.name);

    return {
      counts: {
        users: users.length,
        activeUsers: users.filter((u) => u.status === 'active').length,
        invitedUsers: users.filter((u) => u.status === 'invited').length,
        employees: users.filter((u) => u.role === 'STAFF' || u.employeeCode).length,
        courses: courses.length,
        publishedCourses: courses.filter((c) => c.status === 'published').length,
        enrolments: enrolments.length,
        completedEnrolments: enrolments.filter((a) => a.status === 'completed').length,
        sessions: sessions.length,
        newEnquiries: enquiryItems.filter((e) => e.status === 'new').length,
        certificates: certificates.length,
      },
      departments,
      departmentCourseProgress: buildDepartmentCourseProgressEntries(
        enrolments,
        caller.departmentName || 'Operations'
      ),
      recentLogs: (audIdx?.logs || []).slice(0, 12),
    } as T;
  }

  if (pathname === '/api/admin/departments' && method === 'GET') {
    const idx = await readPortalIndex<{ departments: any[] }>('catalog_options');
    return (idx?.departments || DEFAULT_DEPARTMENTS) as T;
  }

  if (pathname === '/api/admin/users' && method === 'GET') {
    const dirIdx = await readPortalIndex<{ items: any[] }>('directory');
    const { items, changed } = await syncDirectoryStatuses(dirIdx?.items || []);
    if (changed) {
      setDoc(doc(db, 'portal_indexes', 'directory'), {
        key: 'directory',
        items,
        updatedAt: serverTimestamp(),
      }).catch(() => {});

      // Refresh trainers list in catalog_options if any trainer activated
      const catIdx = await readPortalIndex<any>('catalog_options');
      if (catIdx) {
        const activeTrainers = items
          .filter((u) => u.role === 'TRAINER' && u.uid)
          .map((u) => ({
            id: u.uid,
            uid: u.uid,
            fullName: u.fullName,
            trainerCode: u.trainerCode,
            specialization: u.specialization || null,
          }));
        setDoc(doc(db, 'portal_indexes', 'catalog_options'), {
          ...catIdx,
          key: 'catalog_options',
          trainers: activeTrainers,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }

    const filtered =
      caller.role === 'TRAINING_ADMIN'
        ? items.filter((u) => u.role === 'STAFF' || u.role === 'TRAINER')
        : items;
    return filtered as T;
  }

  if (pathname === '/api/admin/users' && method === 'POST') {
    if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'TRAINING_ADMIN') {
      throw new FirestoreApiError('Access denied.', 403);
    }
    const role = body.role as string;
    if (caller.role === 'TRAINING_ADMIN' && role !== 'STAFF' && role !== 'TRAINER') {
      throw new FirestoreApiError('Training Administrators may only provision Staff or Trainer accounts.', 403);
    }

    const email = String(body.email || '').trim().toLowerCase();
    const username = String(body.username || '').trim().toLowerCase();
    const fullName = String(body.fullName || '').trim();
    if (!email.includes('@') || username.length < 3 || fullName.length < 2) {
      throw new FirestoreApiError('Full name, valid email, and username (3+ chars) are required.', 400);
    }

    const [dirIdx, catIdx, cmsIdx] = await Promise.all([
      readPortalIndex<{ items: any[] }>('directory'),
      readPortalIndex<any>('catalog_options'),
      caller.role === 'SUPER_ADMIN' ? readPortalIndex<any>('cms_bundle') : Promise.resolve(null),
    ]);
    const dirItems = dirIdx?.items || [];
    if (dirItems.some((u) => u.email === email || u.username === username)) {
      throw new FirestoreApiError('Duplicate account detected: email or username already exists.', 409);
    }
    if (body.employeeCode && dirItems.some((u) => u.employeeCode === body.employeeCode)) {
      throw new FirestoreApiError('Duplicate employee ID detected.', 409);
    }

    const dept = (catIdx?.departments || DEFAULT_DEPARTMENTS).find(
      (d: any) => String(d.id) === String(body.departmentId || '')
    );
    const inviteId = makeId('inv');
    const { formattedCode, normalizedCode } = generateShortActivationCode();
    const shortCodeHash = await sha256Hex(normalizedCode);
    const expiresAtMs = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const employeeCode =
      role === 'STAFF' || body.employeeCode
        ? String(body.employeeCode || `AVG-EMP-${Math.floor(1000 + Math.random() * 9000)}`)
        : null;
    const trainerCode =
      role === 'TRAINER'
        ? String(body.trainerCode || `AVG-TRN-${Math.floor(100 + Math.random() * 900)}`)
        : null;

    const inviteDoc = {
      id: inviteId,
      email,
      username,
      fullName: fullName.slice(0, 140),
      phone: body.phone ? String(body.phone).trim().slice(0, 40) : null,
      role,
      departmentId: dept ? String(dept.id) : null,
      departmentName: dept ? String(dept.name) : null,
      employeeCode,
      jobTitle: body.jobTitle ? String(body.jobTitle).trim().slice(0, 120) : 'Aviation Operations Staff',
      station: body.station || 'Accra',
      specialization: body.specialization ? String(body.specialization).trim().slice(0, 200) : null,
      trainerCode,
      shortCodeHash,
      status: 'pending',
      expiresAtMs,
      createdByUid: caller.uid,
      acceptedByUid: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const newDirEntry = {
      id: inviteId,
      uid: null,
      inviteId,
      username,
      email,
      fullName: inviteDoc.fullName,
      phone: inviteDoc.phone,
      role,
      status: 'invited',
      departmentId: inviteDoc.departmentId,
      departmentName: inviteDoc.departmentName,
      employeeId: null,
      employeeCode,
      jobTitle: inviteDoc.jobTitle,
      station: inviteDoc.station,
      trainerId: null,
      trainerCode,
      specialization: inviteDoc.specialization,
      createdAt: new Date().toISOString(),
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'invites', inviteId), inviteDoc);
    batch.set(doc(db, 'portal_indexes', 'directory'), {
      key: 'directory',
      items: [newDirEntry, ...dirItems],
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `invites/${inviteId}`);
    }

    await appendAuditLog({
      actorUid: caller.uid,
      actorEmail: caller.email,
      actorRole: caller.role,
      action: 'USER_PROVISIONED',
      entityType: 'invites',
      entityId: inviteId,
      summary: `Provisioned ${role} invitation for ${fullName} (${email}).`,
    });

    const publicOrigin = resolvePublicOrigin(cmsIdx?.appConfig?.publicPortalUrl || DEFAULT_APP_CONFIG.publicPortalUrl);
    const activationLink = `/?activate=${encodeURIComponent(formattedCode)}`;
    const activationUrl = publicOrigin ? `${publicOrigin}${activationLink}` : activationLink;
    const devOrigin = typeof window !== 'undefined' ? window.location.origin : publicOrigin;
    const devActivationUrl = `${devOrigin}${activationLink}`;

    return {
      profile: newDirEntry,
      activationCode: formattedCode,
      activationLink,
      activationUrl,
      devActivationUrl,
      sharedUrlLive: true,
    } as T;
  }

  if (pathname.startsWith('/api/admin/users/') && pathname.endsWith('/reinvite') && method === 'POST') {
    const targetId = decodeURIComponent(pathname.split('/')[4]);
    const dirIdx = await readPortalIndex<{ items: any[] }>('directory');
    const target = (dirIdx?.items || []).find((u) => String(u.id) === targetId || String(u.inviteId) === targetId);
    if (!target || !target.inviteId) {
      throw new FirestoreApiError('Pending invitation not found for this account.', 404);
    }

    const { formattedCode, normalizedCode } = generateShortActivationCode();
    const shortCodeHash = await sha256Hex(normalizedCode);
    const expiresAtMs = Date.now() + 7 * 24 * 60 * 60 * 1000;

    try {
      await updateDoc(doc(db, 'invites', target.inviteId), {
        shortCodeHash,
        expiresAtMs,
        status: 'pending',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `invites/${target.inviteId}`);
    }

    const publicOrigin = resolvePublicOrigin(DEFAULT_APP_CONFIG.publicPortalUrl);
    const activationLink = `/?activate=${encodeURIComponent(formattedCode)}`;
    const activationUrl = publicOrigin ? `${publicOrigin}${activationLink}` : activationLink;
    const devOrigin = typeof window !== 'undefined' ? window.location.origin : publicOrigin;

    await appendAuditLog({
      actorUid: caller.uid,
      actorEmail: caller.email,
      actorRole: caller.role,
      action: 'ACTIVATION_LINK_ISSUED',
      entityType: 'invites',
      entityId: target.inviteId,
      summary: `Generated fresh activation code for ${target.email}.`,
    });

    return {
      activationCode: formattedCode,
      activationLink,
      activationUrl,
      devActivationUrl: `${devOrigin}${activationLink}`,
      sharedUrlLive: true,
      recipientName: target.fullName,
      recipientEmail: target.email,
    } as T;
  }

  if (pathname.startsWith('/api/admin/users/') && method === 'PATCH') {
    const targetId = decodeURIComponent(pathname.replace('/api/admin/users/', ''));
    const dirIdx = await readPortalIndex<{ items: any[] }>('directory');
    const items = dirIdx?.items || [];
    const idx = items.findIndex((u) => String(u.id) === targetId || String(u.uid) === targetId);
    if (idx === -1) throw new FirestoreApiError('User account not found.', 404);

    const existing = items[idx];
    if (caller.role === 'TRAINING_ADMIN' && existing.role !== 'STAFF' && existing.role !== 'TRAINER') {
      throw new FirestoreApiError('Training Administrators may only manage Staff and Trainer accounts.', 403);
    }

    const updatedStatus = body.status || existing.status;
    const updatedItem = {
      ...existing,
      status: updatedStatus,
      fullName: body.fullName || existing.fullName,
      phone: body.phone !== undefined ? body.phone : existing.phone,
    };
    const nextItems = [...items];
    nextItems[idx] = updatedItem;

    const batch = writeBatch(db);
    if (existing.uid) {
      batch.update(doc(db, 'users', existing.uid), {
        status: updatedStatus === 'suspended' ? 'suspended' : 'active',
        updatedAt: serverTimestamp(),
      });
    } else if (existing.inviteId && updatedStatus === 'suspended') {
      batch.update(doc(db, 'invites', existing.inviteId), {
        status: 'revoked',
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'portal_indexes', 'directory'), {
      key: 'directory',
      items: nextItems,
      updatedAt: serverTimestamp(),
    });
    if (existing.uid && updatedStatus !== existing.status) {
      const ntfId = makeId('ntf');
      batch.set(doc(db, 'notifications', ntfId), {
        id: ntfId,
        recipientUid: existing.uid,
        eventType: 'account_suspended',
        category: 'accountSecurity',
        priority: updatedStatus === 'suspended' ? 'urgent' : 'high',
        title: `Account Access Updated (${updatedStatus})`,
        message: `Your Aviance Ghana portal account status was updated to "${updatedStatus}".`,
        linkUrl: '/portal/profile',
        isRead: false,
        isArchived: false,
        emailQueued: true,
        createdByUid: caller.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      await appendAuditLog({
        actorUid: caller.uid,
        actorEmail: caller.email,
        actorRole: caller.role,
        action: 'USER_UPDATED',
        entityType: 'users',
        entityId: targetId,
        summary: `Updated account status (${updatedStatus}) for ${existing.email}.`,
      });
      if (existing.uid && updatedStatus !== existing.status) {
        void sendToExpressNotificationEngine('/api/notify/dispatch', 'POST', {
          eventType: 'account_suspended',
          category: 'accountSecurity',
          priority: updatedStatus === 'suspended' ? 'urgent' : 'high',
          recipients: [{ uid: existing.uid, email: existing.email, fullName: existing.fullName }],
          title: `Aviance Account Status Updated (${updatedStatus})`,
          message: `Your Aviance Ghana Training Portal account access status has been changed to ${updatedStatus}.`,
          linkUrl: '/portal/profile',
          variables: { status: updatedStatus },
        });
      }
      return updatedItem as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetId}`);
    }
  }

  if (pathname === '/api/admin/staff/import-csv' && method === 'POST') {
    const csvText = String(body.csvText || '').trim();
    if (!csvText) throw new FirestoreApiError('CSV data is empty.', 400);

    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const startIdx = lines[0]?.toLowerCase().includes('email') ? 1 : 0;

    const dirIdx = await readPortalIndex<{ items: any[] }>('directory');
    const catIdx = await readPortalIndex<any>('catalog_options');
    const dirItems = [...(dirIdx?.items || [])];
    const depts = catIdx?.departments || DEFAULT_DEPARTMENTS;

    let createdCount = 0;
    let skippedCount = 0;
    const errors: string[] = [];
    const batch = writeBatch(db);

    for (let i = startIdx; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      const [fullName, emailRaw, employeeCode, deptCode, jobTitle, stationRaw] = cols;
      const email = (emailRaw || '').toLowerCase();
      if (!fullName || !email.includes('@')) {
        skippedCount++;
        errors.push(`Row ${i + 1}: invalid name or email`);
        continue;
      }
      if (dirItems.some((u) => u.email === email || (employeeCode && u.employeeCode === employeeCode))) {
        skippedCount++;
        errors.push(`Row ${i + 1}: duplicate (${email})`);
        continue;
      }

      const dept = depts.find((d: any) => d.code?.toLowerCase() === (deptCode || '').toLowerCase());
      const station = ['Accra', 'Kumasi', 'Tamale'].includes(stationRaw) ? stationRaw : 'Accra';
      const inviteId = makeId('inv');
      const username = email.split('@')[0].replace(/[^a-z0-9._-]/g, '').slice(0, 40) || `staff_${i}`;
      const { normalizedCode } = generateShortActivationCode();
      const shortCodeHash = await sha256Hex(normalizedCode);

      batch.set(doc(db, 'invites', inviteId), {
        id: inviteId,
        email,
        username,
        fullName: fullName.slice(0, 140),
        phone: null,
        role: 'STAFF',
        departmentId: dept ? String(dept.id) : null,
        departmentName: dept ? String(dept.name) : null,
        employeeCode: employeeCode || `AVG-EMP-${Math.floor(1000 + Math.random() * 9000)}`,
        jobTitle: jobTitle || 'Aviation Operations Staff',
        station,
        specialization: null,
        trainerCode: null,
        shortCodeHash,
        status: 'pending',
        expiresAtMs: Date.now() + 7 * 24 * 60 * 60 * 1000,
        createdByUid: caller.uid,
        acceptedByUid: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      dirItems.unshift({
        id: inviteId,
        uid: null,
        inviteId,
        username,
        email,
        fullName,
        phone: null,
        role: 'STAFF',
        status: 'invited',
        departmentId: dept ? String(dept.id) : null,
        departmentName: dept ? String(dept.name) : null,
        employeeId: null,
        employeeCode: employeeCode || `AVG-EMP-${Math.floor(1000 + Math.random() * 9000)}`,
        jobTitle: jobTitle || 'Aviation Operations Staff',
        station,
        trainerId: null,
        trainerCode: null,
        specialization: null,
        createdAt: new Date().toISOString(),
      });
      createdCount++;
    }

    if (createdCount > 0) {
      batch.set(doc(db, 'portal_indexes', 'directory'), {
        key: 'directory',
        items: dirItems,
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'invites');
      }
    }

    return { createdCount, skippedCount, errors } as T;
  }

  if (pathname === '/api/admin/roles-permissions' && method === 'GET') {
    const idx = await readPortalIndex<{ roles: any[]; permissions: any[] }>('roles_permissions');
    return {
      roles: idx?.roles || DEFAULT_ROLES,
      permissions: idx?.permissions || DEFAULT_PERMISSIONS,
    } as T;
  }

  if (pathname.startsWith('/api/admin/permissions/') && method === 'PATCH') {
    const permId = decodeURIComponent(pathname.replace('/api/admin/permissions/', ''));
    const idx = await readPortalIndex<{ roles: any[]; permissions: any[] }>('roles_permissions');
    const roles = idx?.roles || DEFAULT_ROLES;
    const perms = [...(idx?.permissions || DEFAULT_PERMISSIONS)];
    const i = perms.findIndex((p) => String(p.id) === permId);
    if (i === -1) throw new FirestoreApiError('Permission entry not found.', 404);
    perms[i] = { ...perms[i], allowed: Boolean(body.allowed) };

    try {
      await setDoc(doc(db, 'portal_indexes', 'roles_permissions'), {
        key: 'roles_permissions',
        roles,
        permissions: perms,
        updatedAt: serverTimestamp(),
      });
      return perms[i] as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'portal_indexes/roles_permissions');
    }
  }

  if (pathname === '/api/admin/meta/catalog-options' && method === 'GET') {
    const idx = await readPortalIndex<any>('catalog_options');
    return {
      categories: idx?.categories || DEFAULT_CATEGORIES,
      venues: idx?.venues || DEFAULT_VENUES,
      departments: idx?.departments || DEFAULT_DEPARTMENTS,
      trainers: idx?.trainers || [],
    } as T;
  }

  if (pathname === '/api/admin/categories' && method === 'POST') {
    const idx = await readPortalIndex<any>('catalog_options');
    const categories = [...(idx?.categories || DEFAULT_CATEGORIES)];
    const name = String(body.name || '').trim();
    if (name.length < 2) throw new FirestoreApiError('Category name is required.', 400);
    const newCat = {
      id: makeId('cat'),
      name,
      slug: slugify(name),
      description: String(body.description || '').trim(),
      sortOrder: categories.length + 1,
    };
    categories.push(newCat);
    try {
      await setDoc(doc(db, 'portal_indexes', 'catalog_options'), {
        key: 'catalog_options',
        categories,
        venues: idx?.venues || DEFAULT_VENUES,
        departments: idx?.departments || DEFAULT_DEPARTMENTS,
        trainers: idx?.trainers || [],
        updatedAt: serverTimestamp(),
      });
      return newCat as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'portal_indexes/catalog_options');
    }
  }

  if (pathname === '/api/admin/venues' && method === 'POST') {
    const idx = await readPortalIndex<any>('catalog_options');
    const venues = [...(idx?.venues || DEFAULT_VENUES)];
    const newVenue = {
      id: makeId('venue'),
      name: String(body.name || '').trim(),
      location: String(body.location || '').trim(),
      capacity: Number(body.capacity || 12),
      roomType: String(body.roomType || 'Standard Classroom'),
      equipment: String(body.equipment || ''),
      isActive: true,
    };
    venues.push(newVenue);
    try {
      await setDoc(doc(db, 'portal_indexes', 'catalog_options'), {
        key: 'catalog_options',
        categories: idx?.categories || DEFAULT_CATEGORIES,
        venues,
        departments: idx?.departments || DEFAULT_DEPARTMENTS,
        trainers: idx?.trainers || [],
        updatedAt: serverTimestamp(),
      });
      return newVenue as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'portal_indexes/catalog_options');
    }
  }

  if (pathname === '/api/admin/courses' && method === 'GET') {
    const idx = await readPortalIndex<{ items: any[] }>('courses');
    return (idx?.items || []) as T;
  }

  if (pathname === '/api/admin/courses' && method === 'POST') {
    const [crsIdx, catIdx] = await Promise.all([
      readPortalIndex<{ items: any[] }>('courses'),
      readPortalIndex<any>('catalog_options'),
    ]);
    const items = [...(crsIdx?.items || [])];
    const code = String(body.code || '').trim().toUpperCase();
    const title = String(body.title || '').trim();
    if (!code || !title) throw new FirestoreApiError('Course code and title are required.', 400);
    if (items.some((c) => c.code === code)) throw new FirestoreApiError('Course code already exists.', 409);

    const cat = (catIdx?.categories || DEFAULT_CATEGORIES).find((c: any) => String(c.id) === String(body.categoryId || ''));
    const venue = (catIdx?.venues || DEFAULT_VENUES).find((v: any) => String(v.id) === String(body.defaultVenueId || ''));
    const trainer = (catIdx?.trainers || []).find((t: any) => String(t.id) === String(body.primaryTrainerId || ''));

    const courseId = makeId('crs');
    const courseRecord = {
      id: courseId,
      code,
      title,
      slug: slugify(`${title}-${code}`),
      categoryId: cat ? String(cat.id) : null,
      categoryName: cat ? cat.name : null,
      description: String(body.description || title),
      objectives: String(body.objectives || 'Aviation training objectives'),
      syllabus: body.syllabus ? String(body.syllabus) : null,
      intendedAudience: body.intendedAudience ? String(body.intendedAudience) : null,
      durationHours: Number(body.durationHours || 8),
      durationLabel: body.durationLabel ? String(body.durationLabel) : 'Duration configured by administrator',
      deliveryMode: String(body.deliveryMode || 'In-Person'),
      defaultVenueId: venue ? String(venue.id) : null,
      venueName: venue ? venue.name : null,
      primaryTrainerId: trainer ? String(trainer.uid) : null,
      trainerUid: trainer ? String(trainer.uid) : null,
      trainerName: trainer ? trainer.fullName : null,
      capacity: Number(body.capacity || 25),
      prerequisites: body.prerequisites ? String(body.prerequisites) : null,
      priceGhs: Number(body.priceGhs || 0),
      status: String(body.status || 'published'),
      imageUrl: body.imageUrl ? String(body.imageUrl) : null,
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'courses', courseId), {
      ...courseRecord,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'portal_indexes', 'courses'), {
      key: 'courses',
      items: [courseRecord, ...items],
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      await appendAuditLog({
        actorUid: caller.uid,
        actorEmail: caller.email,
        actorRole: caller.role,
        action: 'COURSE_CREATED',
        entityType: 'courses',
        entityId: courseId,
        summary: `Created course ${code} — ${title}.`,
      });
      return courseRecord as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `courses/${courseId}`);
    }
  }

  if (pathname.startsWith('/api/admin/courses/') && method === 'PATCH') {
    const courseId = decodeURIComponent(pathname.replace('/api/admin/courses/', ''));
    const [crsIdx, catIdx, existingSnap] = await Promise.all([
      readPortalIndex<{ items: any[] }>('courses'),
      readPortalIndex<any>('catalog_options'),
      getDoc(doc(db, 'courses', courseId)),
    ]);
    if (!existingSnap.exists()) throw new FirestoreApiError('Course not found.', 404);
    const existing = existingSnap.data() as any;

    const cat = (catIdx?.categories || DEFAULT_CATEGORIES).find((c: any) => String(c.id) === String(body.categoryId || ''));
    const venue = (catIdx?.venues || DEFAULT_VENUES).find((v: any) => String(v.id) === String(body.defaultVenueId || ''));
    const trainer = (catIdx?.trainers || []).find((t: any) => String(t.id) === String(body.primaryTrainerId || ''));

    const updatedCourse = {
      id: courseId,
      code: existing.code,
      title: String(body.title || existing.title),
      slug: existing.slug,
      categoryId: cat ? String(cat.id) : null,
      categoryName: cat ? cat.name : null,
      description: String(body.description || existing.description),
      objectives: String(body.objectives || existing.objectives),
      syllabus: body.syllabus !== undefined ? body.syllabus || null : existing.syllabus || null,
      intendedAudience: body.intendedAudience !== undefined ? body.intendedAudience || null : existing.intendedAudience || null,
      durationHours: Number(body.durationHours || existing.durationHours),
      durationLabel: existing.durationLabel || 'Duration configured by administrator',
      deliveryMode: String(body.deliveryMode || existing.deliveryMode || 'In-Person'),
      defaultVenueId: venue ? String(venue.id) : null,
      venueName: venue ? venue.name : null,
      primaryTrainerId: trainer ? String(trainer.uid) : null,
      trainerUid: trainer ? String(trainer.uid) : null,
      trainerName: trainer ? trainer.fullName : null,
      capacity: Number(body.capacity || existing.capacity),
      prerequisites: body.prerequisites !== undefined ? body.prerequisites || null : existing.prerequisites || null,
      priceGhs: body.priceGhs !== undefined ? Number(body.priceGhs) : Number(existing.priceGhs || 0),
      status: String(body.status || existing.status),
      imageUrl: existing.imageUrl || null,
    };

    const items = [...(crsIdx?.items || [])].map((c) => (String(c.id) === courseId ? updatedCourse : c));
    const batch = writeBatch(db);
    batch.update(doc(db, 'courses', courseId), {
      ...updatedCourse,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'portal_indexes', 'courses'), {
      key: 'courses',
      items,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      await appendAuditLog({
        actorUid: caller.uid,
        actorEmail: caller.email,
        actorRole: caller.role,
        action: 'COURSE_UPDATED',
        entityType: 'courses',
        entityId: courseId,
        summary: `Updated course ${updatedCourse.code} — ${updatedCourse.title}.`,
      });
      return updatedCourse as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `courses/${courseId}`);
    }
  }

  if (pathname === '/api/admin/enrolments' && method === 'GET') {
    const enrIdx = await readPortalIndex<{ items: any[] }>('enrolments');
    const { items, changed } = await syncLiveAssignments(enrIdx?.items || []);
    if (changed) {
      setDoc(doc(db, 'portal_indexes', 'enrolments'), {
        key: 'enrolments',
        items,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    return items as T;
  }

  if (pathname === '/api/admin/enrolments' && method === 'POST') {
    const courseId = String(body.courseId || '');
    const employeeIds: string[] = Array.isArray(body.employeeIds) ? body.employeeIds.map(String) : [];
    const notes = body.notes ? String(body.notes).trim().slice(0, 500) : null;

    if (!courseId || employeeIds.length === 0) {
      throw new FirestoreApiError('Course and at least one staff member are required.', 400);
    }

    const [courseSnap, enrIdx, costIdx, dirIdx] = await Promise.all([
      getDoc(doc(db, 'courses', courseId)),
      readPortalIndex<{ items: any[] }>('enrolments'),
      readPortalIndex<{ items: any[] }>('costs'),
      readPortalIndex<{ items: any[] }>('directory'),
    ]);
    if (!courseSnap.exists()) throw new FirestoreApiError('Course not found.', 404);
    const course = courseSnap.data() as any;

    const existingEnrolments = [...(enrIdx?.items || [])];
    const existingCosts = [...(costIdx?.items || [])];
    const directory = dirIdx?.items || [];

    const newlyEnrolledRecipients: Array<{ uid: string; email?: string | null; fullName?: string | null }> = [];
    let activeCount = existingEnrolments.filter(
      (e) => String(e.courseId) === courseId && e.status !== 'cancelled'
    ).length;

    const batch = writeBatch(db);
    let enrolledCount = 0;
    const skipped: Array<{ employeeId: string; reason: string }> = [];
    const nowIso = new Date().toISOString();

    for (const empUid of employeeIds) {
      const userEntry = directory.find((u) => String(u.uid) === empUid || String(u.employeeId) === empUid);
      if (!userEntry || !userEntry.uid) {
        skipped.push({ employeeId: empUid, reason: 'User has not completed account activation yet.' });
        continue;
      }
      if (
        existingEnrolments.some(
          (e) => String(e.courseId) === courseId && String(e.employeeUid) === userEntry.uid && e.status !== 'cancelled'
        )
      ) {
        skipped.push({ employeeId: empUid, reason: `${userEntry.fullName}: Already enrolled in this course.` });
        continue;
      }
      if (activeCount >= Number(course.capacity || 25)) {
        skipped.push({ employeeId: empUid, reason: `${userEntry.fullName}: Course capacity (${course.capacity}) reached.` });
        continue;
      }

      const assignmentId = makeId('asg');
      const priceSnapshotGhs = Number(course.priceGhs || 0);
      const asgDoc = {
        id: assignmentId,
        courseId,
        courseCode: course.code,
        courseTitle: course.title,
        categoryName: course.categoryName || null,
        deliveryMode: course.deliveryMode || 'In-Person',
        durationHours: Number(course.durationHours || 8),
        durationLabel: course.durationLabel || null,
        venueName: course.venueName || null,
        trainerUid: course.trainerUid || null,
        employeeUid: userEntry.uid,
        employeeCode: userEntry.employeeCode || null,
        employeeName: userEntry.fullName,
        departmentName: userEntry.departmentName || null,
        station: userEntry.station || 'Accra',
        priceSnapshotGhs,
        status: 'assigned',
        progressPercent: 0,
        assignedDate: nowIso,
        completionDate: null,
        assignedByUid: caller.uid,
        notes,
      };

      batch.set(doc(db, 'course_assignments', assignmentId), {
        ...asgDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      existingEnrolments.unshift(asgDoc);

      const costId = makeId('cst');
      const costDoc = {
        id: costId,
        assignmentId,
        employeeUid: userEntry.uid,
        employeeCode: userEntry.employeeCode || null,
        employeeName: userEntry.fullName,
        departmentName: userEntry.departmentName || null,
        courseCode: course.code,
        courseTitle: course.title,
        costCategory: 'Training Allocation',
        recordedValueGhs: priceSnapshotGhs,
        recordedAt: nowIso,
      };
      batch.set(doc(db, 'training_cost_records', costId), {
        ...costDoc,
        createdAt: serverTimestamp(),
      });
      existingCosts.unshift(costDoc);

      const notifId = makeId('ntf');
      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientUid: userEntry.uid,
        eventType: 'course_assigned',
        category: 'courseAssignments',
        priority: 'high',
        referenceType: 'course_assignment',
        referenceId: assignmentId,
        idempotencyKey: `enrol-${courseId}-${userEntry.uid}`,
        title: `Enrolled in ${course.title}`,
        message: `You have been assigned to ${course.code} — ${course.title}.`,
        linkUrl: `/portal/courses/${assignmentId}`,
        isRead: false,
        isArchived: false,
        emailQueued: true,
        createdByUid: caller.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      newlyEnrolledRecipients.push({
        uid: userEntry.uid,
        email: userEntry.email || null,
        fullName: userEntry.fullName,
      });

      activeCount++;
      enrolledCount++;
    }

    if (enrolledCount > 0) {
      batch.set(doc(db, 'portal_indexes', 'enrolments'), {
        key: 'enrolments',
        items: existingEnrolments,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'portal_indexes', 'costs'), {
        key: 'costs',
        items: existingCosts,
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
        await appendAuditLog({
          actorUid: caller.uid,
          actorEmail: caller.email,
          actorRole: caller.role,
          action: 'STAFF_ENROLLED',
          entityType: 'course_assignments',
          entityId: courseId,
          summary: `Enrolled ${enrolledCount} staff members into ${course.code} — ${course.title}.`,
        });

        void sendToExpressNotificationEngine('/api/notify/dispatch', 'POST', {
          eventType: 'course_assigned',
          category: 'courseAssignments',
          priority: 'high',
          recipients: newlyEnrolledRecipients,
          title: `Course Enrolment: ${course.code} — ${course.title}`,
          message: `You have been enrolled in ${course.code} — ${course.title}.`,
          linkUrl: '/portal/my-courses',
          idempotencyScope: `enrol-${courseId}-${nowIso.slice(0, 13)}`,
          variables: {
            courseCode: course.code,
            courseTitle: course.title,
          },
        });

        // Also re-sync active future sessions for this course so newly enrolled staff get reminders
        const sesIdx = await readPortalIndex<{ items: any[] }>('sessions').catch(() => null);
        const courseSessions = (sesIdx?.items || []).filter(
          (s) => String(s.courseId) === courseId && s.status === 'scheduled'
        );
        if (courseSessions.length > 0) {
          const allRecipients = await buildEnrolledRecipientsForCourse(courseId);
          for (const s of courseSessions) {
            void sendToExpressNotificationEngine('/api/notify/sessions/sync', 'POST', {
              sessionId: s.id,
              courseId: s.courseId,
              courseCode: s.courseCode,
              courseTitle: s.courseTitle,
              sessionTitle: s.sessionTitle,
              startTime: s.startTime,
              endTime: s.endTime,
              venueName: s.venueName,
              trainerName: s.trainerName,
              status: s.status,
              recipients: allRecipients,
            });
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'course_assignments');
      }
    }

    return { enrolledCount, skipped } as T;
  }

  if (pathname === '/api/admin/sessions' && method === 'GET') {
    const idx = await readPortalIndex<{ items: any[] }>('sessions');
    return (idx?.items || []) as T;
  }

  if (pathname === '/api/admin/sessions' && method === 'POST') {
    const courseId = String(body.courseId || '');
    const sessionTitle = String(body.sessionTitle || '').trim();
    const startTime = String(body.startTime || '');
    const endTime = String(body.endTime || '');
    const trainerId = body.trainerId ? String(body.trainerId) : null;
    const venueId = body.venueId ? String(body.venueId) : null;

    if (!courseId || !sessionTitle || !startTime || !endTime) {
      throw new FirestoreApiError('Course, title, start time, and end time are required.', 400);
    }
    const newStart = new Date(startTime).getTime();
    const newEnd = new Date(endTime).getTime();
    if (isNaN(newStart) || isNaN(newEnd) || newEnd <= newStart) {
      throw new FirestoreApiError('End time must be after start time.', 400);
    }

    const [courseSnap, sesIdx, catIdx, enrIdx, dirIdx] = await Promise.all([
      getDoc(doc(db, 'courses', courseId)),
      readPortalIndex<{ items: any[] }>('sessions'),
      readPortalIndex<any>('catalog_options'),
      caller.role === 'SUPER_ADMIN' || caller.role === 'TRAINING_ADMIN'
        ? readPortalIndex<{ items: any[] }>('enrolments')
        : Promise.resolve(null),
      readPortalIndex<{ items: any[] }>('directory').catch(() => null),
    ]);
    if (!courseSnap.exists()) throw new FirestoreApiError('Course not found.', 404);
    const course = courseSnap.data() as any;

    const existingSessions = [...(sesIdx?.items || [])];
    for (const s of existingSessions) {
      if (s.status === 'cancelled') continue;
      const exStart = new Date(s.startTime).getTime();
      const exEnd = new Date(s.endTime).getTime();
      const overlaps = newStart < exEnd && newEnd > exStart;
      if (!overlaps) continue;
      if (venueId && String(s.venueId) === venueId) {
        throw new FirestoreApiError(`Venue conflict with existing session "${s.sessionTitle}".`, 409);
      }
      if (trainerId && String(s.trainerUid) === trainerId) {
        throw new FirestoreApiError(`Trainer double-booking conflict with "${s.sessionTitle}".`, 409);
      }
    }

    const venue = (catIdx?.venues || DEFAULT_VENUES).find((v: any) => String(v.id) === venueId);
    const trainer = (catIdx?.trainers || []).find((t: any) => String(t.uid) === trainerId || String(t.id) === trainerId);
    const sessionId = makeId('ses');

    const sessionRecord = {
      id: sessionId,
      courseId,
      courseCode: course.code,
      courseTitle: course.title,
      trainerUid: trainer?.uid || course.trainerUid || null,
      trainerName: trainer?.fullName || course.trainerName || null,
      venueId: venue ? String(venue.id) : null,
      venueName: venue ? venue.name : course.venueName || null,
      sessionTitle,
      startTime: new Date(startTime).toISOString(),
      endTime: new Date(endTime).toISOString(),
      timezone: 'Africa/Accra',
      status: 'scheduled',
      notes: body.notes ? String(body.notes).trim().slice(0, 1000) : null,
      createdByUid: caller.uid,
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'course_sessions', sessionId), {
      ...sessionRecord,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'portal_indexes', 'sessions'), {
      key: 'sessions',
      items: [...existingSessions, sessionRecord],
      updatedAt: serverTimestamp(),
    });

    const dirMap = new Map<string, any>();
    for (const u of dirIdx?.items || []) {
      if (u.uid) dirMap.set(String(u.uid), u);
    }

    // Notify enrolled staff + assigned trainer
    const recipients: Array<{ uid: string; email?: string | null; fullName?: string | null }> = [];
    const seenRec = new Set<string>();
    const enrolledForCourse = (enrIdx?.items || []).filter(
      (e) => String(e.courseId) === courseId && e.status !== 'cancelled' && e.employeeUid
    );
    for (const enr of enrolledForCourse) {
      const uid = String(enr.employeeUid);
      if (seenRec.has(uid)) continue;
      seenRec.add(uid);
      const userRec = dirMap.get(uid);
      recipients.push({ uid, email: userRec?.email || null, fullName: enr.employeeName || userRec?.fullName || null });
    }
    if (sessionRecord.trainerUid && !seenRec.has(String(sessionRecord.trainerUid))) {
      const tUid = String(sessionRecord.trainerUid);
      const tRec = dirMap.get(tUid);
      recipients.push({ uid: tUid, email: tRec?.email || null, fullName: sessionRecord.trainerName || tRec?.fullName || null });
    }

    for (const rec of recipients) {
      const notifId = makeId('ntf');
      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientUid: rec.uid,
        eventType: 'upcoming_training',
        category: 'trainingSchedules',
        priority: 'high',
        referenceType: 'course_session',
        referenceId: sessionId,
        idempotencyKey: `ses-sched-${sessionId}-${rec.uid}`,
        title: `Session Scheduled: ${course.title}`,
        message: `"${sessionTitle}" scheduled for ${sessionRecord.startTime} (Africa/Accra) at ${sessionRecord.venueName || 'Venue TBD'}.`,
        linkUrl: '/portal/calendar',
        isRead: false,
        isArchived: false,
        emailQueued: true,
        createdByUid: caller.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      await appendAuditLog({
        actorUid: caller.uid,
        actorEmail: caller.email,
        actorRole: caller.role,
        action: 'SESSION_SCHEDULED',
        entityType: 'course_sessions',
        entityId: sessionId,
        summary: `Scheduled "${sessionTitle}" for ${course.title}.`,
      });
      if (recipients.length > 0) {
        void sendToExpressNotificationEngine('/api/notify/dispatch', 'POST', {
          eventType: 'upcoming_training',
          category: 'trainingSchedules',
          priority: 'high',
          recipients,
          title: `Session Scheduled: ${sessionTitle}`,
          message: `"${sessionTitle}" (${course.title}) is scheduled at ${sessionRecord.venueName || 'Venue TBD'}.`,
          linkUrl: '/portal/calendar',
          idempotencyScope: `ses-sched-${sessionId}`,
          variables: {
            courseTitle: course.title,
            sessionTitle,
            startTime: sessionRecord.startTime,
            venueName: sessionRecord.venueName || 'Venue TBD',
            trainerName: sessionRecord.trainerName || 'Assigned Instructor',
          },
        });
        void sendToExpressNotificationEngine('/api/notify/sessions/sync', 'POST', {
          sessionId,
          courseId,
          courseCode: course.code,
          courseTitle: course.title,
          sessionTitle,
          startTime: sessionRecord.startTime,
          endTime: sessionRecord.endTime,
          venueName: sessionRecord.venueName,
          trainerName: sessionRecord.trainerName,
          status: sessionRecord.status,
          recipients,
        });
      }
      return sessionRecord as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `course_sessions/${sessionId}`);
    }
  }

  if (pathname.startsWith('/api/admin/sessions/') && method === 'PATCH') {
    const sessionId = decodeURIComponent(pathname.replace('/api/admin/sessions/', ''));
    const [sesIdx, catIdx, enrIdx, dirIdx] = await Promise.all([
      readPortalIndex<{ items: any[] }>('sessions'),
      readPortalIndex<any>('catalog_options'),
      readPortalIndex<{ items: any[] }>('enrolments'),
      readPortalIndex<{ items: any[] }>('directory').catch(() => null),
    ]);

    const existingSessions = [...(sesIdx?.items || [])];
    const idx = existingSessions.findIndex((s) => String(s.id) === sessionId);
    if (idx === -1) throw new FirestoreApiError('Training session not found.', 404);
    const current = existingSessions[idx];

    const nextStatus = body.status ? String(body.status) : current.status;
    const nextStartIso = body.startTime ? new Date(String(body.startTime)).toISOString() : current.startTime;
    const nextEndIso = body.endTime ? new Date(String(body.endTime)).toISOString() : current.endTime;
    const nextStartMs = new Date(nextStartIso).getTime();
    const nextEndMs = new Date(nextEndIso).getTime();
    if (nextStatus !== 'cancelled' && (isNaN(nextStartMs) || isNaN(nextEndMs) || nextEndMs <= nextStartMs)) {
      throw new FirestoreApiError('End time must be after start time.', 400);
    }

    const venueId = body.venueId !== undefined ? (body.venueId ? String(body.venueId) : null) : current.venueId;
    const trainerId = body.trainerId !== undefined ? (body.trainerId ? String(body.trainerId) : null) : current.trainerUid;

    if (nextStatus === 'scheduled') {
      for (const s of existingSessions) {
        if (String(s.id) === sessionId || s.status === 'cancelled') continue;
        const exStart = new Date(s.startTime).getTime();
        const exEnd = new Date(s.endTime).getTime();
        const overlaps = nextStartMs < exEnd && nextEndMs > exStart;
        if (!overlaps) continue;
        if (venueId && String(s.venueId) === venueId) {
          throw new FirestoreApiError(`Venue conflict with existing session "${s.sessionTitle}".`, 409);
        }
        if (trainerId && String(s.trainerUid) === trainerId) {
          throw new FirestoreApiError(`Trainer double-booking conflict with "${s.sessionTitle}".`, 409);
        }
      }
    }

    const venue = (catIdx?.venues || DEFAULT_VENUES).find((v: any) => String(v.id) === String(venueId || ''));
    const trainer = (catIdx?.trainers || []).find(
      (t: any) => String(t.uid) === String(trainerId || '') || String(t.id) === String(trainerId || '')
    );

    const updatedSession = {
      ...current,
      sessionTitle: body.sessionTitle ? String(body.sessionTitle).trim() : current.sessionTitle,
      trainerUid: trainer ? String(trainer.uid) : trainerId,
      trainerName: trainer ? trainer.fullName : body.trainerId === '' ? null : current.trainerName,
      venueId,
      venueName: venue ? venue.name : body.venueId === '' ? 'Venue TBD' : current.venueName,
      startTime: nextStartIso,
      endTime: nextEndIso,
      status: nextStatus,
      notes: body.notes !== undefined ? (body.notes ? String(body.notes).trim().slice(0, 1000) : null) : current.notes,
    };
    existingSessions[idx] = updatedSession;

    const dirMap = new Map<string, any>();
    for (const u of dirIdx?.items || []) {
      if (u.uid) dirMap.set(String(u.uid), u);
    }
    const recipients: Array<{ uid: string; email?: string | null; fullName?: string | null }> = [];
    const seenRec = new Set<string>();
    for (const enr of (enrIdx?.items || []).filter(
      (e) => String(e.courseId) === String(current.courseId) && e.status !== 'cancelled' && e.employeeUid
    )) {
      const uid = String(enr.employeeUid);
      if (seenRec.has(uid)) continue;
      seenRec.add(uid);
      const uRec = dirMap.get(uid);
      recipients.push({ uid, email: uRec?.email || null, fullName: enr.employeeName || uRec?.fullName || null });
    }
    if (updatedSession.trainerUid && !seenRec.has(String(updatedSession.trainerUid))) {
      const tUid = String(updatedSession.trainerUid);
      const tRec = dirMap.get(tUid);
      recipients.push({ uid: tUid, email: tRec?.email || null, fullName: updatedSession.trainerName || tRec?.fullName || null });
    }

    const isCancelled = updatedSession.status === 'cancelled';
    const eventType = isCancelled ? 'session_cancelled' : 'schedule_changed';
    const notifTitle = isCancelled
      ? `Session Cancelled: ${updatedSession.sessionTitle}`
      : `Schedule Updated: ${updatedSession.sessionTitle}`;
    const notifMsg = isCancelled
      ? `"${updatedSession.sessionTitle}" (${updatedSession.courseTitle}) scheduled for ${updatedSession.startTime} has been cancelled.`
      : `"${updatedSession.sessionTitle}" (${updatedSession.courseTitle}) updated: ${updatedSession.startTime} at ${updatedSession.venueName || 'Venue TBD'}.`;

    const batch = writeBatch(db);
    batch.update(doc(db, 'course_sessions', sessionId), {
      ...updatedSession,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'portal_indexes', 'sessions'), {
      key: 'sessions',
      items: existingSessions,
      updatedAt: serverTimestamp(),
    });
    for (const rec of recipients) {
      const notifId = makeId('ntf');
      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientUid: rec.uid,
        eventType,
        category: 'trainingSchedules',
        priority: 'high',
        referenceType: 'course_session',
        referenceId: sessionId,
        idempotencyKey: `ses-upd-${sessionId}-${Date.now()}-${rec.uid}`,
        title: notifTitle,
        message: notifMsg,
        linkUrl: '/portal/calendar',
        isRead: false,
        isArchived: false,
        emailQueued: true,
        createdByUid: caller.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      await appendAuditLog({
        actorUid: caller.uid,
        actorEmail: caller.email,
        actorRole: caller.role,
        action: isCancelled ? 'SESSION_CANCELLED' : 'SESSION_RESCHEDULED',
        entityType: 'course_sessions',
        entityId: sessionId,
        summary: `${isCancelled ? 'Cancelled' : 'Updated'} session "${updatedSession.sessionTitle}" (${updatedSession.courseTitle}).`,
      });
      if (recipients.length > 0) {
        void sendToExpressNotificationEngine('/api/notify/dispatch', 'POST', {
          eventType,
          category: 'trainingSchedules',
          priority: 'high',
          recipients,
          title: notifTitle,
          message: notifMsg,
          linkUrl: '/portal/calendar',
          variables: {
            courseTitle: updatedSession.courseTitle,
            sessionTitle: updatedSession.sessionTitle,
            startTime: updatedSession.startTime,
            venueName: updatedSession.venueName || 'Venue TBD',
            trainerName: updatedSession.trainerName || 'Assigned Instructor',
          },
        });
      }
      // Cancel stale reminders or re-sync new reminder schedule
      void sendToExpressNotificationEngine('/api/notify/sessions/sync', 'POST', {
        sessionId,
        courseId: updatedSession.courseId,
        courseCode: updatedSession.courseCode,
        courseTitle: updatedSession.courseTitle,
        sessionTitle: updatedSession.sessionTitle,
        startTime: updatedSession.startTime,
        endTime: updatedSession.endTime,
        venueName: updatedSession.venueName,
        trainerName: updatedSession.trainerName,
        status: updatedSession.status,
        recipients,
      });
      return updatedSession as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `course_sessions/${sessionId}`);
    }
  }

  if (pathname === '/api/admin/certificates' && method === 'GET') {
    const idx = await readPortalIndex<{ items: any[] }>('certificates');
    return (idx?.items || []) as T;
  }

  if (pathname === '/api/admin/certificates/issue' && method === 'POST') {
    const assignmentId = String(body.assignmentId || '');
    if (!assignmentId) throw new FirestoreApiError('Course assignment is required.', 400);

    const [asgSnap, certIdx, cmsIdx] = await Promise.all([
      getDoc(doc(db, 'course_assignments', assignmentId)),
      readPortalIndex<{ items: any[] }>('certificates'),
      caller.role === 'SUPER_ADMIN' ? readPortalIndex<any>('cms_bundle') : Promise.resolve(null),
    ]);
    if (!asgSnap.exists()) throw new FirestoreApiError('Enrolment record not found.', 404);
    const asg = asgSnap.data() as any;

    const existingCerts = [...(certIdx?.items || [])];
    if (existingCerts.some((c) => String(c.assignmentId) === assignmentId && c.status === 'valid')) {
      throw new FirestoreApiError('A valid certificate has already been issued for this completion.', 409);
    }

    const certId = makeId('crt');
    const year = new Date().getFullYear();
    const seqNum = String(existingCerts.length + 1).padStart(4, '0');
    const prefix = cmsIdx?.appConfig?.certificatePrefix || DEFAULT_APP_CONFIG.certificatePrefix;
    const certificateNumber = `${prefix}-${year}-${seqNum}`;
    const verificationCode = `AVI-${Math.random().toString(36).substring(2, 10).toUpperCase()}`;
    const issuedDate = new Date().toISOString();
    const signatoryName = cmsIdx?.appConfig?.signatoryName || DEFAULT_APP_CONFIG.signatoryName;
    const signatoryTitle = cmsIdx?.appConfig?.signatoryTitle || DEFAULT_APP_CONFIG.signatoryTitle;

    const certRecord = {
      id: certId,
      assignmentId,
      courseId: asg.courseId,
      courseCode: asg.courseCode,
      courseTitle: asg.courseTitle,
      employeeUid: asg.employeeUid,
      employeeName: asg.employeeName,
      recipientName: asg.employeeName,
      certificateNumber,
      verificationCode,
      issuedDate,
      expiryDate: null,
      status: 'valid',
      signatoryName,
      signatoryTitle,
      issuedByUid: caller.uid,
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'certificate_verifications', verificationCode), {
      verificationCode,
      certificateNumber,
      status: 'valid',
      courseTitle: asg.courseTitle,
      recipientName: asg.employeeName,
      issuedDate,
      expiryDate: null,
      issuedBy: 'Aviance Ghana Training Centre',
    });
    batch.set(doc(db, 'certificates', certId), {
      id: certId,
      assignmentId,
      courseId: asg.courseId,
      courseCode: asg.courseCode,
      courseTitle: asg.courseTitle,
      employeeUid: asg.employeeUid,
      employeeName: asg.employeeName,
      certificateNumber,
      verificationCode,
      issuedDate,
      expiryDate: null,
      status: 'valid',
      signatoryName,
      signatoryTitle,
      issuedByUid: caller.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'portal_indexes', 'certificates'), {
      key: 'certificates',
      items: [certRecord, ...existingCerts],
      updatedAt: serverTimestamp(),
    });

    const notifId = makeId('ntf');
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      recipientUid: asg.employeeUid,
      eventType: 'certificate_issued',
      category: 'certificatesIssued',
      priority: 'high',
      referenceType: 'certificate',
      referenceId: certId,
      idempotencyKey: `cert-${certId}`,
      title: `Certificate Issued: ${asg.courseTitle}`,
      message: `Congratulations! Certificate ${certificateNumber} is ready for download.`,
      linkUrl: '/portal/certificates',
      isRead: false,
      isArchived: false,
      emailQueued: true,
      createdByUid: caller.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      await appendAuditLog({
        actorUid: caller.uid,
        actorEmail: caller.email,
        actorRole: caller.role,
        action: 'CERTIFICATE_ISSUED',
        entityType: 'certificates',
        entityId: certId,
        summary: `Issued certificate ${certificateNumber} to ${asg.employeeName}.`,
      });
      const dirIdx = await readPortalIndex<{ items: any[] }>('directory').catch(() => null);
      const staffRec = (dirIdx?.items || []).find((u) => String(u.uid) === String(asg.employeeUid));
      void sendToExpressNotificationEngine('/api/notify/dispatch', 'POST', {
        eventType: 'certificate_issued',
        category: 'certificatesIssued',
        priority: 'high',
        recipients: [{ uid: asg.employeeUid, email: staffRec?.email || null, fullName: asg.employeeName }],
        title: `Training Certificate Issued: ${asg.courseTitle}`,
        message: `Certificate ${certificateNumber} has been issued to your Training Passport.`,
        linkUrl: '/portal/certificates',
        idempotencyScope: `cert-${certId}`,
        variables: {
          courseTitle: asg.courseTitle,
          certificateNumber,
        },
      });
      return certRecord as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `certificates/${certId}`);
    }
  }

  if (pathname === '/api/admin/training-costs' && method === 'GET') {
    const idx = await readPortalIndex<{ items: any[] }>('costs');
    return (idx?.items || []) as T;
  }

  if (pathname === '/api/admin/announcements' && method === 'GET') {
    const idx = await readPortalIndex<{ items: any[] }>('announcements');
    return (idx?.items || []) as T;
  }

  if (pathname === '/api/admin/announcements' && method === 'POST') {
    const targetRole = String(body.targetRole || 'ALL');
    const targetDepartment = body.targetDepartment ? String(body.targetDepartment).trim() : null;
    const targetUids: string[] = Array.isArray(body.targetUids) ? body.targetUids.map(String) : [];
    const title = String(body.title || '').trim();
    const message = String(body.message || '').trim();
    const priority = (['normal', 'high', 'urgent'].includes(body.priority) ? body.priority : 'normal') as
      | 'normal'
      | 'high'
      | 'urgent';
    const channels = {
      inApp: body.channels?.inApp !== false,
      email: body.channels?.email !== false,
      push: body.channels?.push !== false,
    };
    const scheduledFor = body.scheduledFor ? String(body.scheduledFor) : null;
    const expiresAt = body.expiresAt ? String(body.expiresAt) : null;

    if (!title || !message) throw new FirestoreApiError('Title and message are required.', 400);

    const [dirIdx, annIdx] = await Promise.all([
      readPortalIndex<{ items: any[] }>('directory'),
      readPortalIndex<{ items: any[] }>('announcements').catch(() => null),
    ]);

    const targets = (dirIdx?.items || []).filter((u) => {
      if (!u.uid || u.status !== 'active') return false;
      if (targetUids.length > 0) return targetUids.includes(String(u.uid));
      if (targetRole !== 'ALL' && u.role !== targetRole) return false;
      if (targetDepartment && u.departmentName !== targetDepartment) return false;
      return true;
    });

    const annId = makeId('ann');
    const isDueNow = !scheduledFor || new Date(scheduledFor).getTime() <= Date.now();
    const annRecord = {
      id: annId,
      title: title.slice(0, 180),
      message: message.slice(0, 4000),
      priority,
      targetRole,
      targetDepartment,
      channels,
      scheduledFor: scheduledFor || new Date().toISOString(),
      expiresAt,
      status: isDueNow ? 'published' : 'scheduled',
      recipientCount: targets.length,
      createdByUid: caller.uid,
      createdByName: caller.fullName,
      createdAt: new Date().toISOString(),
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'announcements', annId), {
      ...annRecord,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'portal_indexes', 'announcements'), {
      key: 'announcements',
      items: [annRecord, ...(annIdx?.items || [])].slice(0, 80),
      updatedAt: serverTimestamp(),
    });

    if (channels.inApp && isDueNow) {
      for (const t of targets) {
        const notifId = makeId('ntf');
        batch.set(doc(db, 'notifications', notifId), {
          id: notifId,
          recipientUid: t.uid,
          eventType: 'admin_announcement',
          category: 'announcements',
          priority,
          referenceType: 'announcement',
          referenceId: annId,
          idempotencyKey: `ann-${annId}-${t.uid}`,
          title: title.slice(0, 180),
          message: message.slice(0, 1000),
          linkUrl: '/portal/notifications',
          expiresAt,
          isRead: false,
          isArchived: false,
          emailQueued: channels.email,
          createdByUid: caller.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    try {
      await batch.commit();
      await appendAuditLog({
        actorUid: caller.uid,
        actorEmail: caller.email,
        actorRole: caller.role,
        action: 'ANNOUNCEMENT_PUBLISHED',
        entityType: 'announcements',
        entityId: annId,
        summary: `${isDueNow ? 'Sent' : 'Scheduled'} "${title}" (${priority}) to ${targets.length} recipients.`,
      });
      if ((channels.email || channels.push) && targets.length > 0) {
        void sendToExpressNotificationEngine('/api/notify/admin/announcements', 'POST', {
          id: annId,
          title: annRecord.title,
          message: annRecord.message,
          priority,
          targetRole,
          targetDepartment,
          recipients: targets.map((t) => ({ uid: t.uid, email: t.email, fullName: t.fullName })),
          channels: { email: channels.email, push: channels.push },
          scheduledFor,
          expiresAt,
        });
      }
      return { id: annId, sentCount: targets.length, scheduled: !isDueNow } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'notifications');
    }
  }

  if (pathname === '/api/admin/enquiries' && method === 'GET') {
    const idx = await readPortalIndex<{ items: any[] }>('enquiries');
    let items = idx?.items || [];
    if (caller.email.toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL) {
      try {
        const snap = await getDocs(collection(db, 'contact_enquiries'));
        const live = snap.docs
          .map((d) => ({ ...d.data(), createdAt: toIso(d.data().createdAt) }) as any)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        if (live.length !== items.length) {
          items = live;
          await setDoc(doc(db, 'portal_indexes', 'enquiries'), {
            key: 'enquiries',
            items,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Ignore error
      }
    }
    return items as T;
  }

  if (pathname.startsWith('/api/admin/enquiries/') && method === 'PATCH') {
    const enquiryId = decodeURIComponent(pathname.replace('/api/admin/enquiries/', ''));
    const status = String(body.status || 'in_review');
    const idx = await readPortalIndex<{ items: any[] }>('enquiries');
    const nextItems = (idx?.items || []).map((e) => (String(e.id) === enquiryId ? { ...e, status } : e));

    const batch = writeBatch(db);
    batch.update(doc(db, 'contact_enquiries', enquiryId), {
      status,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'portal_indexes', 'enquiries'), {
      key: 'enquiries',
      items: nextItems,
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
      return { ok: true, status } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `contact_enquiries/${enquiryId}`);
    }
  }

  if (pathname === '/api/admin/audit-logs' && method === 'GET') {
    if (caller.email.toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL) {
      try {
        const snap = await getDocs(collection(db, 'audit_logs'));
        return snap.docs
          .map((d) => ({ ...d.data(), createdAt: toIso(d.data().createdAt) }) as any)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 150) as T;
      } catch {
        // Fallback to index
      }
    }
    const idx = await readPortalIndex<{ logs: any[] }>('audit_recent');
    return (idx?.logs || []) as T;
  }

  if ((pathname === '/api/reports/executive' || pathname === '/api/reports/export') && method === 'GET') {
    const [crsIdx, enrIdx, costIdx, catIdx, certIdx] = await Promise.all([
      readPortalIndex<{ items: any[] }>('courses'),
      readPortalIndex<{ items: any[] }>('enrolments'),
      readPortalIndex<{ items: any[] }>('costs'),
      readPortalIndex<any>('catalog_options'),
      readPortalIndex<{ items: any[] }>('certificates'),
    ]);

    const courses = crsIdx?.items || [];
    const enrolments = (await syncLiveAssignments(enrIdx?.items || [])).items;
    const costs = costIdx?.items || [];
    const certificates = certIdx?.items || [];
    const departments = catIdx?.departments || DEFAULT_DEPARTMENTS;
    const trainers = catIdx?.trainers || [];

    let dirItems: any[] = [];
    if (caller.role === 'SUPER_ADMIN' || caller.role === 'TRAINING_ADMIN') {
      dirItems = (await readPortalIndex<{ items: any[] }>('directory'))?.items || [];
    }

    const activeEnrolments = enrolments.filter((e) => e.status !== 'cancelled');
    const uniqueTrainedEmployees = new Set(activeEnrolments.map((e) => e.employeeUid)).size;
    const totalStaff = dirItems.length || uniqueTrainedEmployees;
    const activeStaff = dirItems.length
      ? dirItems.filter((u) => u.status === 'active').length
      : totalStaff;
    const totalEnrolments = activeEnrolments.length;
    const completed = activeEnrolments.filter((e) => e.status === 'completed');
    const completionRate = totalEnrolments > 0 ? Math.round((completed.length / totalEnrolments) * 100) : 0;
    const totalTrainingHours = completed.reduce((acc, e) => acc + Number(e.durationHours || 0), 0);
    const totalRecordedTrainingCostGhs = costs.reduce((acc, c) => acc + Number(c.recordedValueGhs || 0), 0);

    const departmentBreakdown = departments.map((d: any) => {
      const deptEnr = activeEnrolments.filter((e) => e.departmentName === d.name);
      const deptCompleted = deptEnr.filter((e) => e.status === 'completed');
      const deptCost = costs
        .filter((c) => c.departmentName === d.name)
        .reduce((acc, c) => acc + Number(c.recordedValueGhs || 0), 0);
      return {
        departmentName: d.name,
        enrolled: deptEnr.length,
        completed: deptCompleted.length,
        costGhs: deptCost,
      };
    });

    const departmentalParticipation = departmentBreakdown.map((d: any) => ({
      department: d.departmentName,
      enrolments: d.enrolled,
      completed: d.completed,
      inProgress: Math.max(0, d.enrolled - d.completed),
    }));

    const monthMap = new Map<string, { month: string; enrolments: number; completed: number }>();
    for (const e of activeEnrolments) {
      const dt = new Date(e.assignedDate || Date.now());
      const monthKey = Number.isNaN(dt.getTime())
        ? 'Current'
        : dt.toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'Africa/Accra' });
      const prev = monthMap.get(monthKey) || { month: monthKey, enrolments: 0, completed: 0 };
      prev.enrolments += 1;
      if (e.status === 'completed') prev.completed += 1;
      monthMap.set(monthKey, prev);
    }
    const monthlyTrends = Array.from(monthMap.values());

    const coursePerformance = courses.map((c) => {
      const cEnr = activeEnrolments.filter((e) => String(e.courseId) === String(c.id));
      const cCompleted = cEnr.filter((e) => e.status === 'completed');
      const cCost = costs
        .filter((r) => r.courseCode === c.code)
        .reduce((acc, r) => acc + Number(r.recordedValueGhs || 0), 0);
      return {
        code: c.code,
        title: c.title,
        enrolled: cEnr.length,
        completed: cCompleted.length,
        costGhs: cCost,
      };
    });

    const trainerPerformance = trainers.map((t: any) => {
      const tCourses = courses.filter((c: any) => String(c.trainerUid || c.primaryTrainerId) === String(t.uid || t.id));
      const tEnr = activeEnrolments.filter((e: any) => String(e.trainerUid) === String(t.uid || t.id));
      const tComp = tEnr.filter((e: any) => e.status === 'completed');
      return {
        id: t.id || t.uid,
        fullName: t.fullName,
        specialization: t.specialization || 'Aviation Training Instructor',
        coursesCount: tCourses.length,
        enrolmentsCount: tEnr.length,
        completedCount: tComp.length,
      };
    });

    if (pathname === '/api/reports/export') {
      const lines = [
        'Course Code,Course Title,Enrolled,Completed,Recorded Cost (GHS)',
        ...coursePerformance.map(
          (c) => `"${c.code}","${c.title.replace(/"/g, '""')}",${c.enrolled},${c.completed},${c.costGhs.toFixed(2)}`
        ),
      ];
      return lines.join('\n') as T;
    }

    return {
      kpis: {
        totalStaff,
        activeStaff,
        totalStaffCount: totalStaff,
        totalEmployeesTrained: uniqueTrainedEmployees,
        totalCourses: courses.length,
        activeCoursesCount: courses.filter((c: any) => c.status === 'published').length,
        totalEnrolments,
        completionRate,
        totalTrainingHours,
        totalRecordedTrainingCostGhs,
        certificatesIssued: certificates.length,
      },
      departments: departments.map((d: any) => d.name),
      departmentBreakdown,
      departmentalParticipation,
      monthlyTrends,
      coursePerformance,
      trainerPerformance,
      departmentCourseProgress: buildDepartmentCourseProgressEntries(
        activeEnrolments,
        caller.departmentName || 'Operations'
      ),
    } as T;
  }

  // =====================================
  // 7. CMS & BRANDING CONSOLE (SUPER_ADMIN)
  // =====================================
  if (pathname === '/api/admin/cms/bundle' && method === 'GET') {
    const [cmsIdx, catIdx] = await Promise.all([
      readPortalIndex<any>('cms_bundle'),
      readPortalIndex<any>('catalog_options'),
    ]);
    return {
      branding: withDefaultBranding(cmsIdx?.branding),
      appConfig: cmsIdx?.appConfig || DEFAULT_APP_CONFIG,
      pages: cmsIdx?.pages || DEFAULT_PAGES,
      publicCourses: cmsIdx?.publicCourses || DEFAULT_PUBLIC_COURSES,
      navigation: cmsIdx?.navigation || DEFAULT_NAVIGATION,
      news: cmsIdx?.news || DEFAULT_NEWS,
      gallery: cmsIdx?.gallery || DEFAULT_GALLERY,
      faqs: cmsIdx?.faqs || DEFAULT_FAQS,
      templates: cmsIdx?.templates || DEFAULT_NOTIFICATION_TEMPLATES.map((t) => ({ ...t, inAppEnabled: true, emailEnabled: true })),
      categories: catIdx?.categories || DEFAULT_CATEGORIES,
    } as T;
  }

  if (pathname.startsWith('/api/admin/cms/') || pathname.startsWith('/api/admin/notification-templates/')) {
    const [cmsIdx, catIdx] = await Promise.all([
      readPortalIndex<any>('cms_bundle'),
      readPortalIndex<any>('catalog_options'),
    ]);
    const cms = cmsIdx || {
      key: 'cms_bundle',
      branding: DEFAULT_BRANDING,
      appConfig: DEFAULT_APP_CONFIG,
      pages: DEFAULT_PAGES,
      publicCourses: DEFAULT_PUBLIC_COURSES,
      navigation: DEFAULT_NAVIGATION,
      news: DEFAULT_NEWS,
      gallery: DEFAULT_GALLERY,
      faqs: DEFAULT_FAQS,
      templates: DEFAULT_NOTIFICATION_TEMPLATES.map((t) => ({ ...t, inAppEnabled: true, emailEnabled: true })),
    };
    const categories = catIdx?.categories || DEFAULT_CATEGORIES;
    const venues = catIdx?.venues || DEFAULT_VENUES;

    if (pathname.startsWith('/api/admin/cms/pages/') && method === 'PATCH') {
      const id = decodeURIComponent(pathname.replace('/api/admin/cms/pages/', ''));
      cms.pages = (cms.pages || DEFAULT_PAGES).map((p: any) => (String(p.id) === id ? { ...p, ...body } : p));
    } else if (pathname.startsWith('/api/admin/cms/public-courses/') && method === 'PATCH') {
      const id = decodeURIComponent(pathname.replace('/api/admin/cms/public-courses/', ''));
      cms.publicCourses = (cms.publicCourses || DEFAULT_PUBLIC_COURSES).map((c: any) =>
        String(c.id) === id ? { ...c, ...body } : c
      );
    } else if (pathname === '/api/admin/cms/news' && method === 'POST') {
      const newArticle = {
        id: makeId('news'),
        slug: slugify(body.title || `news-${Date.now()}`),
        title: String(body.title || '').trim(),
        excerpt: String(body.excerpt || '').trim(),
        content: String(body.content || '').trim(),
        category: String(body.category || 'Training News'),
        coverImageUrl: body.coverImageUrl || null,
        authorName: caller.fullName,
        status: String(body.status || 'published'),
        publishedAt: new Date().toISOString(),
      };
      cms.news = [newArticle, ...(cms.news || DEFAULT_NEWS)];
    } else if (pathname.startsWith('/api/admin/cms/news/') && method === 'DELETE') {
      const id = decodeURIComponent(pathname.replace('/api/admin/cms/news/', ''));
      cms.news = (cms.news || DEFAULT_NEWS).filter((n: any) => String(n.id) !== id);
    } else if (pathname === '/api/admin/cms/gallery' && method === 'POST') {
      const list = [...(cms.gallery || DEFAULT_GALLERY)];
      list.push({
        id: makeId('gal'),
        title: String(body.title || ''),
        caption: String(body.caption || ''),
        category: String(body.category || 'Facilities'),
        imageUrl: String(body.imageUrl || ''),
        sortOrder: list.length + 1,
        status: 'published',
      });
      cms.gallery = list;
    } else if (pathname.startsWith('/api/admin/cms/gallery/') && method === 'DELETE') {
      const id = decodeURIComponent(pathname.replace('/api/admin/cms/gallery/', ''));
      cms.gallery = (cms.gallery || DEFAULT_GALLERY).filter((g: any) => String(g.id) !== id);
    } else if (pathname === '/api/admin/cms/faqs' && method === 'POST') {
      const list = [...(cms.faqs || DEFAULT_FAQS)];
      list.push({
        id: makeId('faq'),
        question: String(body.question || ''),
        answer: String(body.answer || ''),
        category: String(body.category || 'General'),
        sortOrder: list.length + 1,
        status: 'published',
      });
      cms.faqs = list;
    } else if (pathname.startsWith('/api/admin/cms/faqs/') && method === 'DELETE') {
      const id = decodeURIComponent(pathname.replace('/api/admin/cms/faqs/', ''));
      cms.faqs = (cms.faqs || DEFAULT_FAQS).filter((f: any) => String(f.id) !== id);
    } else if (pathname === '/api/admin/cms/navigation' && method === 'PUT') {
      cms.navigation = Array.isArray(body.items) ? body.items : cms.navigation;
    } else if (pathname === '/api/admin/cms/branding' && method === 'PUT') {
      cms.branding = { ...(cms.branding || DEFAULT_BRANDING), ...body };
    } else if (pathname === '/api/admin/cms/app-settings' && method === 'PUT') {
      cms.appConfig = { ...(cms.appConfig || DEFAULT_APP_CONFIG), ...body };
    } else if (pathname.startsWith('/api/admin/notification-templates/') && method === 'PUT') {
      const id = decodeURIComponent(pathname.replace('/api/admin/notification-templates/', ''));
      cms.templates = (cms.templates || DEFAULT_NOTIFICATION_TEMPLATES).map((t: any) =>
        String(t.id) === id ? { ...t, ...body } : t
      );
    } else {
      throw new FirestoreApiError(`Unsupported CMS route: ${method} ${pathname}`, 404);
    }

    try {
      await setDoc(doc(db, 'portal_indexes', 'cms_bundle'), {
        ...cms,
        key: 'cms_bundle',
        updatedAt: serverTimestamp(),
      });
      await rebuildPublicSiteBootstrap(cms, categories, venues);
      return { ok: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'portal_indexes/cms_bundle');
    }
  }

  throw new FirestoreApiError(`Endpoint not found: ${method} ${pathname}`, 404);
}
