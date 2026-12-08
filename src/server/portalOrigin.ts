const PRODUCTION_PORTAL_ORIGIN = 'https://aviance-training-center.vercel.app';
const LOCAL_PORTAL_ORIGIN = 'http://localhost:3000';

function isLoopback(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'localhost' ||
    host === '[::1]' ||
    host === '0.0.0.0' ||
    /^127(?:\.\d{1,3}){3}$/.test(host) ||
    host.endsWith('.localhost')
  );
}

function parseOrigin(value: string, forceHttps = false): string | null {
  const candidate = value.trim();
  if (!candidate || candidate === 'MY_APP_URL') return null;

  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(candidate) ? candidate : `https://${candidate}`);
    if (
      (url.protocol !== 'https:' && url.protocol !== 'http:') ||
      (forceHttps && url.protocol !== 'https:') ||
      url.username ||
      url.password ||
      url.hostname.endsWith('.example') ||
      ((process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') && isLoopback(url.hostname))
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

export function resolveBasePortalOrigin(): string {
  const configuredOrigins = [
    process.env.APP_BASE_URL,
    process.env.PUBLIC_PORTAL_URL,
    process.env.APP_URL,
  ];
  for (const value of configuredOrigins) {
    const origin = parseOrigin(String(value || ''));
    if (origin) return origin;
  }

  const vercelOrigins = [
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_URL,
  ];
  for (const value of vercelOrigins) {
    const origin = parseOrigin(String(value || ''), true);
    if (origin) return origin;
  }

  if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') {
    return PRODUCTION_PORTAL_ORIGIN;
  }
  return LOCAL_PORTAL_ORIGIN;
}
