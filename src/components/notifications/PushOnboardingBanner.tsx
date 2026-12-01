import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, Download, Info, Smartphone, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext.tsx';
import { usePushNotifications } from '../../hooks/usePushNotifications.ts';
import { usePWAInstall } from '../../hooks/usePWAInstall.ts';
import { Button } from '../ui/Primitives.tsx';

export const PushOnboardingBanner: React.FC = () => {
  const { user } = useAuth();
  const uid = user?.uid || (typeof user?.id === 'string' ? user.id : 'user');
  const dismissKey = `aviance_push_onboarding_dismiss_${uid}`;

  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(dismissKey) === '1';
    } catch {
      return false;
    }
  });

  const {
    isSupported,
    requiresIosInstall,
    permission,
    isSubscribedOnThisDevice,
    loading,
    subscribeCurrentDevice,
  } = usePushNotifications(Boolean(user));
  const { canPromptInstall, promptInstall } = usePWAInstall();

  if (!user || dismissed) return null;
  if (isSubscribedOnThisDevice && permission === 'granted' && !canPromptInstall) return null;

  const handleDismiss = () => {
    try {
      localStorage.setItem(dismissKey, '1');
    } catch {
      // ignore storage failure
    }
    setDismissed(true);
  };

  const handleEnablePush = async () => {
    try {
      await subscribeCurrentDevice();
      toast.success('Push notifications enabled for this device.');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to enable push notifications.');
    }
  };

  // Denied permission guidance card
  if (permission === 'denied') {
    return (
      <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 leading-relaxed">
            <p className="font-bold">Browser notifications are currently blocked</p>
            <p className="mt-0.5">
              To receive instant schedule changes and training reminders, allow notifications in your browser’s site permissions bar, or manage email alerts in{' '}
              <Link to="/portal/preferences" className="underline font-semibold">
                Notification Preferences
              </Link>
              .
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          className="self-end sm:self-center p-1.5 rounded-lg text-amber-800 hover:bg-amber-100 cursor-pointer"
          aria-label="Dismiss notice"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  // iOS / iPadOS Add-to-Home-Screen requirement card
  if (requiresIosInstall) {
    return (
      <div className="mb-5 rounded-2xl border border-[#88D0E8] bg-white px-4 py-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#00B0D8]/10 text-[#284898] flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="text-xs text-slate-700 leading-relaxed">
            <p className="font-bold text-[#172B4D]">Install Aviance Training to Home Screen for iPhone / iPad Push Alerts</p>
            <p className="mt-0.5">
              On iOS/iPadOS 16.4+, tap Safari’s <strong>Share</strong> icon and choose <strong>Add to Home Screen</strong>, then reopen the app from your Home Screen to enable push alerts.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <Link to="/portal/preferences" className="text-xs font-semibold text-[#284898] hover:underline px-2">
            Preferences
          </Link>
          <button
            type="button"
            onClick={handleDismiss}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            aria-label="Dismiss onboarding prompt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  if (!isSupported && !canPromptInstall) return null;

  return (
    <div className="mb-5 rounded-2xl border border-[#88D0E8]/80 bg-gradient-to-r from-[#172B4D] to-[#284898] text-white px-4 sm:px-5 py-3.5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
      <div className="flex items-start sm:items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
          <BellRing className="w-4 h-4 text-[#88D0E8]" />
        </div>
        <div className="text-xs leading-relaxed">
          <p className="font-bold text-white">Stay updated with real-time Aviance Ghana training alerts</p>
          <p className="text-slate-200 mt-0.5">
            Enable push notifications on this device for course assignments, session reminders, schedule changes, and certificates. Privacy-safe lock screen previews never expose scores.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0 self-end md:self-center">
        {canPromptInstall && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => void promptInstall()}
            className="bg-white/10 border-white/25 text-white hover:bg-white/20"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Install App</span>
          </Button>
        )}
        {isSupported && !isSubscribedOnThisDevice && (
          <Button
            size="sm"
            loading={loading}
            onClick={() => void handleEnablePush()}
            className="bg-[#00B0D8] hover:bg-[#0099bd] text-[#172B4D] font-bold"
          >
            Enable Notifications
          </Button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          Not now
        </button>
      </div>
    </div>
  );
};
