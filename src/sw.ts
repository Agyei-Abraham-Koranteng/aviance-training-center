import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';

interface PushNotificationPayload {
  title?: string;
  body?: string;
  url?: string;
  icon?: string;
  badge?: string;
  tag?: string;
  timestamp?: number;
}

interface SwWindowClient {
  url: string;
  focused?: boolean;
  focus: () => Promise<SwWindowClient>;
  navigate?: (url: string) => Promise<SwWindowClient | null>;
}

interface SwScope {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
  location: Location;
  registration: {
    showNotification: (title: string, options?: Record<string, unknown>) => Promise<void>;
  };
  clients: {
    claim: () => Promise<void>;
    matchAll: (options?: { type?: string; includeUncontrolled?: boolean }) => Promise<SwWindowClient[]>;
    openWindow: (url: string) => Promise<SwWindowClient | null>;
  };
  skipWaiting: () => Promise<void>;
  addEventListener: (type: string, listener: (event: any) => void) => void;
}

const sw = self as unknown as SwScope;

cleanupOutdatedCaches();
precacheAndRoute((self as unknown as SwScope).__WB_MANIFEST || []);

sw.addEventListener('install', () => {
  void sw.skipWaiting();
});

sw.addEventListener('activate', (event: any) => {
  event.waitUntil(sw.clients.claim());
});

sw.addEventListener('message', (event: any) => {
  if (event?.data?.type === 'SKIP_WAITING') {
    void sw.skipWaiting();
  }
});

function sanitizeTargetPath(raw: unknown): string {
  const candidate = String(raw || '').trim();
  if (!candidate || candidate.startsWith('//') || candidate.includes('\\')) {
    return '/portal/notifications';
  }
  if (candidate.startsWith('/portal') || candidate.startsWith('/activate')) {
    return candidate;
  }
  try {
    const parsed = new URL(candidate, sw.location.origin);
    if (
      parsed.origin === sw.location.origin &&
      (parsed.pathname.startsWith('/portal') || parsed.pathname.startsWith('/activate'))
    ) {
      return `${parsed.pathname}${parsed.search}`;
    }
  } catch {
    // fallback
  }
  return '/portal/notifications';
}

sw.addEventListener('push', (event: any) => {
  let payload: PushNotificationPayload = {};
  try {
    payload = event?.data ? (event.data.json() as PushNotificationPayload) : {};
  } catch {
    try {
      payload = { body: event?.data?.text() || undefined };
    } catch {
      payload = {};
    }
  }

  const title = payload.title || 'Aviance Ghana Training';
  const body = payload.body || 'You have a new training update. Sign in to view details.';
  const targetUrl = sanitizeTargetPath(payload.url);

  const options: Record<string, unknown> = {
    body,
    icon: payload.icon || '/pwa-192x192.png',
    badge: payload.badge || '/badge-96x96.png',
    tag: payload.tag || 'aviance-training-alert',
    renotify: true,
    timestamp: payload.timestamp || Date.now(),
    data: {
      url: targetUrl,
    },
  };

  event.waitUntil(sw.registration.showNotification(title, options));
});

sw.addEventListener('notificationclick', (event: any) => {
  event.notification?.close();
  const targetPath = sanitizeTargetPath(event.notification?.data?.url);
  const fullUrl = new URL(targetPath, sw.location.origin).toString();

  event.waitUntil(
    sw.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(sw.location.origin)) {
            if (typeof client.navigate === 'function') {
              await client.navigate(fullUrl);
            }
            return client.focus();
          }
        }
        return sw.clients.openWindow(fullUrl);
      })
  );
});
