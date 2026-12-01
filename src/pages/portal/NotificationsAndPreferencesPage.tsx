import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Download,
  ExternalLink,
  Laptop,
  Lock,
  Mail,
  Megaphone,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { RealtimeNotificationItem, useAuth } from '../../context/AuthContext.tsx';
import { apiFetch, formatAccraDateTime } from '../../lib/api.ts';
import { usePushNotifications } from '../../hooks/usePushNotifications.ts';
import { usePWAInstall } from '../../hooks/usePWAInstall.ts';
import {
  Button,
  Card,
  EmptyState,
  Input,
  ModalDialog,
  PageHeader,
  Select,
  Tabs,
  Textarea,
} from '../../components/ui/Primitives.tsx';

interface NotificationPreferencesState {
  pushEnabled: boolean;
  emailEnabled: boolean;
  inAppEnabled: boolean;
  categories: {
    courseAssignments: boolean;
    trainingSchedules: boolean;
    trainingReminders: boolean;
    learningMaterials: boolean;
    assessmentsDeadlines: boolean;
    resultsPublished: boolean;
    certificatesIssued: boolean;
    announcements: boolean;
    accountSecurity: boolean;
  };
}

const CATEGORY_OPTIONS: Array<{
  key: keyof NotificationPreferencesState['categories'];
  label: string;
  description: string;
  locked?: boolean;
}> = [
  { key: 'courseAssignments', label: 'Course Assignments & Enrolments', description: 'Alerts when you are enrolled in a training course.' },
  { key: 'trainingSchedules', label: 'Training Session Schedules & Changes', description: 'New sessions, venue updates, instructor assignments, or cancellations.' },
  { key: 'trainingReminders', label: 'Upcoming Training Reminders', description: 'Automated advance reminders before scheduled training sessions.' },
  { key: 'learningMaterials', label: 'New Learning Materials', description: 'Notifications when trainers upload handbooks, slides, or SOP documents.' },
  { key: 'assessmentsDeadlines', label: 'Assessments & Evaluation Deadlines', description: 'Upcoming assessment dates and submission notices.' },
  { key: 'resultsPublished', label: 'Assessment Results Published', description: 'Privacy-safe alerts when scores and feedback are released.' },
  { key: 'certificatesIssued', label: 'Certificates Issued', description: 'Alerts when an official Aviance Training certificate is ready for download.' },
  { key: 'announcements', label: 'Administrative Announcements', description: 'Operational updates and targeted communications from Training Admin.' },
  {
    key: 'accountSecurity',
    label: 'Account & Security Notices',
    description: 'Mandatory activation, access suspension, and account security alerts (cannot be turned off).',
    locked: true,
  },
];

const PAGE_SIZE = 12;

export const NotificationsAndPreferencesPage: React.FC<{ defaultTab?: 'inbox' | 'preferences' | 'devices' }> = ({
  defaultTab = 'inbox',
}) => {
  const { user, realtimeNotifications, unreadNotifications, refreshProfile } = useAuth();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();

  const initialTab = location.pathname.endsWith('/preferences') ? 'preferences' : defaultTab;
  const [activeSection, setActiveSection] = useState<'inbox' | 'preferences' | 'devices'>(initialTab);

  useEffect(() => {
    if (location.pathname.endsWith('/preferences')) {
      setActiveSection('preferences');
    } else if (location.pathname.endsWith('/notifications') && activeSection !== 'inbox') {
      setActiveSection('inbox');
    }
  }, [location.pathname]);

  // Inbox filters & pagination
  const [statusFilter, setStatusFilter] = useState<'all' | 'unread' | 'archived'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  // Quick broadcast modal for admins
  const canBroadcast = user?.role === 'SUPER_ADMIN' || user?.role === 'TRAINING_ADMIN';
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annTargetRole, setAnnTargetRole] = useState('');
  const [annPriority, setAnnPriority] = useState<'normal' | 'high' | 'urgent'>('normal');
  const [sendingAnn, setSendingAnn] = useState(false);

  // Preferences state
  const { data: serverPrefs, refetch: refetchPrefs } = useQuery<NotificationPreferencesState>({
    queryKey: ['notification-preferences', user?.uid],
    queryFn: () => apiFetch('/api/notifications/preferences'),
    enabled: Boolean(user),
  });
  const [prefsDraft, setPrefsDraft] = useState<NotificationPreferencesState | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    if (serverPrefs) setPrefsDraft(serverPrefs);
  }, [serverPrefs]);

  // Push & PWA state
  const push = usePushNotifications(Boolean(user));
  const pwa = usePWAInstall();

  const filteredNotifications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return realtimeNotifications.filter((n) => {
      if (statusFilter === 'unread' && (n.isRead || n.isArchived)) return false;
      if (statusFilter === 'archived' && !n.isArchived) return false;
      if (statusFilter === 'all' && n.isArchived) return false;
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      if (q && !n.title.toLowerCase().includes(q) && !n.message.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [realtimeNotifications, statusFilter, categoryFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredNotifications.length / PAGE_SIZE));
  const pagedNotifications = filteredNotifications.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, categoryFilter, searchQuery]);

  const markRead = async (id: string) => {
    await apiFetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
  };

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    await refreshProfile();
    toast.success('All notifications marked as read.');
  };

  const toggleArchive = async (item: RealtimeNotificationItem) => {
    await apiFetch(`/api/notifications/${encodeURIComponent(item.id)}/archive`, {
      method: 'PATCH',
      body: JSON.stringify({ isArchived: !item.isArchived }),
    });
    toast.success(item.isArchived ? 'Notification restored to inbox.' : 'Notification archived.');
  };

  const deleteNotification = async (id: string) => {
    await apiFetch(`/api/notifications/${encodeURIComponent(id)}`, { method: 'DELETE' });
    toast.success('Notification removed.');
  };

  const handleSavePrefs = async (next: NotificationPreferencesState) => {
    setPrefsDraft(next);
    setSavingPrefs(true);
    try {
      const saved = await apiFetch<NotificationPreferencesState>('/api/notifications/preferences', {
        method: 'PUT',
        body: JSON.stringify(next),
      });
      setPrefsDraft(saved);
      await refetchPrefs();
      toast.success('Notification preferences updated.');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleToggleChannel = (channel: 'pushEnabled' | 'emailEnabled' | 'inAppEnabled') => {
    if (!prefsDraft) return;
    void handleSavePrefs({ ...prefsDraft, [channel]: !prefsDraft[channel] });
  };

  const handleToggleCategory = (key: keyof NotificationPreferencesState['categories']) => {
    if (!prefsDraft || key === 'accountSecurity') return;
    void handleSavePrefs({
      ...prefsDraft,
      categories: {
        ...prefsDraft.categories,
        [key]: !prefsDraft.categories[key],
      },
    });
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingAnn(true);
    try {
      const res = await apiFetch<{ sentCount: number }>('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: annTitle,
          message: annMessage,
          priority: annPriority,
          targetRole: annTargetRole || 'ALL',
          channels: { inApp: true, email: true, push: true },
        }),
      });
      toast.success(`Announcement dispatched to ${res.sentCount} users across In-App, Email & Push.`);
      setAnnounceOpen(false);
      setAnnTitle('');
      setAnnMessage('');
      queryClient.invalidateQueries({ queryKey: ['all-notifications'] });
    } catch (err: any) {
      toast.error(err?.message || 'Announcement failed.');
    } finally {
      setSendingAnn(false);
    }
  };

  const handleEnableDevicePush = async () => {
    try {
      await push.subscribeCurrentDevice();
      toast.success('Push notifications enabled for this device.');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to enable device push notifications.');
    }
  };

  const handleSendTestPush = async () => {
    try {
      const res = await push.sendTestPush();
      if (res.ok) {
        toast.success(`Test push notification sent to ${res.dispatchedDevices} active device(s).`);
      } else {
        toast.warning('Test push queued, but no active subscription confirmed delivery.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Test push failed.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Communications & Alerts"
        title={activeSection === 'inbox' ? 'Notification Centre' : 'Notification Preferences & Devices'}
        description="Real-time in-app inbox, email and browser/mobile push preferences, and registered device controls"
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Tabs
              layoutId="notif-main-section-tabs"
              activeTab={activeSection}
              onChange={(id) => setActiveSection(id as any)}
              tabs={[
                { id: 'inbox', label: 'Inbox', count: unreadNotifications, icon: <Bell className="w-3.5 h-3.5" /> },
                { id: 'preferences', label: 'Preferences', icon: <Settings className="w-3.5 h-3.5" /> },
                { id: 'devices', label: 'Push Devices', count: push.devices.filter((d) => d.status === 'active').length, icon: <Smartphone className="w-3.5 h-3.5" /> },
              ]}
            />
            {canBroadcast && (
              <>
                <Button size="sm" variant="outline" onClick={() => navigate('/portal/notification-admin')}>
                  Control Centre
                </Button>
                <Button size="sm" onClick={() => setAnnounceOpen(true)}>
                  <Megaphone className="w-4 h-4" />
                  <span>Announcement</span>
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* TAB 1: INBOX */}
      {activeSection === 'inbox' && (
        <div className="space-y-4">
          <Card className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Tabs
                layoutId="notif-inbox-status-tabs"
                activeTab={statusFilter}
                onChange={(id) => setStatusFilter(id as any)}
                tabs={[
                  { id: 'all', label: 'Inbox', count: realtimeNotifications.filter((n) => !n.isArchived).length },
                  { id: 'unread', label: 'Unread', count: unreadNotifications },
                  { id: 'archived', label: 'Archived', count: realtimeNotifications.filter((n) => n.isArchived).length },
                ]}
              />
              <Select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-auto min-w-[180px] text-xs"
                aria-label="Filter by notification category"
              >
                <option value="all">All Categories</option>
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search notifications..."
                  className="pl-8 text-xs h-9"
                />
              </div>
              {unreadNotifications > 0 && (
                <Button size="sm" variant="outline" onClick={() => void markAllRead()}>
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark All Read</span>
                </Button>
              )}
            </div>
          </Card>

          <Card className="divide-y divide-slate-100">
            {pagedNotifications.length === 0 ? (
              <div className="p-10">
                <EmptyState
                  icon={<Bell className="w-6 h-6" />}
                  title={statusFilter === 'archived' ? 'No archived notifications' : 'You are all caught up'}
                  description="Course assignments, training reminders, learning materials, results, and announcements appear here."
                />
              </div>
            ) : (
              pagedNotifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-5 flex flex-col md:flex-row md:items-start justify-between gap-4 transition-colors ${
                    n.isRead ? 'bg-white' : 'bg-[#F5F8FC]'
                  }`}
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span className="font-bold uppercase tracking-wider text-[#284898]">
                        {n.eventType.replace(/_/g, ' ')}
                      </span>
                      {n.priority === 'urgent' && (
                        <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 font-bold uppercase text-[10px]">
                          Urgent
                        </span>
                      )}
                      {n.priority === 'high' && (
                        <span className="px-2 py-0.5 rounded bg-[#00B0D8]/15 text-[#172B4D] font-bold uppercase text-[10px]">
                          Priority
                        </span>
                      )}
                      <span>·</span>
                      <span>{formatAccraDateTime(n.createdAt)}</span>
                      {!n.isRead && (
                        <span className="px-2 py-0.5 rounded bg-[#284898] text-white font-semibold text-[10px]">
                          Unread
                        </span>
                      )}
                    </div>
                    <h2 className="text-sm font-bold text-[#172B4D]">{n.title}</h2>
                    <p className="text-sm text-slate-600 leading-relaxed">{n.message}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {n.linkUrl && n.linkUrl !== '/portal/notifications' && (
                      <Link
                        to={n.linkUrl}
                        onClick={() => {
                          if (!n.isRead) void markRead(n.id);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#284898] text-white text-xs font-semibold hover:opacity-90"
                      >
                        <span>Open</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                    {!n.isRead && (
                      <Button variant="outline" size="sm" onClick={() => void markRead(n.id)}>
                        <Check className="w-3.5 h-3.5" />
                        <span>Mark Read</span>
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={() => void toggleArchive(n)} title={n.isArchived ? 'Restore' : 'Archive'}>
                      <Archive className="w-3.5 h-3.5" />
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => void deleteNotification(n.id)} title="Delete notification">
                      <Trash2 className="w-3.5 h-3.5 text-red-600" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </Card>

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>
                Page {page} of {totalPages} ({filteredNotifications.length} notifications)
              </span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: NOTIFICATION PREFERENCES */}
      {activeSection === 'preferences' && prefsDraft && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="p-6 space-y-4 h-fit">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#00B0D8]">Delivery Channels</p>
              <h2 className="text-base font-bold text-[#172B4D] mt-1">Where You Receive Alerts</h2>
              <p className="text-xs text-slate-500 mt-1">
                Customize how Aviance Ghana delivers training schedules, course updates, and certificates.
              </p>
            </div>

            <div className="space-y-3 pt-2">
              {[
                {
                  key: 'pushEnabled' as const,
                  title: 'Browser & Mobile Web Push',
                  desc: 'Instant OS alerts with privacy-safe previews even when the tab is closed.',
                  icon: <Smartphone className="w-4 h-4 text-[#284898]" />,
                },
                {
                  key: 'emailEnabled' as const,
                  title: 'Transactional Email Alerts',
                  desc: `Delivered to ${user?.email}`,
                  icon: <Mail className="w-4 h-4 text-[#00B0D8]" />,
                },
                {
                  key: 'inAppEnabled' as const,
                  title: 'In-App Notification Centre',
                  desc: 'Live badge counter and full notification inbox inside your portal.',
                  icon: <Bell className="w-4 h-4 text-[#80C040]" />,
                },
              ].map((ch) => {
                const enabled = prefsDraft[ch.key];
                return (
                  <div key={ch.key} className="p-3.5 rounded-xl border border-slate-200 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5">{ch.icon}</div>
                      <div>
                        <p className="text-xs font-bold text-[#172B4D]">{ch.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{ch.desc}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      disabled={savingPrefs}
                      onClick={() => handleToggleChannel(ch.key)}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                        enabled ? 'bg-[#284898]' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="p-6 space-y-4 lg:col-span-2">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#00B0D8]">Category Subscriptions</p>
                <h2 className="text-base font-bold text-[#172B4D] mt-1">Notification Topics</h2>
              </div>
              <span className="text-[11px] text-slate-500">Changes save automatically</span>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {CATEGORY_OPTIONS.map((cat) => {
                const checked = cat.locked ? true : prefsDraft.categories[cat.key];
                return (
                  <div key={cat.key} className="p-4 flex items-center justify-between gap-4 bg-white">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-bold text-[#172B4D]">{cat.label}</p>
                        {cat.locked && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                            <Lock className="w-2.5 h-2.5" />
                            Mandatory
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{cat.description}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      disabled={Boolean(cat.locked) || savingPrefs}
                      onClick={() => handleToggleCategory(cat.key)}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                        cat.locked ? 'bg-[#172B4D] opacity-60 cursor-not-allowed' : checked ? 'bg-[#80C040] cursor-pointer' : 'bg-slate-300 cursor-pointer'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          checked ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: REGISTERED PUSH DEVICES */}
      {activeSection === 'devices' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="p-6 space-y-4 lg:col-span-5 h-fit">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#00B0D8]">Current Browser / Phone</p>
                <h2 className="text-base font-bold text-[#172B4D] mt-1">
                  {push.browser} on {push.platform}
                </h2>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                  push.isSubscribedOnThisDevice && push.permission === 'granted'
                    ? 'bg-[#80C040]/15 text-[#4e7e1d]'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {push.isSubscribedOnThisDevice ? 'Subscribed' : 'Not Subscribed'}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F5F8FC] border border-slate-200 text-xs text-slate-600 space-y-1.5">
              <p>
                Browser permission status: <strong className="text-[#172B4D] capitalize">{push.permission}</strong>
              </p>
              <p>
                Lock-screen privacy mode: <strong className="text-[#172B4D]">Enabled</strong> (never displays exam scores or employee codes on lock screens).
              </p>
            </div>

            {push.requiresIosInstall && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                <p className="font-bold">iOS / iPadOS Home Screen Requirement</p>
                <p>
                  Apple iOS/iPadOS 16.4+ requires installing this portal to your Home Screen via Safari <strong>Share → Add to Home Screen</strong> and opening it from the Home Screen icon before Web Push can activate.
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-2.5 pt-1">
              {!push.isSubscribedOnThisDevice ? (
                <Button onClick={() => void handleEnableDevicePush()} loading={push.loading} disabled={push.requiresIosInstall}>
                  <Bell className="w-4 h-4" />
                  <span>Enable Push on This Device</span>
                </Button>
              ) : (
                <>
                  <Button variant="outline" onClick={() => void handleSendTestPush()} loading={push.testing}>
                    <Send className="w-4 h-4" />
                    <span>Send Test Push</span>
                  </Button>
                  <Button variant="outline" onClick={() => void push.unsubscribeCurrentDevice()} loading={push.loading}>
                    <BellOff className="w-4 h-4" />
                    <span>Disable on This Device</span>
                  </Button>
                </>
              )}
              {pwa.canPromptInstall && (
                <Button variant="outline" onClick={() => void pwa.promptInstall()}>
                  <Download className="w-4 h-4" />
                  <span>Install App (PWA)</span>
                </Button>
              )}
            </div>
          </Card>

          <Card className="p-6 space-y-4 lg:col-span-7">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#00B0D8]">Multi-Device Subscriptions</p>
                <h2 className="text-base font-bold text-[#172B4D] mt-1">Your Registered Devices</h2>
              </div>
              <Button size="sm" variant="outline" onClick={() => void push.refreshDevices()}>
                Refresh
              </Button>
            </div>

            {push.devices.length === 0 ? (
              <EmptyState
                icon={<Laptop className="w-6 h-6" />}
                title="No push devices registered"
                description="Enable push notifications on your phone, tablet, or workstation to receive instant training updates."
              />
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {push.devices.map((d) => (
                  <div key={d.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-[#F5F8FC] text-[#284898] flex items-center justify-center shrink-0">
                        {d.platform === 'Android' || d.platform === 'iOS' || d.platform === 'iPadOS' ? (
                          <Smartphone className="w-4 h-4" />
                        ) : (
                          <Laptop className="w-4 h-4" />
                        )}
                      </div>
                      <div className="text-xs">
                        <p className="font-bold text-[#172B4D]">{d.deviceLabel}</p>
                        <p className="text-slate-500 mt-0.5">
                          {d.browser} · {d.platform} · Status:{' '}
                          <strong className={d.status === 'active' ? 'text-[#5E9328]' : 'text-red-600'}>
                            {d.status}
                          </strong>
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Registered {formatAccraDateTime(d.createdAt)}
                          {d.lastSuccessAt ? ` · Last delivered ${formatAccraDateTime(d.lastSuccessAt)}` : ''}
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await push.revokeDevice(d.id);
                        toast.success('Device subscription revoked.');
                      }}
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-red-600" />
                      <span>Revoke</span>
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Quick Broadcast Modal */}
      <ModalDialog open={announceOpen} onClose={() => setAnnounceOpen(false)} title="Broadcast Administrative Announcement">
        <form onSubmit={handleBroadcast} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">Target Audience</label>
              <Select value={annTargetRole} onChange={(e) => setAnnTargetRole(e.target.value)}>
                <option value="">All Active Portal Users</option>
                <option value="STAFF">Staff / Trainees Only</option>
                <option value="TRAINER">Trainers / Instructors Only</option>
                <option value="MANAGEMENT">Executive Management Only</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">Priority</label>
              <Select value={annPriority} onChange={(e) => setAnnPriority(e.target.value as any)}>
                <option value="normal">Normal</option>
                <option value="high">High Priority</option>
                <option value="urgent">Urgent Notice</option>
              </Select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1">Announcement Title *</label>
            <Input required value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1">Message *</label>
            <Textarea required rows={4} value={annMessage} onChange={(e) => setAnnMessage(e.target.value)} />
          </div>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setAnnounceOpen(false)}>Cancel</Button>
            <Button type="submit" loading={sendingAnn}>Send Multi-Channel Announcement</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
