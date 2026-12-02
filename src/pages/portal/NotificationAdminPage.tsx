import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Eye,
  Mail,
  Megaphone,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch, formatAccraDateTime } from '../../lib/api.ts';
import { KpiCard } from '../../components/ui/ChartsAndKpis.tsx';
import {
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Select,
  SkeletonBlock,
  StatusLabel,
  Tabs,
  Textarea,
} from '../../components/ui/Primitives.tsx';

export const NotificationAdminPage: React.FC = () => {
  const { user, gmailAccessToken, gmailSenderEmail, connectGmailSender } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'logs' | 'announcements' | 'templates' | 'scheduler'>('logs');

  const { data: overview, isLoading, refetch } = useQuery<any>({
    queryKey: ['notify-admin-overview'],
    queryFn: () => apiFetch('/api/notify/admin/overview'),
  });

  const { data: departments = [] } = useQuery<any[]>({
    queryKey: ['admin-departments-notify'],
    queryFn: () => apiFetch('/api/admin/departments'),
  });

  // Announcements form state
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annPriority, setAnnPriority] = useState<'normal' | 'high' | 'urgent'>('normal');
  const [annTargetRole, setAnnTargetRole] = useState('ALL');
  const [annTargetDept, setAnnTargetDept] = useState('');
  const [annScheduledFor, setAnnScheduledFor] = useState('');
  const [annExpiresAt, setAnnExpiresAt] = useState('');
  const [chInApp, setChInApp] = useState(true);
  const [chEmail, setChEmail] = useState(true);
  const [chPush, setChPush] = useState(true);
  const [publishingAnn, setPublishingAnn] = useState(false);

  // Template editor state
  const [selectedEventType, setSelectedEventType] = useState('course_assigned');
  const [tplDraft, setTplDraft] = useState({
    emailSubject: '',
    emailHeading: '',
    emailBody: '',
    ctaLabel: '',
    pushTitle: '',
    pushPrivacyBody: '',
  });
  const [previewHtml, setPreviewHtml] = useState('');
  const [savingTpl, setSavingTpl] = useState(false);
  const [testEmailAddr, setTestEmailAddr] = useState(user?.email || '');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);

  // Reminder interval state
  const [intervalsDraft, setIntervalsDraft] = useState<string[]>(['7d', '3d', '1d', '2h']);
  const [savingIntervals, setSavingIntervals] = useState(false);

  useEffect(() => {
    if (overview?.reminderIntervals) {
      setIntervalsDraft(overview.reminderIntervals);
    }
  }, [overview?.reminderIntervals]);

  useEffect(() => {
    const found = (overview?.templates || []).find((t: any) => t.eventType === selectedEventType);
    if (found) {
      setTplDraft({
        emailSubject: found.emailSubject || '',
        emailHeading: found.emailHeading || '',
        emailBody: found.emailBody || '',
        ctaLabel: found.ctaLabel || '',
        pushTitle: found.pushTitle || '',
        pushPrivacyBody: found.pushPrivacyBody || '',
      });
    }
  }, [overview?.templates, selectedEventType]);

  const loadPreview = async () => {
    try {
      const rendered = await apiFetch<{ html: string }>('/api/notify/admin/preview-email', {
        method: 'POST',
        body: JSON.stringify({
          eventType: selectedEventType,
          emailSubject: tplDraft.emailSubject,
          emailHeading: tplDraft.emailHeading,
          emailBody: tplDraft.emailBody,
          ctaLabel: tplDraft.ctaLabel,
        }),
      });
      setPreviewHtml(rendered.html);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to render email preview.');
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTpl(true);
    try {
      await apiFetch(`/api/notify/admin/templates/${encodeURIComponent(selectedEventType)}`, {
        method: 'PUT',
        body: JSON.stringify(tplDraft),
      });
      toast.success('Notification template saved.');
      await refetch();
      await loadPreview();
    } catch (err: any) {
      toast.error(err?.message || 'Unable to save template.');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleSendTestEmail = async () => {
    setSendingTestEmail(true);
    try {
      const headers: Record<string, string> = {};
      if (gmailAccessToken) headers['X-Gmail-Token'] = gmailAccessToken;
      const res = await apiFetch<{ provider: string }>('/api/notify/admin/test-email', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          toEmail: testEmailAddr || user?.email,
          eventType: selectedEventType,
        }),
      });
      toast.success(`Test email delivered via ${res.provider}.`);
      await refetch();
    } catch (err: any) {
      toast.error(err?.message || 'Unable to send test email.');
    } finally {
      setSendingTestEmail(false);
    }
  };

  const handleConnectGmailSender = async () => {
    try {
      const { email } = await connectGmailSender();
      toast.success(`Gmail sender connected: ${email}`);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to connect a Gmail sender.');
    }
  };

  const handleRetryDelivery = async (id: string) => {
    try {
      await apiFetch(`/api/notify/admin/retry/${encodeURIComponent(id)}`, { method: 'POST' });
      toast.success('Delivery re-queued and processed.');
      await refetch();
    } catch (err: any) {
      toast.error(err?.message || 'Retry failed.');
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishingAnn(true);
    try {
      const res = await apiFetch<{ sentCount: number; scheduled: boolean }>('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: annTitle,
          message: annMessage,
          priority: annPriority,
          targetRole: annTargetRole,
          targetDepartment: annTargetDept || null,
          scheduledFor: annScheduledFor ? new Date(annScheduledFor).toISOString() : null,
          expiresAt: annExpiresAt ? new Date(annExpiresAt).toISOString() : null,
          channels: {
            inApp: chInApp,
            email: chEmail,
            push: chPush,
          },
        }),
      });
      toast.success(
        res.scheduled
          ? `Announcement scheduled for ${res.sentCount} target recipient(s).`
          : `Announcement dispatched to ${res.sentCount} active recipient(s).`
      );
      setAnnTitle('');
      setAnnMessage('');
      setAnnScheduledFor('');
      setAnnExpiresAt('');
      queryClient.invalidateQueries({ queryKey: ['notify-admin-overview'] });
    } catch (err: any) {
      toast.error(err?.message || 'Announcement failed.');
    } finally {
      setPublishingAnn(false);
    }
  };

  const toggleInterval = (code: string) => {
    setIntervalsDraft((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  };

  const saveReminderIntervals = async () => {
    setSavingIntervals(true);
    try {
      await apiFetch('/api/notify/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ reminderIntervals: intervalsDraft }),
      });
      toast.success('Training reminder schedule intervals saved.');
      await refetch();
    } catch (err: any) {
      toast.error(err?.message || 'Only Super Administrators can modify reminder intervals.');
    } finally {
      setSavingIntervals(false);
    }
  };

  if (isLoading) return <SkeletonBlock className="h-96" />;

  const stats = overview?.stats || {};
  const provider = overview?.emailProvider || {};

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Notification Infrastructure"
        title="Multi-Channel Notification Control Centre"
        description="Monitor Push, Email & In-App delivery telemetry, manage branded templates, schedule training reminders, and publish targeted announcements"
        actions={
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Telemetry</span>
          </Button>
        }
      />

      {/* Operational KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Delivered & Sent"
          value={(stats.delivered || 0) + (stats.sent || 0)}
          sublabel={`${stats.emailTotal || 0} email · ${stats.pushTotal || 0} push`}
          icon={<CheckCircle2 className="w-5 h-5" />}
          accent="green"
        />
        <KpiCard
          label="Active Push Devices"
          value={stats.activePushDevices || 0}
          sublabel={`${stats.expiredPushDevices || 0} expired auto-cleaned`}
          icon={<Smartphone className="w-5 h-5" />}
          accent="cyan"
        />
        <KpiCard
          label="Pending Reminders"
          value={stats.pendingReminders || 0}
          sublabel={`Intervals: ${(overview?.reminderIntervals || []).join(', ') || 'None'}`}
          icon={<Clock className="w-5 h-5" />}
          accent="blue"
        />
        <KpiCard
          label="Failed / Dead Letter"
          value={(stats.failed || 0) + (stats.dead_letter || 0)}
          sublabel={`${stats.bouncesAndComplaints || 0} bounce/complaint events`}
          icon={<AlertTriangle className="w-5 h-5" />}
          accent="navy"
        />
      </div>

      <Tabs
        layoutId="notify-admin-tabs"
        activeTab={tab}
        onChange={(id) => setTab(id as any)}
        tabs={[
          { id: 'logs', label: 'Delivery & Bounce Logs', count: (overview?.recentDeliveries || []).length, icon: <Bell className="w-3.5 h-3.5" /> },
          { id: 'announcements', label: 'Targeted Announcements', icon: <Megaphone className="w-3.5 h-3.5" /> },
          { id: 'templates', label: 'Templates & Test Email', icon: <Mail className="w-3.5 h-3.5" /> },
          { id: 'scheduler', label: 'Reminders & Providers', icon: <Clock className="w-3.5 h-3.5" /> },
        ]}
      />

      {/* TAB 1: DELIVERY LOGS */}
      {tab === 'logs' && (
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-[#172B4D]">Delivery Queue, Retries &amp; Bounce Telemetry</h2>
              <p className="text-xs text-slate-500">
                Privacy protection active: recipient addresses are masked and private assessment scores or push subscription secrets are never logged here.
              </p>
            </div>
          </div>

          {(overview?.recentDeliveries || []).length === 0 ? (
            <EmptyState
              icon={<Bell className="w-6 h-6" />}
              title="No queued or completed deliveries yet"
              description="Notifications triggered by enrolments, sessions, materials, assessments, certificates, or tests appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-2.5 pr-4">Event</th>
                    <th className="py-2.5 pr-4">Channel</th>
                    <th className="py-2.5 pr-4">Recipient</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Provider / Attempts</th>
                    <th className="py-2.5 pr-4">Created (GMT)</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(overview?.recentDeliveries || []).map((d: any) => (
                    <tr key={d.id} className="hover:bg-[#F5F8FC]/60">
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-[#172B4D]">{d.eventType.replace(/_/g, ' ')}</p>
                        {d.lastError && <p className="text-[11px] text-red-600 mt-0.5 max-w-xs truncate">{d.lastError}</p>}
                      </td>
                      <td className="py-3 pr-4 uppercase font-mono font-semibold text-[#284898]">{d.channel}</td>
                      <td className="py-3 pr-4 font-mono text-slate-600">{d.recipientMasked}</td>
                      <td className="py-3 pr-4">
                        <StatusLabel status={d.bounceType ? `${d.status} (${d.bounceType})` : d.status} />
                      </td>
                      <td className="py-3 pr-4 text-slate-600">
                        {d.provider} ({d.attemptCount}/{d.maxAttempts})
                      </td>
                      <td className="py-3 pr-4 text-slate-500">{formatAccraDateTime(d.createdAt)}</td>
                      <td className="py-3 text-right">
                        {(d.status === 'failed' || d.status === 'dead_letter') && (
                          <Button size="sm" variant="outline" onClick={() => void handleRetryDelivery(d.id)}>
                            Retry
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB 2: TARGETED ANNOUNCEMENTS */}
      {tab === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="p-6 lg:col-span-6 space-y-4">
            <h2 className="text-base font-bold text-[#172B4D]">Publish Targeted Announcement</h2>
            <form onSubmit={handlePublishAnnouncement} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">Target Role</label>
                  <Select value={annTargetRole} onChange={(e) => setAnnTargetRole(e.target.value)}>
                    <option value="ALL">All Active Portal Users</option>
                    <option value="STAFF">Staff / Trainees</option>
                    <option value="TRAINER">Trainers / Instructors</option>
                    <option value="TRAINING_ADMIN">Training Administrators</option>
                    <option value="MANAGEMENT">Executive Management</option>
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">Department Filter (Optional)</label>
                  <Select value={annTargetDept} onChange={(e) => setAnnTargetDept(e.target.value)}>
                    <option value="">All Departments</option>
                    {departments.map((d: any) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">Priority</label>
                  <Select value={annPriority} onChange={(e) => setAnnPriority(e.target.value as any)}>
                    <option value="normal">Normal</option>
                    <option value="high">High Priority</option>
                    <option value="urgent">Urgent Notice</option>
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">Schedule Send (Optional)</label>
                  <Input type="datetime-local" value={annScheduledFor} onChange={(e) => setAnnScheduledFor(e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">Expiry Date (Optional)</label>
                  <Input type="datetime-local" value={annExpiresAt} onChange={(e) => setAnnExpiresAt(e.target.value)} />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B4D] mb-1">Announcement Title *</label>
                <Input required value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="e.g. Mandatory Q4 Ramp Safety Refresher Notice" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B4D] mb-1">Announcement Message *</label>
                <Textarea required rows={4} value={annMessage} onChange={(e) => setAnnMessage(e.target.value)} />
              </div>

              <div className="p-3.5 rounded-xl bg-[#F5F8FC] border border-slate-200 flex flex-wrap items-center gap-4 text-xs">
                <span className="font-bold text-[#172B4D]">Delivery Channels:</span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={chInApp} onChange={(e) => setChInApp(e.target.checked)} />
                  <span>In-App Centre</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={chEmail} onChange={(e) => setChEmail(e.target.checked)} />
                  <span>Email</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={chPush} onChange={(e) => setChPush(e.target.checked)} />
                  <span>Web Push (Privacy-safe)</span>
                </label>
              </div>

              <Button type="submit" loading={publishingAnn}>
                <Megaphone className="w-4 h-4" />
                <span>{annScheduledFor ? 'Schedule Announcement' : 'Publish Announcement Now'}</span>
              </Button>
            </form>
          </Card>

          <Card className="p-6 lg:col-span-6 space-y-4">
            <h2 className="text-base font-bold text-[#172B4D]">Announcement History &amp; Scheduled Queue</h2>
            {(overview?.scheduledAnnouncements || []).length === 0 ? (
              <p className="text-xs text-slate-500">No targeted announcements dispatched through the server engine yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {(overview?.scheduledAnnouncements || []).map((a: any) => (
                  <div key={a.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-[#172B4D]">{a.title}</p>
                      <p className="text-slate-500 mt-0.5">
                        Audience: {a.targetRole || 'ALL'} {a.targetDepartment ? `· ${a.targetDepartment}` : ''} · Priority: {a.priority}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">Scheduled: {formatAccraDateTime(a.scheduledFor)}</p>
                    </div>
                    <StatusLabel status={a.status} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: TEMPLATES & TEST EMAIL */}
      {tab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="p-6 lg:col-span-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#172B4D]">Email &amp; Privacy-Safe Push Template Editor</h2>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">Notification Event Type</label>
              <Select value={selectedEventType} onChange={(e) => setSelectedEventType(e.target.value)}>
                {(overview?.templates || []).map((t: any) => (
                  <option key={t.eventType} value={t.eventType}>
                    {t.label} ({t.eventType})
                  </option>
                ))}
              </Select>
            </div>

            <form onSubmit={handleSaveTemplate} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#172B4D] mb-1">Email Subject</label>
                <Input required value={tplDraft.emailSubject} onChange={(e) => setTplDraft((p) => ({ ...p, emailSubject: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#172B4D] mb-1">Email Banner Heading</label>
                <Input required value={tplDraft.emailHeading} onChange={(e) => setTplDraft((p) => ({ ...p, emailHeading: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                  Email Body (Variables: {'{{recipientName}}'}, {'{{courseTitle}}'}, {'{{sessionTitle}}'}, {'{{startTime}}'})
                </label>
                <Textarea required rows={4} value={tplDraft.emailBody} onChange={(e) => setTplDraft((p) => ({ ...p, emailBody: e.target.value }))} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">CTA Button Label</label>
                  <Input required value={tplDraft.ctaLabel} onChange={(e) => setTplDraft((p) => ({ ...p, ctaLabel: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">Lock-Screen Push Title</label>
                  <Input required value={tplDraft.pushTitle} onChange={(e) => setTplDraft((p) => ({ ...p, pushTitle: e.target.value }))} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#172B4D] mb-1">Privacy-Safe Lock-Screen Push Message</label>
                <Input required value={tplDraft.pushPrivacyBody} onChange={(e) => setTplDraft((p) => ({ ...p, pushPrivacyBody: e.target.value }))} />
              </div>
              <div className="flex flex-wrap gap-2.5 pt-2">
                <Button type="submit" loading={savingTpl}>
                  Save Template
                </Button>
                <Button type="button" variant="outline" onClick={() => void loadPreview()}>
                  <Eye className="w-4 h-4" />
                  <span>Preview Branded HTML</span>
                </Button>
              </div>
            </form>

            {/* Test email sender */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <p className="text-xs font-bold text-[#172B4D]">Send Verification Test Email</p>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  type="email"
                  value={testEmailAddr}
                  onChange={(e) => setTestEmailAddr(e.target.value)}
                  placeholder="recipient@avianceghana.com"
                  className="flex-1"
                />
                <Button type="button" variant="outline" loading={sendingTestEmail} onClick={() => void handleSendTestEmail()}>
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Test Email</span>
                </Button>
              </div>
              {provider.activeProvider === 'unconfigured' && !gmailAccessToken && (
                <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                  <span>No RESEND_API_KEY/SMTP_HOST configured. Connect Gmail Sender for activation and test emails:</span>
                  <Button size="sm" variant="outline" onClick={() => void handleConnectGmailSender()}>
                    Connect Gmail Sender
                  </Button>
                </div>
              )}
              {gmailSenderEmail && (
                <p className="text-[11px] text-[#5E9328] font-semibold">
                  Delegated Gmail Sender active: {gmailSenderEmail}
                </p>
              )}
            </div>
          </Card>

          <Card className="p-6 lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#172B4D]">Live Branded HTML Email Preview</h2>
              <Button size="sm" variant="outline" onClick={() => void loadPreview()}>
                Refresh Preview
              </Button>
            </div>
            {previewHtml ? (
              <iframe
                title="Aviance Email Template Preview"
                srcDoc={previewHtml}
                sandbox=""
                className="w-full h-[540px] rounded-xl border border-slate-200 bg-[#F5F8FC]"
              />
            ) : (
              <div className="h-[360px] rounded-xl border border-dashed border-slate-300 flex flex-col items-center justify-center text-center p-6 text-xs text-slate-500">
                <Mail className="w-8 h-8 text-[#284898] mb-2" />
                <p className="font-semibold text-[#172B4D]">Click "Preview Branded HTML" to inspect the responsive Aviance Ghana template.</p>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 4: REMINDER SCHEDULER & PROVIDERS */}
      {tab === 'scheduler' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="p-6 lg:col-span-5 space-y-5">
            <div>
              <h2 className="text-base font-bold text-[#172B4D]">Infrastructure &amp; Transport Health</h2>
              <p className="text-xs text-slate-500 mt-1">Server-side durable queue running independently of browser sessions.</p>
            </div>
            <dl className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F5F8FC] flex items-center justify-between">
                <dt className="font-semibold text-slate-600">Web Push VAPID Signing</dt>
                <dd className="font-bold text-[#5E9328]">{overview?.vapidConfigured ? 'Configured & Active' : 'Pending'}</dd>
              </div>
              <div className="p-3 rounded-xl bg-[#F5F8FC] flex items-center justify-between">
                <dt className="font-semibold text-slate-600">Transactional Email Provider</dt>
                <dd className="font-bold uppercase text-[#172B4D]">
                  {provider.activeProvider === 'unconfigured' ? 'Not Configured (Set RESEND/SMTP)' : provider.activeProvider}
                </dd>
              </div>
              <div className="p-3 rounded-xl bg-[#F5F8FC] flex items-center justify-between">
                <dt className="font-semibold text-slate-600">Sender Identity</dt>
                <dd className="font-mono text-[#284898] truncate max-w-[220px]">{provider.fromEmail}</dd>
              </div>
            </dl>

            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#172B4D]">Automated Training Reminder Intervals</h3>
                <ShieldCheck className="w-4 h-4 text-[#284898]" />
              </div>
              <p className="text-xs text-slate-500">
                Sessions scheduled in Africa/Accra trigger automatic email &amp; push reminders at enabled intervals. Cancelled sessions suppress pending reminders.
              </p>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                {[
                  { code: '7d', label: '7 Days Before' },
                  { code: '3d', label: '3 Days Before' },
                  { code: '1d', label: '24 Hours Before' },
                  { code: '2h', label: '2 Hours Before' },
                ].map((opt) => (
                  <label
                    key={opt.code}
                    className="p-3 rounded-xl border border-slate-200 flex items-center gap-2 cursor-pointer hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={intervalsDraft.includes(opt.code)}
                      onChange={() => toggleInterval(opt.code)}
                      disabled={user?.role !== 'SUPER_ADMIN'}
                    />
                    <span className="font-semibold text-[#172B4D]">{opt.label}</span>
                  </label>
                ))}
              </div>
              {user?.role === 'SUPER_ADMIN' ? (
                <Button size="sm" loading={savingIntervals} onClick={() => void saveReminderIntervals()}>
                  Save Reminder Schedule
                </Button>
              ) : (
                <p className="text-[11px] text-slate-400">Only Super Administrators may change global reminder intervals.</p>
              )}
            </div>
          </Card>

          <Card className="p-6 lg:col-span-7 space-y-4">
            <h2 className="text-base font-bold text-[#172B4D]">Upcoming Scheduled Training Reminders Queue</h2>
            {(overview?.scheduledReminders || []).length === 0 ? (
              <EmptyState
                icon={<Clock className="w-6 h-6" />}
                title="No pending session reminders"
                description="When future training sessions are scheduled on the Training Calendar, reminders are queued automatically."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {(overview?.scheduledReminders || []).map((r: any) => (
                  <div key={r.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-bold text-[#172B4D]">
                        {r.sessionTitle} ({r.intervalCode.toUpperCase()} reminder)
                      </p>
                      <p className="text-slate-500 mt-0.5">
                        {r.courseTitle} · Session starts {formatAccraDateTime(r.startTime)}
                      </p>
                      <p className="text-[11px] text-[#284898] mt-0.5">
                        Scheduled trigger: {formatAccraDateTime(r.triggerAt)}
                      </p>
                    </div>
                    <StatusLabel status={r.status} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
