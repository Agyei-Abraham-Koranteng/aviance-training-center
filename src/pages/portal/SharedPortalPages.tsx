import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar as CalendarIcon,
  Bell,
  ShieldAlert,
  ShieldCheck,
  Plus,
  Clock,
  MapPin,
  Megaphone,
  Check,
  CheckCircle2,
  Edit3,
  XCircle,
  Settings,
  Camera,
  Trash2,
  Upload,
  ArrowUpRight,
  GraduationCap,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch, formatAccraDateTime } from '../../lib/api.ts';
import { NotificationsAndPreferencesPage } from './NotificationsAndPreferencesPage.tsx';
import {
  Button,
  Card,
  EmptyState,
  Input,
  ModalDialog,
  PageHeader,
  Select,
  StatusLabel,
  Tabs,
  Textarea,
  UnsavedChangesBanner,
  UserAvatar,
} from '../../components/ui/Primitives.tsx';

export const TrainingCalendarPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<'monthly' | 'weekly' | 'daily'>('monthly');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [createOpen, setCreateOpen] = useState(false);

  const [courseId, setCourseId] = useState('');
  const [sessionTitle, setSessionTitle] = useState('');
  const [trainerId, setTrainerId] = useState('');
  const [venueId, setVenueId] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [editingSession, setEditingSession] = useState<any | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTrainerId, setEditTrainerId] = useState('');
  const [editVenueId, setEditVenueId] = useState('');
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');
  const [editStatus, setEditStatus] = useState<'scheduled' | 'cancelled'>('scheduled');
  const [editNotes, setEditNotes] = useState('');
  const [updating, setUpdating] = useState(false);

  const canSchedule = user?.role === 'SUPER_ADMIN' || user?.role === 'TRAINING_ADMIN';

  const { data: sessions = [] } = useQuery<any[]>({
    queryKey: ['portal-sessions'],
    queryFn: () => apiFetch('/api/admin/sessions'),
  });

  const { data: courses = [] } = useQuery<any[]>({
    queryKey: ['admin-courses-list'],
    queryFn: () => apiFetch('/api/admin/courses'),
    enabled: canSchedule,
  });

  const { data: options } = useQuery<any>({
    queryKey: ['catalog-options'],
    queryFn: () => apiFetch('/api/admin/meta/catalog-options'),
    enabled: canSchedule,
  });

  const filteredSessions = useMemo(() => {
    const base = new Date(`${selectedDate}T00:00:00Z`);
    return sessions.filter((s) => {
      const sDate = new Date(s.startTime);
      if (viewMode === 'daily') {
        return sDate.toISOString().split('T')[0] === selectedDate;
      }
      if (viewMode === 'weekly') {
        const diffDays = Math.abs((sDate.getTime() - base.getTime()) / (1000 * 60 * 60 * 24));
        return diffDays <= 7;
      }
      return sDate.getUTCFullYear() === base.getUTCFullYear() && sDate.getUTCMonth() === base.getUTCMonth();
    });
  }, [sessions, selectedDate, viewMode]);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/admin/sessions', {
        method: 'POST',
        body: JSON.stringify({
          courseId,
          sessionTitle,
          trainerId: trainerId || null,
          venueId: venueId || null,
          startTime,
          endTime,
          notes,
        }),
      });
      toast.success('Training session scheduled (Africa/Accra).');
      setCreateOpen(false);
      setSessionTitle('');
      setNotes('');
      queryClient.invalidateQueries({ queryKey: ['portal-sessions'] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to schedule session.');
    } finally {
      setSaving(false);
    }
  };

  const toDatetimeLocal = (iso: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 16);
  };

  const openEditSession = (session: any) => {
    setEditingSession(session);
    setEditTitle(session.sessionTitle || '');
    setEditTrainerId(session.trainerUid || '');
    setEditVenueId(session.venueId || '');
    setEditStartTime(toDatetimeLocal(session.startTime));
    setEditEndTime(toDatetimeLocal(session.endTime));
    setEditStatus(session.status === 'cancelled' ? 'cancelled' : 'scheduled');
    setEditNotes(session.notes || '');
  };

  const handleUpdateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSession) return;
    setUpdating(true);
    try {
      await apiFetch(`/api/admin/sessions/${encodeURIComponent(editingSession.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          sessionTitle: editTitle,
          trainerId: editTrainerId,
          venueId: editVenueId,
          startTime: editStartTime,
          endTime: editEndTime,
          status: editStatus,
          notes: editNotes,
        }),
      });
      toast.success(
        editStatus === 'cancelled'
          ? 'Session cancelled and enrolled participants notified.'
          : 'Session updated and notifications queued.'
      );
      setEditingSession(null);
      queryClient.invalidateQueries({ queryKey: ['portal-sessions'] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to update session.');
    } finally {
      setUpdating(false);
    }
  };

  const handleQuickCancel = async (session: any) => {
    try {
      await apiFetch(`/api/admin/sessions/${encodeURIComponent(session.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'cancelled' }),
      });
      toast.success(`"${session.sessionTitle}" cancelled and reminders cleared.`);
      queryClient.invalidateQueries({ queryKey: ['portal-sessions'] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to cancel session.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Schedule Operations"
        title="Training Calendar"
        description="All session times displayed in Africa/Accra (GMT)"
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Tabs
              layoutId="calendar-view-tabs"
              activeTab={viewMode}
              onChange={(id) => setViewMode(id as any)}
              tabs={[
                { id: 'monthly', label: 'Monthly' },
                { id: 'weekly', label: 'Weekly' },
                { id: 'daily', label: 'Daily' },
              ]}
            />
            <Input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-auto text-xs"
              aria-label="Filter reference date"
            />
            {canSchedule && (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="w-4 h-4" />
                <span>Schedule Session</span>
              </Button>
            )}
          </div>
        }
      />

      <Card className="overflow-hidden">
        {filteredSessions.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<CalendarIcon className="w-6 h-6" />}
              title={`No sessions in this ${viewMode} window`}
              description="Adjust the date or view mode to inspect other scheduled training sessions."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredSessions.map((s) => (
              <div key={s.id} className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#F5F8FC]/60 transition-colors">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2.5 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-[var(--aviance-blue)]">{s.courseCode}</span>
                    <span>·</span>
                    <span>{s.courseTitle}</span>
                  </div>
                  <h2 className="text-base font-bold text-[var(--aviance-navy)]">{s.sessionTitle}</h2>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[var(--aviance-cyan)]" />
                      {formatAccraDateTime(s.startTime)} – {formatAccraDateTime(s.endTime)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[var(--aviance-blue)]" />
                      {s.venueName || 'Venue TBD'}
                    </span>
                    {s.trainerName && <span className="font-medium">Instructor: {s.trainerName}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <StatusLabel status={s.status} />
                  {canSchedule && (
                    <>
                      <Button variant="outline" size="sm" onClick={() => openEditSession(s)}>
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Reschedule</span>
                      </Button>
                      {s.status !== 'cancelled' && (
                        <Button variant="ghost" size="sm" onClick={() => handleQuickCancel(s)} title="Cancel session">
                          <XCircle className="w-3.5 h-3.5 text-red-600" />
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <ModalDialog open={createOpen} onClose={() => setCreateOpen(false)} title="Schedule Training Session" subtitle="Automatic trainer & venue double-booking protection active">
        <form onSubmit={handleSchedule} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Course *</label>
            <Select required value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              <option value="">Select course...</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.title}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Session Title *</label>
            <Input required value={sessionTitle} onChange={(e) => setSessionTitle(e.target.value)} placeholder="e.g. Cohort A — Day 1 Safety Briefing" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Venue</label>
              <Select value={venueId} onChange={(e) => setVenueId(e.target.value)}>
                <option value="">Select room/venue...</option>
                {(options?.venues || []).map((v: any) => (
                  <option key={v.id} value={v.id}>
                    {v.name} (Cap: {v.capacity})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Assigned Trainer</label>
              <Select value={trainerId} onChange={(e) => setTrainerId(e.target.value)}>
                <option value="">Select trainer...</option>
                {(options?.trainers || []).map((t: any) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Start Time (GMT) *</label>
              <Input required type="datetime-local" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">End Time (GMT) *</label>
              <Input required type="datetime-local" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Session Notes</label>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Schedule Session</Button>
          </div>
        </form>
      </ModalDialog>
      <ModalDialog
        open={Boolean(editingSession)}
        onClose={() => setEditingSession(null)}
        title="Reschedule or Update Session"
        subtitle="Participants and trainer receive automatic schedule updates and reminder adjustments"
      >
        <form onSubmit={handleUpdateSession} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Session Title *</label>
            <Input required value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Venue</label>
              <Select value={editVenueId} onChange={(e) => setEditVenueId(e.target.value)}>
                <option value="">Venue TBD</option>
                {(options?.venues || []).map((v: any) => (
                  <option key={v.id} value={v.id}>
                    {v.name} (Cap: {v.capacity})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Assigned Trainer</label>
              <Select value={editTrainerId} onChange={(e) => setEditTrainerId(e.target.value)}>
                <option value="">Unassigned</option>
                {(options?.trainers || []).map((t: any) => (
                  <option key={t.uid || t.id} value={t.uid || t.id}>
                    {t.fullName}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Start Time (GMT) *</label>
              <Input required type="datetime-local" value={editStartTime} onChange={(e) => setEditStartTime(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">End Time (GMT) *</label>
              <Input required type="datetime-local" value={editEndTime} onChange={(e) => setEditEndTime(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Session Status</label>
              <Select value={editStatus} onChange={(e) => setEditStatus(e.target.value as any)}>
                <option value="scheduled">Scheduled</option>
                <option value="cancelled">Cancelled (Suppresses Reminders)</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Notes</label>
              <Input value={editNotes} onChange={(e) => setEditNotes(e.target.value)} placeholder="Updated joining instructions" />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => setEditingSession(null)}>Close</Button>
            <Button type="submit" loading={updating}>Save &amp; Notify Participants</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};

export const NotificationsPage: React.FC = () => <NotificationsAndPreferencesPage defaultTab="inbox" />;

const _LegacyNotificationsPage: React.FC = () => {
  const { user, refreshProfile } = useAuth();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [sending, setSending] = useState(false);

  const canBroadcast = user?.role === 'SUPER_ADMIN' || user?.role === 'TRAINING_ADMIN';

  const { data: rows = [], refetch } = useQuery<any[]>({
    queryKey: ['all-notifications'],
    queryFn: () => apiFetch('/api/notifications'),
  });

  const visibleRows = filter === 'unread' ? rows.filter((r) => !r.isRead) : rows;

  const markRead = async (id: number) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    refetch();
    refreshProfile();
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await apiFetch<{ sentCount: number }>('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({ title, message, targetRole: targetRole || undefined }),
      });
      toast.success(`Announcement sent to ${res.sentCount} users.`);
      setAnnounceOpen(false);
      setTitle('');
      setMessage('');
      queryClient.invalidateQueries({ queryKey: ['all-notifications'] });
    } catch (err: any) {
      toast.error(err.message || 'Broadcast failed.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Communications"
        title="Notification Centre"
        description="Course assignments, schedule updates, results, and announcements"
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Tabs
              layoutId="notif-filter-tabs"
              activeTab={filter}
              onChange={(id) => setFilter(id as any)}
              tabs={[
                { id: 'all', label: 'All', count: rows.length },
                { id: 'unread', label: 'Unread', count: rows.filter((r) => !r.isRead).length },
              ]}
            />
            {canBroadcast && (
              <Button size="sm" onClick={() => setAnnounceOpen(true)}>
                <Megaphone className="w-4 h-4" />
                <span>Broadcast Announcement</span>
              </Button>
            )}
          </div>
        }
      />

      <Card className="divide-y divide-slate-100">
        {visibleRows.length === 0 ? (
          <div className="p-10">
            <EmptyState
              icon={<Bell className="w-6 h-6" />}
              title="You are all caught up"
              description="Training notifications and announcements will appear here."
            />
          </div>
        ) : (
          visibleRows.map((n) => (
            <div key={n.id} className={`p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${n.isRead ? 'bg-white' : 'bg-[#F5F8FC]'}`}>
              <div className="space-y-1">
                <p className="text-xs text-slate-500 uppercase tracking-wide">
                  {n.eventType.replace(/_/g, ' ')} · {formatAccraDateTime(n.createdAt)}
                </p>
                <h2 className="text-sm font-bold text-[var(--aviance-navy)]">{n.title}</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{n.message}</p>
              </div>
              {!n.isRead && (
                <Button variant="outline" size="sm" onClick={() => markRead(n.id)}>
                  <Check className="w-3.5 h-3.5" />
                  <span>Mark Read</span>
                </Button>
              )}
            </div>
          ))
        )}
      </Card>

      <ModalDialog open={announceOpen} onClose={() => setAnnounceOpen(false)} title="Broadcast Administrative Announcement">
        <form onSubmit={handleBroadcast} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Target Audience</label>
            <Select value={targetRole} onChange={(e) => setTargetRole(e.target.value)}>
              <option value="">All Active Portal Users</option>
              <option value="STAFF">Staff / Trainees Only</option>
              <option value="TRAINER">Trainers / Instructors Only</option>
              <option value="MANAGEMENT">Executive Management Only</option>
            </Select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Announcement Title *</label>
            <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Message *</label>
            <Textarea required rows={4} value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setAnnounceOpen(false)}>Cancel</Button>
            <Button type="submit" loading={sending}>Send Announcement</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};

const ALLOWED_AVATAR_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

async function processProfilePictureFile(
  file: File
): Promise<{ fileName: string; mimeType: string; base64Data: string }> {
  if (!ALLOWED_AVATAR_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Please choose a JPG, PNG, or WEBP image file.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Selected image must be under 10 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to read the selected image.'));
      el.src = objectUrl;
    });

    const targetSize = 512;
    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas image processing unavailable.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetSize, targetSize);

    const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
    const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));
    ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    return {
      fileName: 'profile-avatar.jpg',
      mimeType: 'image/jpeg',
      base64Data: dataUrl,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const ProfilePage: React.FC = () => {
  const { user, sessionTimeoutMinutes, refreshProfile } = useAuth();
  const [phone, setPhone] = useState(user?.phone || '');
  const [emergencyContact, setEmergencyContact] = useState(user?.emergencyContact || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user) {
      setPhone(user.phone || '');
      setEmergencyContact(user.emergencyContact || '');
      setBio(user.bio || '');
    }
  }, [user]);

  if (!user) return null;

  const isDirty =
    phone !== (user.phone || '') ||
    emergencyContact !== (user.emergencyContact || '') ||
    bio !== (user.bio || '');

  const handleAvatarUpload = async (file: File) => {
    setUploadingAvatar(true);
    try {
      const processed = await processProfilePictureFile(file);
      const uploaded = await apiFetch<{ url: string; sizeLabel: string }>('/api/profile/avatar', {
        method: 'POST',
        body: JSON.stringify(processed),
      });
      await apiFetch('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ avatarUrl: uploaded.url }),
      });
      await refreshProfile();
      toast.success('Profile picture updated.');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to upload profile picture.');
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    try {
      await apiFetch('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ avatarUrl: null }),
      });
      await refreshProfile();
      toast.success('Profile picture removed.');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to remove profile picture.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          phone: phone.trim() || null,
          emergencyContact: emergencyContact.trim() || null,
          bio: bio.trim() || null,
        }),
      });
      await refreshProfile();
      toast.success('Profile details saved.');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const roleDisplay = user.role.replace(/_/g, ' ');
  const officialFields = [
    { label: 'Full Name', value: user.fullName },
    { label: 'Corporate Email', value: user.email },
    { label: 'Assigned Role', value: roleDisplay },
    { label: 'Department', value: user.departmentName || 'Corporate Operations' },
    { label: 'Operational Station', value: user.station || 'Accra' },
    { label: 'Job Title', value: user.jobTitle || 'Aviation Personnel' },
    ...(user.employeeCode ? [{ label: 'Employee ID', value: user.employeeCode, mono: true }] : []),
    ...(user.trainerCode ? [{ label: 'Trainer Code', value: user.trainerCode, mono: true }] : []),
  ];

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        eyebrow="Account Settings"
        title="My Profile"
        description="Manage your profile photograph, contact information, and portal security settings"
      />

      {/* Executive Profile Header & Photo Uploader */}
      <Card className="p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void handleAvatarUpload(dropped);
              }}
              className={`relative group shrink-0 w-fit rounded-2xl transition-all ${
                dragOver ? 'ring-2 ring-[var(--aviance-cyan)] ring-offset-2' : ''
              }`}
            >
              <UserAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="xl" />
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Upload profile picture"
                className="absolute -bottom-2 -right-2 h-9 w-9 rounded-xl bg-[var(--aviance-blue)] text-white border-2 border-white shadow-md flex items-center justify-center hover:bg-[#1e3778] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Camera className="w-4 h-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const selected = e.target.files?.[0];
                  if (selected) void handleAvatarUpload(selected);
                }}
              />
            </div>

            <div className="min-w-0 space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-bold font-display text-[var(--aviance-navy)] truncate">
                {user.fullName}
              </h2>
              <p className="text-sm text-slate-600 truncate">{user.email}</p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 pt-0.5">
                <span className="font-semibold text-[var(--aviance-blue)]">{roleDisplay}</span>
                <span aria-hidden="true">·</span>
                <span>{user.departmentName || 'Corporate'}</span>
                <span aria-hidden="true">·</span>
                <span>{user.station || 'Accra'} Station</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{user.status || 'active'}</span>
              </div>
              <p className="text-[11px] text-slate-400 pt-1">
                JPG, PNG, or WEBP up to 10 MB · Drag &amp; drop onto the portrait or choose a file
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="w-4 h-4" />
              <span>{user.avatarUrl ? 'Change Photo' : 'Upload Photo'}</span>
            </Button>
            {user.avatarUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={uploadingAvatar}
                onClick={handleRemoveAvatar}
                className="text-red-600 hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="w-4 h-4" />
                <span>Remove</span>
              </Button>
            )}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Official Directory Details & Editable Contact Info */}
        <Card className="lg:col-span-7 p-6 sm:p-7 space-y-6">
          <div>
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-bold font-display text-[var(--aviance-navy)]">
                Employment &amp; Contact Information
              </h3>
              <span className="text-[11px] text-slate-400">HR fields managed by Admin</span>
            </div>

            <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 py-4 border-y border-slate-100 text-xs">
              {officialFields.map((field) => (
                <div key={field.label}>
                  <dt className="text-slate-500">{field.label}</dt>
                  <dd
                    className={`mt-1 text-sm font-semibold text-[var(--aviance-navy)] break-words ${
                      field.mono ? 'font-mono tabular-nums text-[var(--aviance-blue)]' : ''
                    }`}
                  >
                    {field.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <UnsavedChangesBanner visible={isDirty} message="You have unsaved profile changes." />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="profile-phone" className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1.5">
                  Telephone Number
                </label>
                <Input
                  id="profile-phone"
                  type="tel"
                  inputMode="tel"
                  maxLength={40}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+233 24 000 0000"
                />
              </div>
              <div>
                <label htmlFor="profile-emergency" className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1.5">
                  Emergency Contact
                </label>
                <Input
                  id="profile-emergency"
                  maxLength={160}
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder="Full name & phone number"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="profile-bio" className="block text-xs font-semibold text-[var(--aviance-navy)]">
                  {user.trainerId ? 'Instructor Bio & Specializations' : 'Professional Summary'}
                </label>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">{bio.length}/1000</span>
              </div>
              <Textarea
                id="profile-bio"
                rows={4}
                maxLength={1000}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Aviation training focus, certifications, or operational role summary"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              {isDirty && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setPhone(user.phone || '');
                    setEmergencyContact(user.emergencyContact || '');
                    setBio(user.bio || '');
                  }}
                >
                  Discard
                </Button>
              )}
              <Button type="submit" size="md" loading={saving}>
                Save Profile Changes
              </Button>
            </div>
          </form>
        </Card>

        {/* Right: Google SSO Account Security & Notification Preferences */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[var(--aviance-blue)] shrink-0" />
              <h3 className="text-base font-bold font-display text-[var(--aviance-navy)]">
                Authentication &amp; Session Security
              </h3>
            </div>

            <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
              <div className="flex items-start gap-2.5 py-2 border-b border-slate-100">
                <CheckCircle2 className="w-4 h-4 text-[#3c6a10] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[var(--aviance-navy)]">Google Single Sign-On Active</p>
                  <p className="text-slate-500 mt-0.5 break-all">Verified identity: {user.email}</p>
                </div>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-500">Idle Session Lock</span>
                <span className="font-mono font-semibold tabular-nums text-[var(--aviance-navy)]">
                  {sessionTimeoutMinutes} min
                </span>
              </div>

              <p className="text-slate-500">
                Portal authentication is protected by Google SSO. Manage your password, recovery phone, and 2-Step Verification directly in your Google Account.
              </p>
            </div>

            <a
              href="https://myaccount.google.com/security"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full h-10 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[var(--aviance-navy)] transition-colors"
            >
              <span>Manage Google Account Security</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
            </a>
          </Card>

          <Card className="p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <Bell className="w-5 h-5 text-[var(--aviance-cyan)] shrink-0" />
              <h3 className="text-base font-bold font-display text-[var(--aviance-navy)]">
                Alerts &amp; Quick Access
              </h3>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Configure push notifications on your devices, email alerts, or inspect your official training records.
            </p>
            <div className="space-y-2 pt-1">
              <Link
                to="/portal/preferences"
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[var(--aviance-bg)] border border-slate-200/80 text-xs font-semibold text-[var(--aviance-blue)] hover:border-[var(--aviance-cyan)] transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Settings className="w-3.5 h-3.5" />
                  <span>Email &amp; Push Notification Preferences</span>
                </span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                to="/portal/notifications"
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white border border-slate-200/80 text-xs font-semibold text-[var(--aviance-navy)] hover:border-[var(--aviance-cyan)] transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Bell className="w-3.5 h-3.5 text-[var(--aviance-cyan)]" />
                  <span>Open Notification Centre</span>
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
              </Link>
              {user.role === 'STAFF' && (
                <Link
                  to="/portal/passport"
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white border border-slate-200/80 text-xs font-semibold text-[var(--aviance-navy)] hover:border-[var(--aviance-cyan)] transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <GraduationCap className="w-3.5 h-3.5 text-[var(--aviance-blue)]" />
                    <span>My Employee Training Passport</span>
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export const AccessDeniedPage: React.FC = () => (
  <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
    <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mb-4">
      <ShieldAlert className="w-6 h-6" />
    </div>
    <h1 className="text-2xl font-bold font-display text-[var(--aviance-navy)]">403 — Access Denied</h1>
    <p className="mt-2 text-sm text-slate-600 max-w-md">
      Your assigned role does not authorize access to this workspace or administrative record.
    </p>
    <Link to="/portal" className="mt-6 px-5 py-2.5 rounded-xl bg-[var(--aviance-blue)] text-white text-sm font-semibold">
      Return to My Dashboard
    </Link>
  </div>
);

export const NotFoundPage: React.FC = () => (
  <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
    <p className="font-mono text-sm font-semibold text-[var(--aviance-cyan)]">404</p>
    <h1 className="mt-1 text-2xl font-bold font-display text-[var(--aviance-navy)]">Page Not Found</h1>
    <p className="mt-2 text-sm text-slate-600 max-w-md">
      The page you requested could not be located on the Aviance Ghana portal.
    </p>
    <Link to="/" className="mt-6 px-5 py-2.5 rounded-xl bg-[var(--aviance-blue)] text-white text-sm font-semibold">
      Go to Homepage
    </Link>
  </div>
);
