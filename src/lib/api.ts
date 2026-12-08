import { jsPDF } from 'jspdf';
import { auth } from './supabaseAdapter.ts';
import { FirestoreApiError, handleFirestoreApiRequest } from './firestoreApi.ts';

let memoryToken: string | null = null;
let firebaseTokenResolver: (() => Promise<string | null>) | null = null;

export function setMemoryAuthToken(token: string | null) {
  memoryToken = token;
}

export function getMemoryAuthToken(): string | null {
  return memoryToken;
}

export function setFirebaseTokenResolver(fn: (() => Promise<string | null>) | null) {
  firebaseTokenResolver = fn;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const EXPRESS_BACKEND_PATHS = new Set([
  '/api/admin/upload',
  '/api/profile/avatar',
  '/api/admin/users',
  '/api/admin/users/reinvite',
  '/api/admin/users/send-activation-email',
  '/api/auth/password-reset/request',
  '/api/health',
]);

function isExpressBackendPath(pathname: string): boolean {
  return (
    EXPRESS_BACKEND_PATHS.has(pathname) ||
    pathname.startsWith('/api/push/') ||
    pathname.startsWith('/api/notify/') ||
    /^\/api\/admin\/users\/[^/]+\/reinvite$/.test(pathname) ||
    /^\/api\/admin\/users\/[^/]+$/.test(pathname) ||
    pathname.startsWith('/api/webhooks/')
  );
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {},
  explicitToken?: string
): Promise<T> {
  const pathname = new URL(url, 'https://aviance.local').pathname;

  if (!isExpressBackendPath(pathname) && pathname.startsWith('/api/')) {
    try {
      return await handleFirestoreApiRequest<T>(url, options);
    } catch (err) {
      if (err instanceof FirestoreApiError) {
        throw new ApiError(err.message, err.status);
      }
      throw err;
    }
  }

  let token = explicitToken ?? memoryToken;
  if (!token && firebaseTokenResolver) {
    token = await firebaseTokenResolver();
  }
  if (!token && auth.currentUser) {
    token = await auth.currentUser.getIdToken();
  }

  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code: string | undefined;
    if (contentType.includes('application/json')) {
      const data = await res.json().catch(() => ({})) as { error?: string; message?: string; code?: string };
      message = data.error || data.message || message;
      code = data.code;
    }
    throw new ApiError(message, res.status, code);
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function formatAccraDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Accra',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatAccraDate(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Accra',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  }).format(d);
}

const OFFICIAL_LOGO_PATH = '/assets/aistudio/AVIANCEGHANA_4662d3c8.jpg';
let cachedOfficialLogoDataUrl: string | null = null;

function preloadOfficialLogo(): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function' || cachedOfficialLogoDataUrl) return;
  void fetch(OFFICIAL_LOGO_PATH)
    .then((res) => (res.ok ? res.blob() : null))
    .then((blob) => {
      if (!blob) return;
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
          cachedOfficialLogoDataUrl = reader.result;
        }
      };
      reader.readAsDataURL(blob);
    })
    .catch(() => {
      // Non-blocking fallback to typographic header
    });
}

preloadOfficialLogo();

export function generateCertificatePdf(cert: {
  certificateNumber: string;
  verificationCode: string;
  recipientName: string;
  courseTitle: string;
  issuedDate: string;
  signatoryName: string;
  signatoryTitle: string;
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();

  // Background and Aviance brand framing
  doc.setFillColor(245, 248, 252);
  doc.rect(0, 0, w, h, 'F');
  doc.setFillColor(255, 255, 255);
  doc.rect(28, 28, w - 56, h - 56, 'F');

  doc.setDrawColor(40, 72, 152);
  doc.setLineWidth(3);
  doc.rect(36, 36, w - 72, h - 72);
  doc.setDrawColor(0, 176, 216);
  doc.setLineWidth(1);
  doc.rect(44, 44, w - 88, h - 88);

  // Header brand stripe
  doc.setFillColor(40, 72, 152);
  doc.rect(44, 44, w - 88, 10, 'F');
  doc.setFillColor(128, 192, 64);
  doc.rect(44, 54, 180, 4, 'F');

  if (cachedOfficialLogoDataUrl) {
    // Official Aviance logo centered above certificate title (1306x563 aspect ratio ~2.32:1)
    const logoW = 128;
    const logoH = 55;
    doc.addImage(cachedOfficialLogoDataUrl, 'JPEG', (w - logoW) / 2, 68, logoW, logoH);
  }

  doc.setTextColor(40, 72, 152);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('AVIANCE GHANA LIMITED · TRAINING CENTRE', w / 2, cachedOfficialLogoDataUrl ? 140 : 105, { align: 'center' });

  doc.setTextColor(23, 43, 77);
  doc.setFontSize(30);
  doc.text('CERTIFICATE OF COMPLETION', w / 2, cachedOfficialLogoDataUrl ? 174 : 150, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.setTextColor(85, 100, 125);
  doc.text('This is to certify that', w / 2, 212, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(40, 72, 152);
  doc.text(cert.recipientName, w / 2, 252, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.setTextColor(85, 100, 125);
  doc.text('has successfully completed the approved aviation training programme', w / 2, 290, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(23, 43, 77);
  doc.text(cert.courseTitle, w / 2, 328, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(85, 100, 125);
  doc.text(`Issued on ${formatAccraDate(cert.issuedDate)} (Africa/Accra)`, w / 2, 366, { align: 'center' });

  // Signature and Verification blocks
  doc.setDrawColor(200, 210, 225);
  doc.line(90, 460, 310, 460);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(23, 43, 77);
  doc.text(cert.signatoryName, 200, 480, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 115, 135);
  doc.text(cert.signatoryTitle, 200, 496, { align: 'center' });

  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(40, 72, 152);
  doc.text(`Certificate No: ${cert.certificateNumber}`, w - 90, 470, { align: 'right' });
  doc.text(`Verification ID: ${cert.verificationCode}`, w - 90, 488, { align: 'right' });

  doc.save(`${cert.certificateNumber}.pdf`);
}

export function generatePassportPdf(passport: {
  employee: {
    fullName: string;
    email: string;
    employeeCode: string | null;
    jobTitle: string | null;
    departmentName: string | null;
    station: string | null;
  };
  totalTrainingHours: number;
  assignments: Array<{ courseCode: string; courseTitle: string; status: string; durationHours: number; completionDate: string | null }>;
  certificates: Array<{ certificateNumber: string; courseTitle: string; issuedDate: string; verificationCode: string }>;
}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();

  doc.setFillColor(40, 72, 152);
  doc.rect(0, 0, w, 82, 'F');
  if (cachedOfficialLogoDataUrl) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(36, 18, 108, 46, 6, 6, 'F');
    doc.addImage(cachedOfficialLogoDataUrl, 'JPEG', 42, 22, 96, 38);
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(cachedOfficialLogoDataUrl ? 13 : 16);
  doc.text(
    'AVIANCE GHANA LIMITED — EMPLOYEE TRAINING PASSPORT',
    cachedOfficialLogoDataUrl ? 158 : 40,
    47
  );

  doc.setTextColor(23, 43, 77);
  doc.setFontSize(12);
  doc.text(`Employee: ${passport.employee.fullName}`, 40, 114);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Staff ID: ${passport.employee.employeeCode || '—'}  |  Station: ${passport.employee.station || 'Accra'}`, 40, 132);
  doc.text(`Department: ${passport.employee.departmentName || '—'}  |  Role: ${passport.employee.jobTitle || '—'}`, 40, 148);
  doc.text(`Total Completed Training Hours: ${passport.totalTrainingHours} hrs`, 40, 164);

  let y = 195;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Training Record & Course History', 40, y);
  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  for (const a of passport.assignments.slice(0, 18)) {
    doc.text(`${a.courseCode} — ${a.courseTitle} [${a.status.toUpperCase()}] (${a.durationHours}h)`, 40, y);
    y += 16;
  }

  y += 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Issued Certificates', 40, y);
  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  if (passport.certificates.length === 0) {
    doc.text('No certificates issued yet.', 40, y);
  } else {
    for (const c of passport.certificates.slice(0, 12)) {
      doc.text(`${c.certificateNumber} · ${c.courseTitle} · Verify: ${c.verificationCode}`, 40, y);
      y += 16;
    }
  }

  doc.save(`Training-Passport-${passport.employee.employeeCode || 'Staff'}.pdf`);
}
