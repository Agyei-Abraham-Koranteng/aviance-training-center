import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Archive,
  Award,
  Bell,
  BookOpen,
  Calendar,
  CheckCheck,
  ClipboardCheck,
  FileText,
  Megaphone,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { RealtimeNotificationItem, useAuth } from '../../context/AuthContext.tsx';
import { apiFetch, formatAccraDateTime } from '../../lib/api.ts';
import { Button } from '../ui/Primitives.tsx';

interface NotificationCenterDrawerProps {
  open: boolean;
  onClose: () => void;
}

function getCategoryMeta(category: string, eventType: string) {
  if (category === 'courseAssignments' || eventType === 'course_assigned') {
    return { label: 'Course', icon: <BookOpen className="w-4 h-4 text-[#284898]" />, bg: 'bg-[#284898]/10' };
  }
  if (category === 'trainingSchedules' || category === 'trainingReminders' || eventType.includes('session') || eventType.includes('training')) {
    return { label: 'Schedule', icon: <Calendar className="w-4 h-4 text-[#00B0D8]" />, bg: 'bg-[#00B0D8]/10' };
  }
  if (category === 'learningMaterials' || eventType === 'material_uploaded') {
    return { label: 'Material', icon: <FileText className="w-4 h-4 text-[#284898]" />, bg: 'bg-[#88D0E8]/20' };
  }
  if (category === 'resultsPublished' || category === 'assessmentsDeadlines' || eventType.includes('result') || eventType.includes('assessment')) {
    return { label: 'Assessment', icon: <ClipboardCheck className="w-4 h-4 text-[#284898]" />, bg: 'bg-indigo-50' };
  }
  if (category === 'certificatesIssued' || eventType === 'certificate_issued') {
    return { label: 'Certificate', icon: <Award className="w-4 h-4 text-[#5E9328]" />, bg: 'bg-[#80C040]/15' };
  }
  if (category === 'accountSecurity' || eventType.startsWith('account_')) {
    return { label: 'Security', icon: <ShieldCheck className="w-4 h-4 text-amber-700" />, bg: 'bg-amber-50' };
  }
  return { label: 'Notice', icon: <Megaphone className="w-4 h-4 text-[#172B4D]" />, bg: 'bg-slate-100' };
}

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 7 * 86400) return `${Math.floor(diffSec / 86400)}d ago`;
  return formatAccraDateTime(iso);
}

export const NotificationCenterDrawer: React.FC<NotificationCenterDrawerProps> = ({ open, onClose }) => {
  const { realtimeNotifications, unreadNotifications } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'unread' | 'all'>('unread');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const visibleItems = useMemo(() => {
    const active = realtimeNotifications.filter((n) => !n.isArchived);
    if (tab === 'unread') return active.filter((n) => !n.isRead).slice(0, 25);
    return active.slice(0, 25);
  }, [realtimeNotifications, tab]);

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
    } finally {
      setMarkingAll(false);
    }
  };

  const handleOpenNotification = async (item: RealtimeNotificationItem) => {
    if (!item.isRead) {
      setBusyId(item.id);
      try {
        await apiFetch(`/api/notifications/${encodeURIComponent(item.id)}/read`, { method: 'PATCH' });
      } finally {
        setBusyId(null);
      }
    }
    onClose();
    const target = item.linkUrl && item.linkUrl.startsWith('/portal') ? item.linkUrl : '/portal/notifications';
    navigate(target);
  };

  const handleArchive = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setBusyId(id);
    try {
      await apiFetch(`/api/notifications/${encodeURIComponent(id)}/archive`, {
        method: 'PATCH',
        body: JSON.stringify({ isArchived: true }),
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end items-end sm:items-stretch">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#172B4D]/45 backdrop-blur-[2px]"
            onClick={onClose}
          />
          <motion.aside
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            role="dialog"
            aria-modal="true"
            aria-label="In-App Notification Centre"
            className="relative z-10 w-full sm:max-w-md bg-white shadow-2xl border-t sm:border-t-0 sm:border-l border-slate-200 flex flex-col max-h-[86vh] sm:max-h-full sm:h-full rounded-t-2xl sm:rounded-none"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-[#172B4D] text-white sm:rounded-none rounded-t-2xl">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
                  <Bell className="w-4 h-4 text-[#88D0E8]" />
                </div>
                <div>
                  <h2 className="text-sm font-bold leading-tight">Notification Centre</h2>
                  <p className="text-[11px] text-[#88D0E8] tabular-nums">
                    {unreadNotifications} unread update{unreadNotifications === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Close notification drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Sub-bar tabs & Mark all read */}
            <div className="px-4 py-2.5 border-b border-slate-100 bg-[#F5F8FC] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70">
                <button
                  type="button"
                  onClick={() => setTab('unread')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    tab === 'unread' ? 'bg-white text-[#172B4D] shadow-xs' : 'text-slate-600 hover:text-[#172B4D]'
                  }`}
                >
                  Unread ({unreadNotifications})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('all')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    tab === 'all' ? 'bg-white text-[#172B4D] shadow-xs' : 'text-slate-600 hover:text-[#172B4D]'
                  }`}
                >
                  Recent All
                </button>
              </div>
              {unreadNotifications > 0 && (
                <button
                  type="button"
                  disabled={markingAll}
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#284898] hover:underline disabled:opacity-50 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
            </div>

            {/* Notification List */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {visibleItems.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <div className="w-11 h-11 rounded-2xl bg-[#F5F8FC] text-[#284898] flex items-center justify-center mx-auto">
                    <Bell className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-bold text-[#172B4D]">
                    {tab === 'unread' ? 'No unread alerts' : 'No notifications yet'}
                  </p>
                  <p className="text-xs text-slate-500">
                    Course enrolments, training reminders, materials, results, and announcements appear here in real time.
                  </p>
                </div>
              ) : (
                visibleItems.map((n) => {
                  const meta = getCategoryMeta(n.category, n.eventType);
                  return (
                    <div
                      key={n.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => void handleOpenNotification(n)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          void handleOpenNotification(n);
                        }
                      }}
                      className={`p-4 flex items-start gap-3 transition-colors cursor-pointer hover:bg-slate-50 ${
                        n.isRead ? 'bg-white' : 'bg-[#F5F8FC]'
                      }`}
                    >
                      <div className={`w-9 h-9 rounded-xl ${meta.bg} flex items-center justify-center shrink-0 mt-0.5`}>
                        {meta.icon}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            {meta.label}
                            {n.priority === 'urgent' ? ' · URGENT' : n.priority === 'high' ? ' · PRIORITY' : ''}
                          </span>
                          <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                            {formatRelativeTime(n.createdAt)}
                          </span>
                        </div>
                        <p className={`text-xs leading-snug ${n.isRead ? 'font-semibold text-slate-800' : 'font-bold text-[#172B4D]'}`}>
                          {n.title}
                        </p>
                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{n.message}</p>
                      </div>
                      <div className="flex flex-col items-end gap-2 shrink-0">
                        {!n.isRead && <span className="w-2 h-2 rounded-full bg-[#00B0D8]" aria-label="Unread" />}
                        <button
                          type="button"
                          disabled={busyId === n.id}
                          onClick={(e) => void handleArchive(e, n.id)}
                          title="Archive notification"
                          aria-label="Archive notification"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <Link
                to="/portal/preferences"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#172B4D]"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Preferences</span>
              </Link>
              <Button
                size="sm"
                onClick={() => {
                  onClose();
                  navigate('/portal/notifications');
                }}
              >
                Open Full Notification Centre
              </Button>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
