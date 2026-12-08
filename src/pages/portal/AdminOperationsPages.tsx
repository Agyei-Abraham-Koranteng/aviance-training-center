import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  UserPlus,
  Upload,
  Copy,
  Plus,
  Award,
  Download,
  Users,
  BookOpen,
  Shield,
  Wallet,
  CheckCircle2,
  FileText,
  Calendar,
  Send,
  AlertTriangle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext.tsx';
import { ApiError, apiFetch, formatAccraDate, formatAccraDateTime, generateCertificatePdf } from '../../lib/api.ts';
import {
  Button,
  Card,
  Drawer,
  Input,
  ModalDialog,
  PageHeader,
  Select,
  SkeletonBlock,
  StatusLabel,
  Textarea,
} from '../../components/ui/Primitives.tsx';
import { DataTable, DataTableColumn } from '../../components/ui/DataTable.tsx';
import { KpiCard, StaffCourseProgressChart } from '../../components/ui/ChartsAndKpis.tsx';

export const AdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const { data, isLoading } = useQuery<any>({
    queryKey: ['admin-overview'],
    queryFn: () => apiFetch('/api/admin/overview'),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonBlock className="h-20" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <SkeletonBlock key={i} className="h-32" />)}
        </div>
        <SkeletonBlock className="h-72" />
      </div>
    );
  }

  const counts = data?.counts || {};
  const logs = data?.recentLogs || [];
  const completionPct =
    Number(counts.enrolments || 0) > 0
      ? Math.round((Number(counts.completedEnrolments || 0) / Number(counts.enrolments)) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={user?.role === 'SUPER_ADMIN' ? 'Super Administrator Control Centre' : 'Training Administration Workspace'}
        title="Enterprise Operations Overview"
        description="Monitor staff accounts, training cohorts, certificates, and real-time operational governance"
        actions={
          <>
            <Link
              to="/portal/users"
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--aviance-blue)] text-white text-xs font-semibold hover:bg-[#1e3778] transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              <span>Provision Staff / Users</span>
            </Link>
            <Link
              to="/portal/enrolments"
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--aviance-cyan)] text-white text-xs font-semibold hover:bg-[#0094b6] transition-colors"
            >
              <span>Enrol Staff</span>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Registered Accounts"
          value={counts.users || 0}
          sublabel={`${counts.activeUsers || 0} active · ${counts.invitedUsers || 0} invited`}
          icon={<Users className="w-5 h-5" />}
          accent="navy"
        />
        <KpiCard
          label="Training Courses"
          value={counts.courses || 0}
          sublabel={`${counts.publishedCourses || 0} published internally`}
          icon={<BookOpen className="w-5 h-5" />}
          accent="blue"
        />
        <KpiCard
          label="Course Enrolments"
          value={counts.enrolments || 0}
          sublabel={`${counts.completedEnrolments || 0} completed (${completionPct}%)`}
          icon={<CheckCircle2 className="w-5 h-5" />}
          accent="green"
          progressPercent={completionPct}
        />
        <KpiCard
          label="Certificates & Enquiries"
          value={counts.certificates || 0}
          sublabel={`${counts.newEnquiries || 0} new public enquiries`}
          icon={<Award className="w-5 h-5" />}
          accent="cyan"
        />
      </div>

      {/* Quick Operational Shortcuts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Courses & Venues', desc: 'Catalog, rooms & GHS costs', to: '/portal/courses', icon: <BookOpen className="w-4 h-4" /> },
          { label: 'Training Calendar', desc: 'Session scheduling (GMT)', to: '/portal/calendar', icon: <Calendar className="w-4 h-4" /> },
          { label: 'Reports & Analytics', desc: 'Trends & departmental metrics', to: '/portal/reports', icon: <FileText className="w-4 h-4" /> },
          { label: 'Training Costs', desc: 'GHS snapshot accounting', to: '/portal/costs', icon: <Wallet className="w-4 h-4" /> },
        ].map((q) => (
          <Link
            key={q.to}
            to={q.to}
            className="p-4 bg-white border border-slate-200/90 rounded-2xl hover:border-[var(--aviance-cyan)] transition-colors flex items-center gap-3.5"
          >
            <div className="w-9 h-9 rounded-xl bg-[var(--aviance-bg)] text-[var(--aviance-blue)] flex items-center justify-center shrink-0">
              {q.icon}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[var(--aviance-navy)] truncate">{q.label}</p>
              <p className="text-xs text-slate-500 truncate">{q.desc}</p>
            </div>
          </Link>
        ))}
      </div>

      <StaffCourseProgressChart
        title="Department Staff Course Progress"
        currentDepartment={user?.departmentName}
        departments={data?.departments || []}
        entries={data?.departmentCourseProgress || []}
        allowDepartmentSwitch
        emptyActionLabel="Enrol Staff into Courses"
        emptyActionTo="/portal/enrolments"
      />

      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">Recent System Activity</h2>
          {user?.role === 'SUPER_ADMIN' && (
            <Link to="/portal/audit-logs" className="text-xs font-semibold text-[var(--aviance-blue)] hover:underline">
              Full Audit Trail →
            </Link>
          )}
        </div>
        <div className="divide-y divide-slate-100">
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No audit events recorded yet.</p>
          ) : (
            logs.map((l: any) => (
              <div key={l.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-[var(--aviance-blue)]">{l.action}</span>
                  <span className="text-slate-600 ml-2">{l.summary}</span>
                </div>
                <span className="text-slate-400 font-mono shrink-0">{formatAccraDateTime(l.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
};

export const UsersAndStaffPage: React.FC = () => {
  const { user, gmailAccessToken, gmailSenderEmail, connectGmailSender } = useAuth();
  const queryClient = useQueryClient();
  const [roleFilter, setRoleFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [activationResult, setActivationResult] = useState<{
    fullName: string;
    email: string;
    code: string;
    link: string;
    devLink: string;
    sharedUrlLive: boolean;
    useDevLink: boolean;
    token: string;
    emailSent?: boolean;
    emailProvider?: string;
    emailError?: string | null;
  } | null>(null);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [sendingBulkEmails, setSendingBulkEmails] = useState(false);
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<'STAFF' | 'TRAINER' | 'TRAINING_ADMIN' | 'MANAGEMENT' | 'SUPER_ADMIN'>('STAFF');
  const [departmentId, setDepartmentId] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [station, setStation] = useState<'Accra' | 'Kumasi' | 'Tamale'>('Accra');
  const [specialization, setSpecialization] = useState('');
  const [saving, setSaving] = useState(false);

  const [csvText, setCsvText] = useState('fullName,email,employeeCode,jobTitle,station,departmentCode\nKwame Mensah,kwame.mensah@avianceghana.com,AVG-1001,Ramp Agent,Accra,RMP');
  const [csvReport, setCsvReport] = useState<any>(null);

  const handleConnectGmailSender = async () => {
    try {
      const { email: senderEmail } = await connectGmailSender();
      toast.success(`Gmail sender connected: ${senderEmail}`);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to connect a Gmail sender.');
    }
  };

  const sendActivationEmail = (
    payload: { toEmail: string; recipientName: string; activationCode: string; activationUrl: string },
    accessToken: string | null
  ) => apiFetch<{ provider: string }>('/api/admin/users/send-activation-email', {
    method: 'POST',
    headers: accessToken ? { 'X-Gmail-Token': accessToken } : undefined,
    body: JSON.stringify(payload),
  });

  const sendActivationEmailWithFallback = async (
    payload: { toEmail: string; recipientName: string; activationCode: string; activationUrl: string },
    getAccessToken: () => string | null,
    setAccessToken: (token: string) => void
  ) => {
    try {
      return await sendActivationEmail(payload, getAccessToken());
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'EMAIL_PROVIDER_UNCONFIGURED' || getAccessToken()) {
        throw error;
      }

      toast.info('No server email provider is configured. Connect a Gmail sender to continue.');
      const { accessToken, email: senderEmail } = await connectGmailSender();
      setAccessToken(accessToken);
      toast.success(`Gmail sender connected: ${senderEmail}`);
      return sendActivationEmail(payload, accessToken);
    }
  };

  const { data: users = [], isLoading } = useQuery<any[]>({
    queryKey: ['admin-users'],
    queryFn: () => apiFetch('/api/admin/users'),
  });
  const { data: depts = [] } = useQuery<any[]>({
    queryKey: ['admin-departments'],
    queryFn: () => apiFetch('/api/admin/departments'),
  });

  const roleFiltered = useMemo(
    () => users.filter((u) => roleFilter === 'all' || u.role === roleFilter),
    [users, roleFilter]
  );

  const resolveClientActivationUrl = (res: any) => {
    if (res.activationUrl && /^https?:\/\//i.test(res.activationUrl)) {
      return res.activationUrl;
    }
    const origin = window.location.origin.replace(/^https:\/\/ais-dev-/i, 'https://ais-pre-');
    return `${origin}${res.activationLink}`;
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<any>('/api/admin/users', {
        method: 'POST',
        headers: gmailAccessToken ? { 'X-Gmail-Token': gmailAccessToken } : undefined,
        body: JSON.stringify({
          fullName,
          email,
          username,
          role,
          departmentId: departmentId || null,
          employeeCode: employeeCode || undefined,
          jobTitle: jobTitle || undefined,
          station,
          specialization: specialization || undefined,
        }),
      });
      if (res.emailSent) {
        toast.success(`Account provisioned and activation email sent via ${res.provider}.`);
      } else {
        toast.info('Account provisioned. Connect the Super Admin Gmail sender to send the activation email.');
      }
      setCreateOpen(false);
      setActivationResult({
        fullName: res.profile.fullName,
        email: res.profile.email,
        code: res.activationCode,
        link: resolveClientActivationUrl(res),
        devLink: res.devActivationUrl || `${window.location.origin}${res.activationLink}`,
        sharedUrlLive: res.sharedUrlLive ?? true,
        useDevLink: false,
        token: res.activationToken,
        emailSent: Boolean(res.emailSent),
        emailProvider: res.provider,
        emailError: res.emailError,
      });
      setFullName('');
      setEmail('');
      setUsername('');
      setEmployeeCode('');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to provision account.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendActivationEmail = async () => {
    if (!activationResult) return;
    setSendingEmail(true);
    try {
      const chosenUrl = activationResult.useDevLink ? activationResult.devLink : activationResult.link;
      let accessToken = gmailAccessToken;
      const result = await sendActivationEmailWithFallback(
        {
          toEmail: activationResult.email,
          recipientName: activationResult.fullName,
          activationCode: activationResult.code,
          activationUrl: chosenUrl,
        },
        () => accessToken,
        (token) => { accessToken = token; }
      );
      setActivationResult((prev) => (
        prev ? { ...prev, emailSent: true, emailProvider: result.provider } : null
      ));
      toast.success(`Activation code and link sent to ${activationResult.email}.`);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to send activation email.');
    } finally {
      setSendingEmail(false);
    }
  };

  const handleToggleStatus = async (target: any) => {
    const nextStatus = target.status === 'suspended' ? 'active' : 'suspended';
    try {
      await apiFetch(`/api/admin/users/${target.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      toast.success(`Account ${nextStatus}.`);
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    } catch (err: any) {
      toast.error(err.message || 'Status update failed.');
    }
  };

  const handleReinvite = async (target: any) => {
    try {
      const res = await apiFetch<any>('/api/admin/users/reinvite', {
        method: 'POST',
        headers: gmailAccessToken ? { 'X-Gmail-Token': gmailAccessToken } : undefined,
        body: JSON.stringify({ userId: target.id }),
      });
      setActivationResult({
        fullName: res.recipientName || target.fullName,
        email: res.recipientEmail || target.email,
        code: res.activationCode,
        link: resolveClientActivationUrl(res),
        devLink: res.devActivationUrl || `${window.location.origin}${res.activationLink}`,
        sharedUrlLive: res.sharedUrlLive ?? true,
        useDevLink: false,
        token: res.activationToken,
        emailSent: Boolean(res.emailSent),
        emailProvider: res.provider,
        emailError: res.emailError,
      });
    } catch (err: any) {
      toast.error(err.message || 'Unable to issue activation link.');
    }
  };

  const handleSendBulkActivationEmails = async () => {
    if (!csvReport?.created?.length) return;
    setSendingBulkEmails(true);
    try {
      let sent = 0;
      let accessToken = gmailAccessToken;
      for (const item of csvReport.created) {
        await sendActivationEmailWithFallback(
          {
            toEmail: item.email,
            recipientName: item.fullName || item.email,
            activationCode: item.activationCode,
            activationUrl: resolveClientActivationUrl(item),
          },
          () => accessToken,
          (token) => { accessToken = token; }
        );
        sent += 1;
      }
      setConfirmBulkOpen(false);
      setCsvReport((prev: any) => (prev ? { ...prev, emailsSentCount: sent } : prev));
      toast.success(`Sent ${sent} activation email(s) through the configured email service.`);
    } catch (err: any) {
      toast.error(err?.message || 'Bulk email dispatch encountered an error.');
    } finally {
      setSendingBulkEmails(false);
    }
  };

  const handleCsvImport = async () => {
    const lines = csvText.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) {
      toast.error('Provide a CSV header and at least one employee row.');
      return;
    }
    const headers = lines[0].split(',').map((h) => h.trim());
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.trim());
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        obj[h] = cols[i] || '';
      });
      return obj;
    });

    try {
      const res = await apiFetch<any>('/api/admin/staff/import-csv', {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      setCsvReport(res);
      toast.success(`Imported ${res.createdCount} staff (${res.duplicateCount} duplicates skipped).`);
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    } catch (err: any) {
      toast.error(err.message || 'CSV import failed.');
    }
  };

  const columns: DataTableColumn<any>[] = [
    {
      key: 'name',
      header: 'Name & Email',
      accessor: (u) => (
        <div>
          <p className="font-semibold text-[var(--aviance-navy)]">{u.fullName}</p>
          <p className="text-xs text-slate-500">{u.email}</p>
        </div>
      ),
      sortValue: (u) => u.fullName,
      exportValue: (u) => `${u.fullName} (${u.email})`,
    },
    {
      key: 'role',
      header: 'Role',
      accessor: (u) => <span className="text-xs font-medium text-slate-700">{u.role.replace(/_/g, ' ')}</span>,
      sortValue: (u) => u.role,
    },
    {
      key: 'dept',
      header: 'Department / Station',
      accessor: (u) => (
        <span className="text-xs text-slate-600">
          {u.departmentName || '—'} {u.station ? `· ${u.station}` : ''}
        </span>
      ),
      sortValue: (u) => `${u.departmentName || ''} ${u.station || ''}`,
    },
    {
      key: 'code',
      header: 'ID',
      accessor: (u) => <span className="font-mono text-xs text-[var(--aviance-blue)] font-semibold">{u.employeeCode || u.trainerCode || u.username}</span>,
      sortValue: (u) => u.employeeCode || u.trainerCode || u.username,
    },
    {
      key: 'status',
      header: 'Status',
      accessor: (u) => <StatusLabel status={u.status} />,
      sortValue: (u) => u.status,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      hideOnMobileSummary: true,
      accessor: (u) => (
        <div className="inline-flex items-center justify-end gap-2">
          {u.status === 'invited' && (
            <Button size="sm" variant="outline" onClick={() => handleReinvite(u)}>
              Send Code
            </Button>
          )}
          {u.id !== user?.id && (
            <Button size="sm" variant="ghost" onClick={() => handleToggleStatus(u)}>
              {u.status === 'suspended' ? 'Activate' : 'Suspend'}
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Directory & Provisioning"
        title="Staff, Trainers & User Directory"
        description="Invitation-based provisioning — no public self-registration permitted"
        actions={
          <>
            {gmailSenderEmail ? (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-emerald-700">
                  Gmail sender: {gmailSenderEmail}
                </span>
                <Button variant="outline" size="sm" onClick={() => void handleConnectGmailSender()}>
                  Change
                </Button>
              </div>
            ) : (
              <Button variant="outline" size="sm" onClick={() => void handleConnectGmailSender()}>
                <Send className="w-4 h-4" />
                <span>Connect Gmail Sender</span>
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setCsvOpen(true)}>
              <Upload className="w-4 h-4" />
              <span>Import Staff CSV</span>
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <UserPlus className="w-4 h-4" />
              <span>Register Account</span>
            </Button>
          </>
        }
      />

      <DataTable
        rows={roleFiltered}
        columns={columns}
        getRowId={(u) => u.id}
        isLoading={isLoading}
        searchPlaceholder="Search name, email, or employee ID..."
        exportFilename="aviance-directory.csv"
        filterControls={
          <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="sm:w-56">
            <option value="all">All Roles</option>
            <option value="STAFF">Staff / Trainees</option>
            <option value="TRAINER">Trainers / Instructors</option>
            {user?.role === 'SUPER_ADMIN' && <option value="TRAINING_ADMIN">Training Administrators</option>}
            {user?.role === 'SUPER_ADMIN' && <option value="MANAGEMENT">Executive Management</option>}
            {user?.role === 'SUPER_ADMIN' && <option value="SUPER_ADMIN">Super Administrators</option>}
          </Select>
        }
        mobileCardTitle={(u) => u.fullName}
        mobileCardSubtitle={(u) => u.email}
        mobileCardActions={(u) => (
          <>
            {u.status === 'invited' && (
              <Button size="sm" variant="outline" onClick={() => handleReinvite(u)}>
                Send Activation Code
              </Button>
            )}
            {u.id !== user?.id && (
              <Button size="sm" variant="ghost" onClick={() => handleToggleStatus(u)}>
                {u.status === 'suspended' ? 'Activate' : 'Suspend'}
              </Button>
            )}
          </>
        )}
      />

      <ModalDialog open={createOpen} onClose={() => setCreateOpen(false)} title="Provision Staff / User Account">
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Full Name *</label>
              <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Work Email *</label>
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Username *</label>
              <Input required value={username} onChange={(e) => setUsername(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Role *</label>
              <Select value={role} onChange={(e) => setRole(e.target.value as any)}>
                <option value="STAFF">Staff / Trainee</option>
                <option value="TRAINER">Trainer / Instructor</option>
                {user?.role === 'SUPER_ADMIN' && <option value="TRAINING_ADMIN">Training Administrator</option>}
                {user?.role === 'SUPER_ADMIN' && <option value="MANAGEMENT">Management / Report Viewer</option>}
                {user?.role === 'SUPER_ADMIN' && <option value="SUPER_ADMIN">Super Administrator</option>}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Department</label>
              <Select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                <option value="">Select department...</option>
                {depts.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Station</label>
              <Select value={station} onChange={(e) => setStation(e.target.value as any)}>
                <option value="Accra">Accra</option>
                <option value="Kumasi">Kumasi</option>
                <option value="Tamale">Tamale</option>
              </Select>
            </div>
          </div>
          {role === 'STAFF' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Employee ID</label>
                <Input value={employeeCode} onChange={(e) => setEmployeeCode(e.target.value)} placeholder="e.g. AVG-1042" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Job Title</label>
                <Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="e.g. Ramp Agent" />
              </div>
            </div>
          )}
          {role === 'TRAINER' && (
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Instructor Specialization</label>
              <Input value={specialization} onChange={(e) => setSpecialization(e.target.value)} placeholder="e.g. Ramp Safety & Airside Driving" />
            </div>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Create Account &amp; Generate Invite</Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog open={csvOpen} onClose={() => setCsvOpen(false)} title="Bulk Staff CSV Import" subtitle="Includes automatic duplicate detection by email, username, and employee code">
        <div className="space-y-4">
          <Textarea rows={6} value={csvText} onChange={(e) => setCsvText(e.target.value)} className="font-mono text-xs" />
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setCsvOpen(false)}>Close</Button>
            <Button onClick={handleCsvImport}>Run Import</Button>
          </div>
          {csvReport && (
            <div className="p-4 rounded-xl bg-[var(--aviance-bg)] border border-slate-200 text-xs space-y-3">
              <p className="font-semibold text-[var(--aviance-navy)]">
                Created: {csvReport.createdCount} · Skipped Duplicates: {csvReport.duplicateCount}
              </p>
              {csvReport.created?.length > 0 && (
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {csvReport.created.map((c: any, idx: number) => (
                    <div key={idx} className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                      <span className="truncate font-medium text-[var(--aviance-navy)]">{c.email}</span>
                      <span className="font-mono font-bold text-[var(--aviance-blue)] shrink-0">{c.activationCode}</span>
                    </div>
                  ))}
                </div>
              )}
              {csvReport.created?.length > 0 && !csvReport.emailsSentCount && (
                <div className="pt-1">
                  <Button size="sm" onClick={() => setConfirmBulkOpen(true)}>
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Activation Emails via Gmail ({csvReport.created.length})</span>
                  </Button>
                </div>
              )}
              {csvReport.emailsSentCount > 0 && (
                <p className="text-[#467815] font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Sent {csvReport.emailsSentCount} activation email(s) via Gmail.</span>
                </p>
              )}
              {csvReport.duplicates?.map((d: any, i: number) => (
                <p key={i} className="text-amber-700">Duplicate skipped: {d.email} ({d.reason})</p>
              ))}
            </div>
          )}
        </div>
      </ModalDialog>

      <ModalDialog
        open={confirmBulkOpen}
        onClose={() => setConfirmBulkOpen(false)}
        title="Confirm Bulk Activation Email Dispatch"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-600 leading-relaxed">
            You are about to send <strong>{csvReport?.created?.length || 0}</strong> activation email(s) containing one-time activation codes and links through the configured server email service.
          </p>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setConfirmBulkOpen(false)}>Cancel</Button>
            <Button size="sm" loading={sendingBulkEmails} onClick={handleSendBulkActivationEmails}>
              <Send className="w-3.5 h-3.5" />
              <span>Confirm &amp; Send All</span>
            </Button>
          </div>
        </div>
      </ModalDialog>

      <ModalDialog
        open={Boolean(activationResult)}
        onClose={() => setActivationResult(null)}
        title="Send Employee Activation Code"
      >
        {activationResult && (
          <div className="space-y-4 text-xs">
            <p className="text-slate-600 leading-relaxed">
              Review the one-time activation credentials for <strong>{activationResult.fullName}</strong> (<strong>{activationResult.email}</strong>) before sending:
            </p>

            <div className="p-4 rounded-xl bg-[var(--aviance-bg)] border border-slate-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">One-Time Activation Code</p>
                <p className="font-mono text-xl font-extrabold tracking-widest text-[var(--aviance-blue)] mt-0.5">
                  {activationResult.code}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  navigator.clipboard.writeText(activationResult.code);
                  toast.success('Activation code copied.');
                }}
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Code</span>
              </Button>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Activation Link Included in Email</p>
                {activationResult.devLink !== activationResult.link && (
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setActivationResult((p) => (p ? { ...p, useDevLink: false } : null))}
                      className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                        !activationResult.useDevLink ? 'bg-white text-[var(--aviance-blue)] shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      Shared App URL
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivationResult((p) => (p ? { ...p, useDevLink: true } : null))}
                      className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                        activationResult.useDevLink ? 'bg-white text-[var(--aviance-blue)] shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      My Dev Preview URL
                    </button>
                  </div>
                )}
              </div>
              <div className="p-3 rounded-xl bg-white border border-slate-200 font-mono break-all text-[var(--aviance-navy)]">
                {activationResult.useDevLink ? activationResult.devLink : activationResult.link}
              </div>
            </div>

            {!activationResult.sharedUrlLive && !activationResult.useDevLink && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2 leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Your Shared App URL (<span className="font-mono">ais-pre-...</span>) is not published yet, so clicking it shows <strong>404 Page not found</strong> until you click <strong>Share</strong> / <strong>Deploy</strong> in AI Studio. If testing this account yourself right now, switch to <strong>My Dev Preview URL</strong> above or enter the 8-character code on <strong>Activate Invited Account</strong>.
                </span>
              </div>
            )}

            {activationResult.useDevLink && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2 leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>My Dev Preview URL</strong> (<span className="font-mono">ais-dev-...</span>) only opens in your own AI Studio browser session—other staff members will see a <strong>403</strong> error until the app is shared/deployed.
                </span>
              </div>
            )}

            {activationResult.emailSent ? (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-[#467815] shrink-0" />
                <span>
                  Activation email sent to {activationResult.email}
                  {activationResult.emailProvider ? ` via ${activationResult.emailProvider}` : ''}.
                </span>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <p className="font-semibold text-[var(--aviance-navy)]">Email Dispatch Confirmation</p>
                <p className="text-slate-600">
                  The activation code and selected link will be sent directly to {activationResult.email}. Connect the Super Admin Gmail sender if prompted.
                </p>
                {activationResult.emailError && (
                  <p className="text-rose-700 text-sm">Automatic email delivery failed: {activationResult.emailError}</p>
                )}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const chosenUrl = activationResult.useDevLink ? activationResult.devLink : activationResult.link;
                  navigator.clipboard.writeText(chosenUrl);
                  toast.success('Activation link copied.');
                }}
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Link</span>
              </Button>
              {!activationResult.emailSent && (
                <Button size="sm" loading={sendingEmail} onClick={handleSendActivationEmail}>
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Link &amp; Code</span>
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setActivationResult(null)}>
                {activationResult.emailSent ? 'Done' : 'Close'}
              </Button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
};

export const PermissionsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [roleFilter, setRoleFilter] = useState('all');
  const { data, isLoading } = useQuery<{ roles: any[]; permissions: any[] }>({
    queryKey: ['roles-permissions'],
    queryFn: () => apiFetch('/api/admin/roles-permissions'),
  });

  const togglePerm = async (p: any) => {
    try {
      await apiFetch(`/api/admin/permissions/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ allowed: !p.allowed }),
      });
      toast.success('Permission rule updated.');
      queryClient.invalidateQueries({ queryKey: ['roles-permissions'] });
    } catch (err: any) {
      toast.error(err.message || 'Cannot modify protected permission.');
    }
  };

  const rows = (data?.permissions || []).filter((p) => roleFilter === 'all' || p.roleCode === roleFilter);

  const columns: DataTableColumn<any>[] = [
    {
      key: 'role',
      header: 'Role',
      accessor: (p) => <span className="font-mono text-xs font-semibold text-[var(--aviance-blue)]">{p.roleCode}</span>,
      sortValue: (p) => p.roleCode,
    },
    {
      key: 'resource',
      header: 'Resource',
      accessor: (p) => <span className="capitalize font-medium text-[var(--aviance-navy)]">{p.resource.replace(/_/g, ' ')}</span>,
      sortValue: (p) => p.resource,
    },
    {
      key: 'action',
      header: 'Action',
      accessor: (p) => <span className="capitalize text-slate-600">{p.action}</span>,
      sortValue: (p) => p.action,
    },
    {
      key: 'allowed',
      header: 'Authorized',
      align: 'right',
      accessor: (p) => (
        <button
          type="button"
          onClick={() => togglePerm(p)}
          className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            p.allowed ? 'bg-[#80C040]/20 text-[#3c6a10]' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
          }`}
        >
          {p.allowed ? 'Allowed' : 'Denied'}
        </button>
      ),
      sortValue: (p) => (p.allowed ? 'Allowed' : 'Denied'),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Access Control"
        title="Roles & Permissions Matrix"
        description="Audit log immutability rules cannot be overridden"
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {(data?.roles || []).map((r) => (
          <Card key={r.id} className="p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-[var(--aviance-blue)]">
              <Shield className="w-4 h-4 shrink-0" />
              <span className="text-xs font-bold">{r.name}</span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">{r.description}</p>
          </Card>
        ))}
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        getRowId={(p) => p.id}
        isLoading={isLoading}
        searchPlaceholder="Search resource or action..."
        defaultPageSize={25}
        filterControls={
          <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="sm:w-52">
            <option value="all">All Roles</option>
            {(data?.roles || []).map((r) => (
              <option key={r.code} value={r.code}>{r.name}</option>
            ))}
          </Select>
        }
        mobileCardTitle={(p) => `${p.roleCode} · ${p.resource.replace(/_/g, ' ')}`}
      />
    </div>
  );
};

export const CoursesAndVenuesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [objectives, setObjectives] = useState('');
  const [durationHours, setDurationHours] = useState('8');
  const [capacity, setCapacity] = useState('12');
  const [priceGhs, setPriceGhs] = useState('0.00');
  const [venueId, setVenueId] = useState('');
  const [trainerId, setTrainerId] = useState('');
  const [status, setStatus] = useState('published');

  const [catOpen, setCatOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  const [venueOpen, setVenueOpen] = useState(false);
  const [venueName, setVenueName] = useState('');
  const [venueLoc, setVenueLoc] = useState('Kotoka International Airport, Accra');
  const [venueCap, setVenueCap] = useState('12');
  const [venueType, setVenueType] = useState('Classroom');
  const [venueEquip, setVenueEquip] = useState('');

  const { data: courses = [], isLoading } = useQuery<any[]>({ queryKey: ['admin-courses'], queryFn: () => apiFetch('/api/admin/courses') });
  const { data: options } = useQuery<any>({ queryKey: ['catalog-options'], queryFn: () => apiFetch('/api/admin/meta/catalog-options') });

  const openEdit = (c: any) => {
    setEditing(c);
    setCode(c.code);
    setTitle(c.title);
    setCategoryId(c.categoryId ? String(c.categoryId) : '');
    setDescription(c.description);
    setObjectives(c.objectives);
    setDurationHours(String(c.durationHours));
    setCapacity(String(c.capacity));
    setPriceGhs(String(c.priceGhs));
    setVenueId(c.defaultVenueId ? String(c.defaultVenueId) : '');
    setTrainerId(c.primaryTrainerId ? String(c.primaryTrainerId) : '');
    setStatus(c.status);
    setCreateOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        code,
        title,
        categoryId: categoryId || null,
        description,
        objectives,
        durationHours: Number(durationHours),
        durationLabel: `${durationHours} Hours`,
        capacity: Number(capacity),
        priceGhs: Number(priceGhs),
        defaultVenueId: venueId || null,
        primaryTrainerId: trainerId || null,
        status,
      };
      if (editing) {
        await apiFetch(`/api/admin/courses/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        toast.success('Course updated (historical enrolment snapshots preserved).');
      } else {
        await apiFetch('/api/admin/courses', { method: 'POST', body: JSON.stringify(payload) });
        toast.success('Course created.');
      }
      setCreateOpen(false);
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ['admin-courses'] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to save course.');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/categories', { method: 'POST', body: JSON.stringify({ name: catName, description: catDesc }) });
      toast.success('Training category created.');
      setCatOpen(false);
      setCatName('');
      setCatDesc('');
      queryClient.invalidateQueries({ queryKey: ['catalog-options'] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to create category.');
    }
  };

  const handleCreateVenue = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/venues', {
        method: 'POST',
        body: JSON.stringify({ name: venueName, location: venueLoc, capacity: Number(venueCap), roomType: venueType, equipment: venueEquip }),
      });
      toast.success('Training venue added.');
      setVenueOpen(false);
      setVenueName('');
      setVenueEquip('');
      queryClient.invalidateQueries({ queryKey: ['catalog-options'] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to add training venue.');
    }
  };

  const columns: DataTableColumn<any>[] = [
    {
      key: 'code',
      header: 'Code',
      accessor: (c) => <span className="font-mono text-xs text-[var(--aviance-blue)] font-semibold">{c.code}</span>,
      sortValue: (c) => c.code,
    },
    {
      key: 'title',
      header: 'Course Title',
      accessor: (c) => (
        <div>
          <p className="font-semibold text-[var(--aviance-navy)]">{c.title}</p>
          <p className="text-xs text-slate-500">{c.categoryName} · {c.durationHours}h</p>
        </div>
      ),
      sortValue: (c) => c.title,
    },
    {
      key: 'trainerVenue',
      header: 'Trainer / Venue',
      accessor: (c) => <span className="text-xs text-slate-600">{c.trainerName || 'Unassigned'} · {c.venueName || 'Venue TBD'}</span>,
      sortValue: (c) => `${c.trainerName || ''} ${c.venueName || ''}`,
    },
    {
      key: 'capacity',
      header: 'Capacity',
      align: 'right',
      accessor: (c) => <span className="font-mono tabular-nums">{c.capacity}</span>,
      sortValue: (c) => Number(c.capacity),
    },
    {
      key: 'priceGhs',
      header: 'Allocation (GHS)',
      align: 'right',
      accessor: (c) => <span className="font-mono tabular-nums font-semibold">GHS {Number(c.priceGhs).toFixed(2)}</span>,
      sortValue: (c) => Number(c.priceGhs),
    },
    {
      key: 'status',
      header: 'Status',
      accessor: (c) => <StatusLabel status={c.status} />,
      sortValue: (c) => c.status,
    },
    {
      key: 'edit',
      header: 'Edit',
      align: 'right',
      hideOnMobileSummary: true,
      accessor: (c) => <Button size="sm" variant="outline" onClick={() => openEdit(c)}>Edit</Button>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Curriculum & Facilities"
        title="Course & Venue Management"
        description="Internal course allocations recorded in GHS; historical enrolment price snapshots remain immutable"
        actions={
          <>
            <Button size="sm" variant="outline" onClick={() => setCatOpen(true)}>
              <Plus className="w-4 h-4" />
              <span>Add Category</span>
            </Button>
            <Button size="sm" variant="outline" onClick={() => setVenueOpen(true)}>
              <Plus className="w-4 h-4" />
              <span>Add Venue</span>
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setCode('');
                setTitle('');
                setDescription('');
                setObjectives('');
                setPriceGhs('0.00');
                setCreateOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              <span>New Course</span>
            </Button>
          </>
        }
      />

      <DataTable
        rows={courses}
        columns={columns}
        getRowId={(c) => c.id}
        isLoading={isLoading}
        searchPlaceholder="Search course code, title, or trainer..."
        exportFilename="aviance-courses.csv"
        mobileCardTitle={(c) => `${c.code} — ${c.title}`}
        mobileCardSubtitle={(c) => `${c.categoryName || 'Training'} · ${c.durationHours}h`}
        mobileCardActions={(c) => <Button size="sm" variant="outline" onClick={() => openEdit(c)}>Edit Course</Button>}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 sm:p-6 space-y-3">
          <h2 className="text-sm font-bold font-display text-[var(--aviance-navy)]">Training Venues &amp; Rooms</h2>
          <div className="divide-y divide-slate-100 text-xs">
            {(options?.venues || []).map((v: any) => (
              <div key={v.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-[var(--aviance-navy)]">{v.name}</p>
                  <p className="text-slate-500">{v.location} · {v.roomType}</p>
                </div>
                <span className="font-mono font-semibold text-[var(--aviance-blue)] shrink-0">Cap: {v.capacity}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card className="p-5 sm:p-6 space-y-3">
          <h2 className="text-sm font-bold font-display text-[var(--aviance-navy)]">Training Areas / Categories</h2>
          <div className="divide-y divide-slate-100 text-xs">
            {(options?.categories || []).map((cat: any) => (
              <div key={cat.id} className="py-2.5">
                <p className="font-semibold text-[var(--aviance-navy)]">{cat.name}</p>
                {cat.description && <p className="text-slate-500 line-clamp-1">{cat.description}</p>}
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Drawer open={createOpen} onClose={() => setCreateOpen(false)} title={editing ? `Edit ${editing.code}` : 'Create Training Course'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Course Code *</label>
              <Input required disabled={Boolean(editing)} value={code} onChange={(e) => setCode(e.target.value)} placeholder="AVG-SMS-201" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Status</label>
              <Select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="inactive">Inactive</option>
                <option value="archived">Archived</option>
              </Select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Course Title *</label>
            <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Hours</label>
              <Input type="number" required value={durationHours} onChange={(e) => setDurationHours(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Capacity</label>
              <Input type="number" required value={capacity} onChange={(e) => setCapacity(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Cost (GHS)</label>
              <Input type="number" step="0.01" required value={priceGhs} onChange={(e) => setPriceGhs(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Default Venue</label>
              <Select value={venueId} onChange={(e) => setVenueId(e.target.value)}>
                <option value="">Select room...</option>
                {(options?.venues || []).map((v: any) => (
                  <option key={v.id} value={v.id}>{v.name} ({v.capacity})</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Primary Trainer</label>
              <Select value={trainerId} onChange={(e) => setTrainerId(e.target.value)}>
                <option value="">Select trainer...</option>
                {(options?.trainers || []).map((t: any) => (
                  <option key={t.id} value={t.id}>{t.fullName}</option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Description *</label>
            <Textarea rows={3} required value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Objectives *</label>
            <Textarea rows={2} required value={objectives} onChange={(e) => setObjectives(e.target.value)} />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Save Course</Button>
          </div>
        </form>
      </Drawer>

      <ModalDialog open={catOpen} onClose={() => setCatOpen(false)} title="Create Training Area / Category">
        <form onSubmit={handleCreateCategory} className="space-y-4">
          <Input required value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="Category Name" />
          <Textarea rows={3} value={catDesc} onChange={(e) => setCatDesc(e.target.value)} placeholder="Category Description" />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setCatOpen(false)}>Cancel</Button>
            <Button type="submit">Save Category</Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog open={venueOpen} onClose={() => setVenueOpen(false)} title="Add Training Room / Venue">
        <form onSubmit={handleCreateVenue} className="space-y-4">
          <Input required value={venueName} onChange={(e) => setVenueName(e.target.value)} placeholder="Room / Venue Name" />
          <Input required value={venueLoc} onChange={(e) => setVenueLoc(e.target.value)} placeholder="Station / Building Location" />
          <div className="grid grid-cols-2 gap-3">
            <Input type="number" required value={venueCap} onChange={(e) => setVenueCap(e.target.value)} placeholder="Capacity" />
            <Input required value={venueType} onChange={(e) => setVenueType(e.target.value)} placeholder="Room Type" />
          </div>
          <Input value={venueEquip} onChange={(e) => setVenueEquip(e.target.value)} placeholder="Equipment (Projector, Display, Whiteboard)" />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setVenueOpen(false)}>Cancel</Button>
            <Button type="submit">Add Venue</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};

export const EnrolmentsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [enrolOpen, setEnrolOpen] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);
  const [staffFilter, setStaffFilter] = useState('');
  const [enrolNotes, setEnrolNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const { data: enrolments = [], isLoading } = useQuery<any[]>({ queryKey: ['admin-enrolments'], queryFn: () => apiFetch('/api/admin/enrolments') });
  const { data: courses = [] } = useQuery<any[]>({ queryKey: ['admin-courses'], queryFn: () => apiFetch('/api/admin/courses') });
  const { data: users = [] } = useQuery<any[]>({ queryKey: ['admin-users'], queryFn: () => apiFetch('/api/admin/users') });

  const staffList = users.filter((u) => u.employeeId);
  const filteredStaff = staffList.filter(
    (s) =>
      !staffFilter.trim() ||
      s.fullName.toLowerCase().includes(staffFilter.toLowerCase()) ||
      (s.employeeCode || '').toLowerCase().includes(staffFilter.toLowerCase())
  );

  const selectedCourse = courses.find((c) => String(c.id) === selectedCourseId);
  const enrolledCountForCourse = selectedCourse
    ? enrolments.filter((e) => String(e.courseId) === String(selectedCourse.id) && e.status !== 'cancelled').length
    : 0;

  const toggleEmp = (empId: string) => {
    setSelectedEmpIds((prev) => (prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]));
  };

  const handleEnrol = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || selectedEmpIds.length === 0) {
      toast.error('Select a course and at least one staff member.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch<{ enrolledCount: number; skipped: Array<{ employeeId: string; reason: string }> }>('/api/admin/enrolments', {
        method: 'POST',
        body: JSON.stringify({ courseId: selectedCourseId, employeeIds: selectedEmpIds, notes: enrolNotes }),
      });
      toast.success(`Enrolled ${res.enrolledCount} staff (${res.skipped.length} skipped).`);
      if (res.skipped.length > 0) {
        toast.info(res.skipped.map((s) => s.reason).join('; '));
      }
      setEnrolOpen(false);
      setSelectedEmpIds([]);
      queryClient.invalidateQueries({ queryKey: ['admin-enrolments'] });
    } catch (err: any) {
      toast.error(err.message || 'Enrolment failed.');
    } finally {
      setSaving(false);
    }
  };

  const columns: DataTableColumn<any>[] = [
    {
      key: 'staff',
      header: 'Staff Member',
      accessor: (e) => (
        <div>
          <p className="font-semibold text-[var(--aviance-navy)]">{e.employeeName}</p>
          <p className="text-xs text-slate-500 font-mono">{e.employeeCode} · {e.station}</p>
        </div>
      ),
      sortValue: (e) => e.employeeName,
    },
    {
      key: 'course',
      header: 'Course',
      accessor: (e) => (
        <div>
          <p className="font-medium text-[var(--aviance-navy)]">{e.courseTitle}</p>
          <p className="text-xs font-mono text-[var(--aviance-blue)]">{e.courseCode}</p>
        </div>
      ),
      sortValue: (e) => e.courseTitle,
    },
    {
      key: 'assigned',
      header: 'Assigned',
      accessor: (e) => <span className="text-xs">{formatAccraDate(e.assignedDate)}</span>,
      sortValue: (e) => e.assignedDate,
    },
    {
      key: 'snapshot',
      header: 'Price Snapshot (GHS)',
      align: 'right',
      accessor: (e) => <span className="font-mono tabular-nums font-semibold">GHS {Number(e.priceSnapshotGhs).toFixed(2)}</span>,
      sortValue: (e) => Number(e.priceSnapshotGhs),
    },
    {
      key: 'status',
      header: 'Status',
      accessor: (e) => <StatusLabel status={e.status} />,
      sortValue: (e) => e.status,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Cohort Administration"
        title="Course Enrolments"
        description="Administrator-controlled enrolment with capacity, duplicate, and schedule-conflict validation"
        actions={
          <Button size="sm" onClick={() => setEnrolOpen(true)}>
            <UserPlus className="w-4 h-4" />
            <span>Enrol Staff (Individual / Bulk)</span>
          </Button>
        }
      />

      <DataTable
        rows={enrolments}
        columns={columns}
        getRowId={(e) => e.id}
        isLoading={isLoading}
        searchPlaceholder="Search staff, employee code, or course..."
        exportFilename="aviance-enrolments.csv"
        emptyTitle="No enrolments recorded yet"
        emptyDescription="Click Enrol Staff to assign employees to an approved course."
        mobileCardTitle={(e) => e.employeeName}
        mobileCardSubtitle={(e) => `${e.courseCode} · ${e.courseTitle}`}
      />

      <ModalDialog open={enrolOpen} onClose={() => setEnrolOpen(false)} title="Assign Staff to Course" subtitle="Captures immutable GHS training cost snapshot at time of enrolment">
        <form onSubmit={handleEnrol} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Course *</label>
            <Select required value={selectedCourseId} onChange={(e) => setSelectedCourseId(e.target.value)}>
              <option value="">Select course...</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.title} (Cap: {c.capacity} · GHS {Number(c.priceGhs).toFixed(2)})
                </option>
              ))}
            </Select>
            {selectedCourse && (
              <div className="mt-2 p-2.5 rounded-lg bg-[var(--aviance-bg)] border border-slate-200 text-xs flex items-center justify-between">
                <span className="text-slate-600">Current Cohort Seats</span>
                <span className="font-mono font-bold text-[var(--aviance-blue)] tabular-nums">
                  {enrolledCountForCourse} / {selectedCourse.capacity} occupied
                </span>
              </div>
            )}
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-[var(--aviance-navy)]">
                Select Employees ({selectedEmpIds.length} selected)
              </label>
            </div>
            <Input
              value={staffFilter}
              onChange={(e) => setStaffFilter(e.target.value)}
              placeholder="Filter staff list..."
              className="mb-2"
            />
            <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
              {filteredStaff.length === 0 ? (
                <p className="p-4 text-xs text-slate-500">No matching staff accounts found.</p>
              ) : (
                filteredStaff.map((s) => (
                  <label key={s.employeeId} className="flex items-center justify-between px-3.5 py-2.5 text-xs hover:bg-[var(--aviance-bg)] cursor-pointer">
                    <span className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={selectedEmpIds.includes(String(s.employeeId))}
                        onChange={() => toggleEmp(String(s.employeeId))}
                      />
                      <span className="font-medium text-[var(--aviance-navy)]">{s.fullName}</span>
                    </span>
                    <span className="font-mono text-slate-500">{s.employeeCode} · {s.station}</span>
                  </label>
                ))
              )}
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Assignment Notes</label>
            <Input value={enrolNotes} onChange={(e) => setEnrolNotes(e.target.value)} placeholder="Optional cohort note" />
          </div>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setEnrolOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Confirm Enrolment</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};

export const CertificatesAdminPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');
  const { data: certs = [], isLoading } = useQuery<any[]>({ queryKey: ['admin-certs'], queryFn: () => apiFetch('/api/admin/certificates') });
  const { data: enrolments = [] } = useQuery<any[]>({ queryKey: ['admin-enrolments'], queryFn: () => apiFetch('/api/admin/enrolments') });

  const issuedAssignmentIds = new Set(certs.map((c) => c.assignmentId));
  const eligible = enrolments.filter((e) => !issuedAssignmentIds.has(e.id));

  const issueCert = async () => {
    if (!selectedAssignmentId) return;
    try {
      await apiFetch('/api/admin/certificates/issue', {
        method: 'POST',
        body: JSON.stringify({ assignmentId: selectedAssignmentId }),
      });
      toast.success('Certificate issued and trainee notified.');
      setSelectedAssignmentId('');
      queryClient.invalidateQueries({ queryKey: ['admin-certs'] });
      queryClient.invalidateQueries({ queryKey: ['admin-enrolments'] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to issue certificate.');
    }
  };

  const columns: DataTableColumn<any>[] = [
    {
      key: 'certNo',
      header: 'Certificate No.',
      accessor: (c) => <span className="font-mono text-xs font-bold text-[var(--aviance-blue)]">{c.certificateNumber}</span>,
      sortValue: (c) => c.certificateNumber,
    },
    {
      key: 'verifyCode',
      header: 'Verification ID',
      accessor: (c) => <span className="font-mono text-xs">{c.verificationCode}</span>,
      sortValue: (c) => c.verificationCode,
    },
    {
      key: 'recipient',
      header: 'Recipient',
      accessor: (c) => <span className="font-semibold text-[var(--aviance-navy)]">{c.employeeName}</span>,
      sortValue: (c) => c.employeeName,
    },
    {
      key: 'course',
      header: 'Course',
      accessor: (c) => <span className="text-xs">{c.courseTitle}</span>,
      sortValue: (c) => c.courseTitle,
    },
    {
      key: 'issued',
      header: 'Issued Date',
      accessor: (c) => <span className="text-xs">{formatAccraDate(c.issuedDate)}</span>,
      sortValue: (c) => c.issuedDate,
    },
    {
      key: 'pdf',
      header: 'PDF',
      align: 'right',
      hideOnMobileSummary: true,
      accessor: (c) => (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            generateCertificatePdf({
              certificateNumber: c.certificateNumber,
              verificationCode: c.verificationCode,
              recipientName: c.employeeName,
              courseTitle: c.courseTitle,
              issuedDate: c.issuedDate,
              signatoryName: c.signatoryName,
              signatoryTitle: c.signatoryTitle,
            })
          }
        >
          <Download className="w-3.5 h-3.5" />
          <span>PDF</span>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Credentials Registry"
        title="Certificate Management"
        description="Issue verifiable Aviance Ghana certificates and export branded PDFs"
      />

      <Card className="p-5 flex flex-col sm:flex-row sm:items-end gap-4">
        <div className="flex-1">
          <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1.5">Issue Certificate for Enrolment</label>
          <Select value={selectedAssignmentId} onChange={(e) => setSelectedAssignmentId(e.target.value)}>
            <option value="">Select completed or active enrolment...</option>
            {eligible.map((e) => (
              <option key={e.id} value={e.id}>
                {e.employeeName} ({e.employeeCode}) — {e.courseTitle}
              </option>
            ))}
          </Select>
        </div>
        <Button onClick={issueCert} disabled={!selectedAssignmentId}>
          <Award className="w-4 h-4" />
          <span>Issue Official Certificate</span>
        </Button>
      </Card>

      <DataTable
        rows={certs}
        columns={columns}
        getRowId={(c) => c.id}
        isLoading={isLoading}
        searchPlaceholder="Search certificate number, recipient, or course..."
        exportFilename="aviance-certificates.csv"
        mobileCardTitle={(c) => c.employeeName}
        mobileCardSubtitle={(c) => `${c.certificateNumber} · ${c.courseTitle}`}
        mobileCardActions={(c) => (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              generateCertificatePdf({
                certificateNumber: c.certificateNumber,
                verificationCode: c.verificationCode,
                recipientName: c.employeeName,
                courseTitle: c.courseTitle,
                issuedDate: c.issuedDate,
                signatoryName: c.signatoryName,
                signatoryTitle: c.signatoryTitle,
              })
            }
          >
            <Download className="w-3.5 h-3.5" />
            <span>PDF</span>
          </Button>
        )}
      />
    </div>
  );
};

export const TrainingCostsPage: React.FC = () => {
  const { data: rows = [], isLoading } = useQuery<any[]>({ queryKey: ['training-costs'], queryFn: () => apiFetch('/api/admin/training-costs') });
  const totalValue = rows.reduce((acc, r) => acc + Number(r.recordedValueGhs || 0), 0);

  const columns: DataTableColumn<any>[] = [
    {
      key: 'employee',
      header: 'Employee',
      accessor: (r) => (
        <span className="font-medium text-[var(--aviance-navy)]">
          {r.employeeName} <span className="font-mono text-xs text-slate-400">({r.employeeCode})</span>
        </span>
      ),
      sortValue: (r) => r.employeeName,
    },
    {
      key: 'department',
      header: 'Department',
      accessor: (r) => <span className="text-xs text-slate-600">{r.departmentName || 'Unassigned'}</span>,
      sortValue: (r) => r.departmentName || '',
    },
    {
      key: 'course',
      header: 'Course',
      accessor: (r) => <span className="text-xs">{r.courseCode} — {r.courseTitle}</span>,
      sortValue: (r) => r.courseTitle,
    },
    {
      key: 'category',
      header: 'Category',
      accessor: (r) => <span className="text-xs">{r.costCategory}</span>,
      sortValue: (r) => r.costCategory,
    },
    {
      key: 'value',
      header: 'Recorded Value (GHS)',
      align: 'right',
      accessor: (r) => <span className="font-mono font-semibold tabular-nums">GHS {Number(r.recordedValueGhs).toFixed(2)}</span>,
      sortValue: (r) => Number(r.recordedValueGhs),
    },
    {
      key: 'date',
      header: 'Date',
      accessor: (r) => <span className="text-xs text-slate-500">{formatAccraDate(r.recordedAt)}</span>,
      sortValue: (r) => r.recordedAt,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Cost Accounting"
        title="Recorded Training Costs & Allocations"
        description="Historical enrolment price snapshots in Ghana Cedis (GHS) — internal cost accounting only"
        actions={
          <Card className="px-5 py-3">
            <p className="text-[11px] text-slate-500">Total Recorded Training Value</p>
            <p className="text-xl font-bold font-mono text-[var(--aviance-blue)] tabular-nums">GHS {totalValue.toFixed(2)}</p>
          </Card>
        }
      />

      <DataTable
        rows={rows}
        columns={columns}
        getRowId={(r) => r.id}
        isLoading={isLoading}
        searchPlaceholder="Search employee, department, or course..."
        exportFilename="aviance-training-costs.csv"
        emptyTitle="No recorded training cost allocations yet"
        emptyDescription="Enrolment cost snapshots in GHS will appear here automatically."
        mobileCardTitle={(r) => r.employeeName}
        mobileCardSubtitle={(r) => `${r.courseCode} · GHS ${Number(r.recordedValueGhs).toFixed(2)}`}
      />
    </div>
  );
};
