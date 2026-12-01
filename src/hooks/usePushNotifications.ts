import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api.ts';

export interface PushDeviceSubscription {
  id: string;
  deviceLabel: string;
  platform: string;
  browser: string;
  status: string;
  failureCount: number;
  lastSuccessAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function detectPlatformInfo(): { platform: string; browser: string; isIos: boolean; isStandalone: boolean } {
  if (typeof navigator === 'undefined') {
    return { platform: 'Unknown', browser: 'Browser', isIos: false, isStandalone: false };
  }
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  const isStandalone =
    (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)')?.matches) ||
    Boolean((navigator as any).standalone);

  let platform = 'Desktop';
  if (isIos) platform = /iPad/.test(ua) ? 'iPadOS' : 'iOS';
  else if (/Android/i.test(ua)) platform = 'Android';
  else if (/Windows/i.test(ua)) platform = 'Windows';
  else if (/Macintosh|Mac OS X/i.test(ua)) platform = 'macOS';
  else if (/Linux/i.test(ua)) platform = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/CriOS|Chrome/i.test(ua) && !/Edg/i.test(ua)) browser = 'Chrome';
  else if (/Firefox|FxiOS/i.test(ua)) browser = 'Firefox';
  else if (/Safari/i.test(ua) && !/Chrome|CriOS/i.test(ua)) browser = isStandalone ? 'Safari PWA' : 'Safari';

  return { platform, browser, isIos, isStandalone };
}

export function usePushNotifications(enabled: boolean) {
  const info = detectPlatformInfo();
  const isSupported =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window;

  const requiresIosInstall = info.isIos && !info.isStandalone;

  const [permission, setPermission] = useState<NotificationPermission>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );
  const [isSubscribedOnThisDevice, setIsSubscribedOnThisDevice] = useState(false);
  const [devices, setDevices] = useState<PushDeviceSubscription[]>([]);
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);

  const refreshDevices = useCallback(async () => {
    if (!enabled) return;
    try {
      const list = await apiFetch<PushDeviceSubscription[]>('/api/push/subscriptions');
      setDevices(Array.isArray(list) ? list : []);
    } catch {
      // Ignore if offline or unauthenticated
    }
  }, [enabled]);

  const checkCurrentSubscription = useCallback(async () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(Notification.permission);
    }
    if (!enabled || !isSupported) return;
    try {
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      setIsSubscribedOnThisDevice(Boolean(existing));
    } catch {
      setIsSubscribedOnThisDevice(false);
    }
  }, [enabled, isSupported]);

  useEffect(() => {
    if (!enabled) return;
    void refreshDevices();
    void checkCurrentSubscription();
  }, [enabled, refreshDevices, checkCurrentSubscription]);

  const subscribeCurrentDevice = useCallback(
    async (customLabel?: string) => {
      if (!isSupported) {
        if (requiresIosInstall) {
          throw new Error(
            'On iPhone and iPad (iOS/iPadOS 16.4+), add Aviance Training to your Home Screen first, then open the Home Screen app to enable push notifications.'
          );
        }
        throw new Error('This browser does not support Web Push notifications.');
      }

      setLoading(true);
      try {
        const permResult = await Notification.requestPermission();
        setPermission(permResult);
        if (permResult !== 'granted') {
          throw new Error(
            permResult === 'denied'
              ? 'Notification permission was blocked by your browser. Enable notifications in browser site settings to receive push alerts.'
              : 'Notification permission prompt was dismissed.'
          );
        }

        const { publicKey } = await apiFetch<{ publicKey: string }>('/api/push/vapid-public-key');
        if (!publicKey) {
          throw new Error('Server VAPID public key is unavailable.');
        }

        const reg = await navigator.serviceWorker.ready;
        let subscription = await reg.pushManager.getSubscription();
        if (!subscription) {
          subscription = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
          });
        }

        const json = subscription.toJSON();
        if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
          throw new Error('Browser generated an incomplete push subscription.');
        }

        await apiFetch('/api/push/subscribe', {
          method: 'POST',
          body: JSON.stringify({
            subscription: {
              endpoint: json.endpoint,
              keys: {
                p256dh: json.keys.p256dh,
                auth: json.keys.auth,
              },
            },
            deviceLabel: customLabel || `${info.browser} on ${info.platform}`,
            platform: info.platform,
            browser: info.browser,
          }),
        });

        setIsSubscribedOnThisDevice(true);
        await refreshDevices();
      } finally {
        setLoading(false);
      }
    },
    [info.browser, info.platform, isSupported, refreshDevices, requiresIosInstall]
  );

  const unsubscribeCurrentDevice = useCallback(async () => {
    if (!isSupported) return;
    setLoading(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        await existing.unsubscribe();
      }
      setIsSubscribedOnThisDevice(false);
      await refreshDevices();
    } finally {
      setLoading(false);
    }
  }, [isSupported, refreshDevices]);

  const revokeDevice = useCallback(
    async (subscriptionId: string) => {
      await apiFetch(`/api/push/subscriptions/${encodeURIComponent(subscriptionId)}`, {
        method: 'DELETE',
      });
      await refreshDevices();
    },
    [refreshDevices]
  );

  const sendTestPush = useCallback(async () => {
    setTesting(true);
    try {
      return await apiFetch<{ ok: boolean; dispatchedDevices: number; sent: number }>('/api/push/test', {
        method: 'POST',
      });
    } finally {
      setTesting(false);
    }
  }, []);

  return {
    isSupported,
    requiresIosInstall,
    isIos: info.isIos,
    isStandalone: info.isStandalone,
    platform: info.platform,
    browser: info.browser,
    permission,
    isSubscribedOnThisDevice,
    devices,
    loading,
    testing,
    subscribeCurrentDevice,
    unsubscribeCurrentDevice,
    revokeDevice,
    sendTestPush,
    refreshDevices,
  };
}
