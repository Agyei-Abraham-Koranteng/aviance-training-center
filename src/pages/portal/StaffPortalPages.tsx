import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  Clock,
  Award,
  CheckCircle2,
  Download,
  Printer,
  ArrowLeft,
  ExternalLink,
  GraduationCap,
  Calendar as CalendarIcon,
  FileText,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AvianceLogo } from '../../components/AvianceLogo.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { usePublicData } from '../../context/PublicDataContext.tsx';
import {
  apiFetch,
  formatAccraDate,
  formatAccraDateTime,
  generateCertificatePdf,
  generatePassportPdf,
} from '../../lib/api.ts';
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  SkeletonBlock,
  StatusLabel,
  Tabs,
} from '../../components/ui/Primitives.tsx';
import { DataTable, DataTableColumn } from '../../components/ui/DataTable.tsx';
import { DonutDistributionChart, KpiCard, ProgressRing, StaffCourseProgressChart } from '../../components/ui/ChartsAndKpis.tsx';

export const StaffDashboard: React.FC = () => {
  const { user } = useAuth();
  const { data, isLoading } = useQuery<any>({
    queryKey: ['staff-dashboard'],
    queryFn: () => apiFetch('/api/staff/dashboard'),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonBlock className="h-32" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <SkeletonBlock key={i} className="h-32" />
          ))}
        </div>
        <SkeletonBlock className="h-72" />
      </div>
    );
  }

  const assignments = data?.assignments || [];
  const inProgress = assignments.filter((a: any) => a.status === 'in_progress' || a.status === 'assigned').length;
  const completed = assignments.filter((a: any) => a.status === 'completed').length;
  const overallProgress =
    assignments.length > 0
      ? Math.round(assignments.reduce((acc: number, a: any) => acc + Number(a.progressPercent || 0), 0) / assignments.length)
      : 0;
  const att = data?.attendanceSummary || { Present: 0, Absent: 0, Late: 0, Excused: 0 };

  const attendanceChartData = [
    { name: 'Present', value: Number(att.Present || 0), color: '#80C040' },
    { name: 'Late', value: Number(att.Late || 0), color: '#00B0D8' },
    { name: 'Excused', value: Number(att.Excused || 0), color: '#284898' },
    { name: 'Absent', value: Number(att.Absent || 0), color: '#DC2626' },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-6">
      <Card className="p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-6 bg-gradient-to-r from-white to-[#F5F8FC]">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)]">
            Employee Learning Hub · {user?.station || 'Accra'}
          </p>
          <h1 className="text-2xl sm:text-[28px] font-bold font-display text-[var(--aviance-navy)] tracking-tight">
            Welcome back, {user?.fullName}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {user?.employeeCode ? `Staff ID: ${user.employeeCode} · ` : ''}
            {user?.departmentName || 'Aviance Ghana Personnel'}
          </p>
        </div>

        <div className="flex items-center gap-6 self-start md:self-center">
          <ProgressRing percent={overallProgress} label="Overall Progress" size={82} />
          <Link
            to="/portal/passport"
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--aviance-blue)] text-white text-xs font-semibold hover:bg-[#1e3778] transition-colors whitespace-nowrap"
          >
            <GraduationCap className="w-4 h-4" />
            <span>Training Passport</span>
          </Link>
        </div>
      </Card>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Assigned Courses"
          value={assignments.length}
          sublabel={`${inProgress} active / in progress`}
          icon={<BookOpen className="w-5 h-5" />}
          accent="blue"
        />
        <KpiCard
          label="Completed Courses"
          value={completed}
          sublabel="Verified completions"
          icon={<CheckCircle2 className="w-5 h-5" />}
          accent="green"
          progressPercent={assignments.length > 0 ? Math.round((completed / assignments.length) * 100) : 0}
        />
        <KpiCard
          label="Total Training Hours"
          value={`${data?.totalTrainingHours || 0} hrs`}
          sublabel="Across completed modules"
          icon={<Clock className="w-5 h-5" />}
          accent="navy"
        />
        <KpiCard
          label="Issued Certificates"
          value={data?.certificatesCount || 0}
          sublabel={`Attendance: ${att.Present || 0} Present · ${att.Late || 0} Late`}
          icon={<Award className="w-5 h-5" />}
          accent="cyan"
        />
      </div>

      <StaffCourseProgressChart
        title="Course Progress — Current Department"
        subtitle={`Completed versus in-progress modules in ${user?.departmentName || 'your department'}`}
        currentDepartment={user?.departmentName || 'Operations'}
        entries={data?.departmentCourseProgress || []}
        allowDepartmentSwitch={false}
        emptyActionLabel="View My Courses"
        emptyActionTo="/portal/my-courses"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">My Learning Progress</h2>
            <Link to="/portal/my-courses" className="text-xs font-semibold text-[var(--aviance-blue)] hover:underline">
              All Courses →
            </Link>
          </div>
          {assignments.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="w-6 h-6" />}
              title="No courses assigned yet"
              description="Training Administrators assign courses to your profile. Assigned courses will appear here automatically."
            />
          ) : (
            <div className="space-y-3">
              {assignments.slice(0, 5).map((a: any) => (
                <Link
                  key={a.id}
                  to={`/portal/courses/${a.id}`}
                  className="block bg-white border border-slate-200/90 rounded-2xl p-5 hover:border-[var(--aviance-cyan)] hover:shadow-sm transition-all"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-[var(--aviance-blue)] font-semibold">{a.courseCode}</p>
                      <h3 className="text-base font-bold text-[var(--aviance-navy)] mt-0.5 truncate">{a.courseTitle}</h3>
                      <p className="text-xs text-slate-500 mt-1">{a.deliveryMode} · {a.venueName || 'Training Centre'}</p>
                    </div>
                    <StatusLabel status={a.status} />
                  </div>
                  <div className="mt-4">
                    <div className="flex justify-between text-xs text-slate-500 mb-1.5">
                      <span>Completion Progress</span>
                      <span className="font-mono font-semibold text-[var(--aviance-navy)] tabular-nums">{a.progressPercent}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${a.progressPercent}%` }}
                        transition={{ duration: 0.5 }}
                        className="h-full bg-[var(--aviance-green)] rounded-full"
                      />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <Card className="p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">Attendance Breakdown</h2>
            <DonutDistributionChart
              data={attendanceChartData}
              emptyText="Session attendance records will appear here once sessions are logged."
            />
          </Card>

          <Card className="overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">Upcoming Sessions</h2>
              <Link to="/portal/calendar" className="text-xs font-semibold text-[var(--aviance-blue)] hover:underline">
                Calendar
              </Link>
            </div>
            <div className="divide-y divide-slate-100">
              {(data?.upcomingSessions || []).length === 0 ? (
                <p className="p-6 text-xs text-slate-500 text-center">No upcoming sessions scheduled for your courses.</p>
              ) : (
                data.upcomingSessions.slice(0, 5).map((s: any) => (
                  <div key={s.id} className="p-4 space-y-1">
                    <p className="text-xs font-semibold text-[var(--aviance-cyan)]">{s.courseTitle}</p>
                    <p className="text-sm font-bold text-[var(--aviance-navy)]">{s.sessionTitle}</p>
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{formatAccraDateTime(s.startTime)}</span>
                    </p>
                    <p className="text-xs text-slate-500">{s.venueName || 'Venue TBD'}</p>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export const StaffMyCoursesPage: React.FC = () => {
  const [filter, setFilter] = useState('all');
  const { data, isLoading } = useQuery<any>({
    queryKey: ['staff-dashboard'],
    queryFn: () => apiFetch('/api/staff/dashboard'),
  });
  const assignments = data?.assignments || [];

  const filtered = useMemo(() => {
    if (filter === 'active') return assignments.filter((a: any) => a.status !== 'completed');
    if (filter === 'completed') return assignments.filter((a: any) => a.status === 'completed');
    return assignments;
  }, [assignments, filter]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Learning Portfolio"
        title="My Assigned Courses"
        description="Courses assigned to you by Aviance Ghana Training Administration"
        actions={
          <Tabs
            layoutId="staff-courses-filter"
            activeTab={filter}
            onChange={setFilter}
            tabs={[
              { id: 'all', label: 'All', count: assignments.length },
              { id: 'active', label: 'In Progress', count: assignments.filter((a: any) => a.status !== 'completed').length },
              { id: 'completed', label: 'Completed', count: assignments.filter((a: any) => a.status === 'completed').length },
            ]}
          />
        }
      />

      {isLoading ? (
        <SkeletonBlock className="h-64" />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-6 h-6" />}
          title="No courses in this view"
          description="Your assigned training programmes will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((a: any) => (
            <Link
              key={a.id}
              to={`/portal/courses/${a.id}`}
              className="bg-white border border-slate-200/90 rounded-2xl p-6 hover:border-[var(--aviance-cyan)] hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[var(--aviance-blue)]">{a.courseCode}</span>
                  <StatusLabel status={a.status} />
                </div>
                <h2 className="mt-2.5 text-base font-bold text-[var(--aviance-navy)]">{a.courseTitle}</h2>
                <p className="mt-1 text-xs text-slate-500">{a.categoryName} · {a.durationLabel}</p>
              </div>
              <div className="mt-5 pt-3 border-t border-slate-100 space-y-2">
                <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full bg-[var(--aviance-green)] rounded-full" style={{ width: `${a.progressPercent}%` }} />
                </div>
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--aviance-blue)]">
                  <span>Open Course Details</span>
                  <span className="font-mono tabular-nums">{a.progressPercent}%</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export const StaffCourseDetailPage: React.FC = () => {
  const { assignmentId } = useParams();
  const { user } = useAuth();
  const [tab, setTab] = useState('materials');
  const { data, isLoading } = useQuery<any>({
    queryKey: ['staff-course-detail', assignmentId],
    queryFn: () => apiFetch(`/api/staff/courses/${assignmentId}`),
    enabled: Boolean(assignmentId),
  });

  if (isLoading) return <SkeletonBlock className="h-80" />;
  if (!data?.assignment) return <div className="text-sm text-slate-500">Course details unavailable.</div>;

  const { assignment, materials, sessions, attendance, results, certificate } = data;

  return (
    <div className="space-y-6">
      <Link to="/portal/my-courses" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--aviance-blue)] hover:underline">
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to My Courses</span>
      </Link>

      <Card className="p-6 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono font-semibold text-[var(--aviance-cyan)]">{assignment.code}</p>
            <h1 className="text-2xl font-bold font-display text-[var(--aviance-navy)] mt-0.5">{assignment.title}</h1>
          </div>
          <StatusLabel status={assignment.status} />
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">{assignment.description}</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 text-xs">
          <div><span className="text-slate-500 block">Trainer</span><span className="font-semibold text-[var(--aviance-navy)]">{assignment.trainerName || 'Assigned Instructor'}</span></div>
          <div><span className="text-slate-500 block">Duration</span><span className="font-semibold text-[var(--aviance-navy)]">{assignment.durationLabel}</span></div>
          <div><span className="text-slate-500 block">Venue</span><span className="font-semibold text-[var(--aviance-navy)]">{assignment.venueName || 'Training Centre'}</span></div>
          <div><span className="text-slate-500 block">Delivery Mode</span><span className="font-semibold text-[var(--aviance-navy)]">{assignment.deliveryMode}</span></div>
        </div>
        <div className="p-4 rounded-xl bg-[var(--aviance-bg)] border border-slate-200/70">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--aviance-blue)] mb-1.5">Learning Objectives</h2>
          <p className="text-xs sm:text-sm text-slate-600 whitespace-pre-line leading-relaxed">{assignment.objectives}</p>
        </div>
      </Card>

      <Tabs
        layoutId="staff-course-detail-tabs"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'materials', label: 'Materials', count: materials.length, icon: <FileText className="w-3.5 h-3.5" /> },
          { id: 'schedule', label: 'Schedule & Attendance', count: sessions.length, icon: <CalendarIcon className="w-3.5 h-3.5" /> },
          { id: 'results', label: 'Assessment Results', count: results.length, icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
          { id: 'certificate', label: 'Certificate', icon: <Award className="w-3.5 h-3.5" /> },
        ]}
      />

      {tab === 'materials' && (
        <Card className="p-6 space-y-4">
          <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">Learning Materials</h2>
          {materials.length === 0 ? (
            <p className="text-xs text-slate-500">No learning materials published yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {materials.map((m: any) => (
                <div key={m.id} className="py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[var(--aviance-navy)]">{m.title}</p>
                    <p className="text-xs text-slate-500">{m.materialType} {m.fileSizeLabel ? `· ${m.fileSizeLabel}` : ''}</p>
                  </div>
                  <a href={m.fileUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold text-[var(--aviance-blue)] inline-flex items-center gap-1 hover:underline">
                    <span>Open</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'schedule' && (
        <Card className="p-6 space-y-4">
          <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">Schedule &amp; Attendance</h2>
          {sessions.length === 0 ? (
            <p className="text-xs text-slate-500">No sessions scheduled yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {sessions.map((s: any) => (
                <div key={s.id} className="py-3 text-xs">
                  <p className="font-semibold text-[var(--aviance-navy)] text-sm">{s.sessionTitle}</p>
                  <p className="text-slate-500 mt-0.5">{formatAccraDateTime(s.startTime)} · {s.venueName || 'Venue TBD'}</p>
                </div>
              ))}
            </div>
          )}
          {attendance.length > 0 && (
            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <p className="text-xs font-semibold text-slate-500">Recorded Attendance</p>
              {attendance.map((att: any) => (
                <div key={att.id} className="flex items-center justify-between text-xs p-3 rounded-xl bg-[var(--aviance-bg)]">
                  <span className="font-medium text-[var(--aviance-navy)]">{att.sessionTitle}</span>
                  <StatusLabel status={att.status} />
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'results' && (
        <Card className="p-6 space-y-4">
          <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">Assessment Results &amp; Feedback</h2>
          {results.length === 0 ? (
            <p className="text-xs text-slate-500">No published assessment scores yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {results.map((r: any) => (
                <div key={r.id} className="py-3.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[var(--aviance-navy)]">{r.assessmentTitle}</span>
                    <span className="font-mono text-sm font-bold text-[var(--aviance-blue)] tabular-nums">{r.score} / {r.maxScore}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">{r.assessmentType}</span>
                    <StatusLabel status={r.passed ? 'passed' : 'failed'} />
                  </div>
                  {r.feedback && <p className="text-xs text-slate-600 pt-1">Feedback: {r.feedback}</p>}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'certificate' && (
        <Card className="p-6 space-y-4">
          <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">Certificate Status</h2>
          {certificate ? (
            <div className="space-y-4">
              <div className="p-5 rounded-xl bg-[var(--aviance-bg)] border border-slate-200 space-y-1.5 text-xs">
                <p className="font-mono font-bold text-sm text-[var(--aviance-blue)]">{certificate.certificateNumber}</p>
                <p className="text-slate-600">Verification ID: <span className="font-mono font-semibold">{certificate.verificationCode}</span></p>
                <p className="text-slate-500">Issued: {formatAccraDate(certificate.issuedDate)}</p>
              </div>
              <Button
                size="md"
                onClick={() =>
                  generateCertificatePdf({
                    certificateNumber: certificate.certificateNumber,
                    verificationCode: certificate.verificationCode,
                    recipientName: user?.fullName || 'Aviance Staff',
                    courseTitle: assignment.title,
                    issuedDate: certificate.issuedDate,
                    signatoryName: certificate.signatoryName,
                    signatoryTitle: certificate.signatoryTitle,
                  })
                }
              >
                <Download className="w-4 h-4" />
                <span>Download Branded PDF Certificate</span>
              </Button>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Certificate will be issued upon course completion and verification.</p>
          )}
        </Card>
      )}
    </div>
  );
};

export const StaffMaterialsPage: React.FC = () => {
  const { data: materials = [], isLoading } = useQuery<any[]>({
    queryKey: ['staff-materials'],
    queryFn: () => apiFetch('/api/staff/materials'),
  });
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Course Resources"
        title="Learning Materials"
        description="Official manuals, presentations, and study guides published for your assigned programmes"
      />
      {isLoading ? (
        <SkeletonBlock className="h-56" />
      ) : materials.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-6 h-6" />}
          title="No learning resources yet"
          description="Published course manuals and slide decks will appear here automatically."
        />
      ) : (
        <Card className="divide-y divide-slate-100">
          {materials.map((m) => (
            <div key={m.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[var(--aviance-cyan)] font-semibold">{m.courseTitle} · {m.materialType}</p>
                <h2 className="text-sm font-bold text-[var(--aviance-navy)] mt-0.5">{m.title}</h2>
                {m.description && <p className="text-xs text-slate-500 mt-1">{m.description}</p>}
              </div>
              <a
                href={m.fileUrl}
                target="_blank"
                rel="noreferrer"
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[var(--aviance-blue)] hover:bg-slate-50 whitespace-nowrap"
              >
                <span>Access Resource</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
};

export const StaffResultsPage: React.FC = () => {
  const { data: results = [], isLoading } = useQuery<any[]>({
    queryKey: ['staff-results'],
    queryFn: () => apiFetch('/api/staff/results'),
  });

  const columns: DataTableColumn<any>[] = [
    {
      key: 'course',
      header: 'Course',
      accessor: (r) => <span className="font-semibold text-[var(--aviance-navy)]">{r.courseTitle}</span>,
      sortValue: (r) => r.courseTitle,
    },
    {
      key: 'assessment',
      header: 'Assessment',
      accessor: (r) => <span className="text-slate-600">{r.assessmentTitle}</span>,
      sortValue: (r) => r.assessmentTitle,
    },
    {
      key: 'score',
      header: 'Score',
      align: 'right',
      accessor: (r) => (
        <span className="font-mono font-bold text-[var(--aviance-blue)] tabular-nums">
          {r.score} / {r.maxScore}
        </span>
      ),
      sortValue: (r) => Number(r.score),
      exportValue: (r) => `${r.score}/${r.maxScore}`,
    },
    {
      key: 'outcome',
      header: 'Outcome',
      accessor: (r) => <StatusLabel status={r.passed ? 'passed' : 'failed'} />,
      sortValue: (r) => (r.passed ? 'passed' : 'failed'),
    },
    {
      key: 'feedback',
      header: 'Feedback',
      accessor: (r) => <span className="text-xs text-slate-600">{r.feedback || '—'}</span>,
      exportValue: (r) => r.feedback || '',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Evaluations"
        title="My Assessment Results"
        description="Verified written, practical, and evaluation scores across your enrolled courses"
      />
      <DataTable
        rows={results}
        columns={columns}
        getRowId={(r) => r.id}
        isLoading={isLoading}
        searchPlaceholder="Search course or assessment..."
        exportFilename="aviance-my-results.csv"
        emptyTitle="No published results yet"
        emptyDescription="Scores recorded by your assigned instructor will appear here."
      />
    </div>
  );
};

export const StaffCertificatesPage: React.FC = () => {
  const { data: certs = [], isLoading } = useQuery<any[]>({
    queryKey: ['staff-certs'],
    queryFn: () => apiFetch('/api/staff/certificates'),
  });
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Verified Credentials"
        title="My Certificates"
        description="Official Aviance Ghana Training Centre completion certificates"
      />
      {isLoading ? (
        <SkeletonBlock className="h-56" />
      ) : certs.length === 0 ? (
        <EmptyState
          icon={<Award className="w-6 h-6" />}
          title="No certificates issued yet"
          description="Completed courses verified by Training Administration will unlock branded PDF certificates here."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {certs.map((c) => (
            <Card key={c.id} className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[var(--aviance-blue)]">{c.certificateNumber}</span>
                <StatusLabel status={c.status} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[var(--aviance-navy)]">{c.courseTitle}</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Issued {formatAccraDate(c.issuedDate)} · Verification ID: <span className="font-mono">{c.verificationCode}</span>
                </p>
              </div>
              <Button size="sm" onClick={() => generateCertificatePdf(c)}>
                <Download className="w-4 h-4" />
                <span>Download Certificate PDF</span>
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export const StaffPassportPage: React.FC = () => {
  const { data: pubData } = usePublicData();
  const { data: passport, isLoading } = useQuery<any>({
    queryKey: ['staff-passport'],
    queryFn: () => apiFetch('/api/staff/passport'),
  });
  if (isLoading) return <SkeletonBlock className="h-96" />;
  if (!passport) return <div className="text-sm text-slate-500">Training Passport unavailable for this account type.</div>;

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          eyebrow="Official Transcript"
          title="My Employee Training Passport"
          description="Verified personal training transcript and credential ledger"
          actions={
            <>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="w-4 h-4" />
                <span>Print Passport</span>
              </Button>
              <Button size="sm" onClick={() => generatePassportPdf(passport)}>
                <Download className="w-4 h-4" />
                <span>Export PDF</span>
              </Button>
            </>
          }
        />
      </div>

      <Card className="p-6 sm:p-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
          <div className="space-y-2">
            <AvianceLogo
              logoUrl={pubData?.branding?.logoUrl}
              companyName={pubData?.branding?.companyName || 'Aviance Ghana Limited'}
              subtitle="Employee Training Record"
            />
            <h2 className="text-2xl font-bold font-display text-[var(--aviance-navy)] pt-1">{passport.employee.fullName}</h2>
            <p className="text-sm text-slate-600 mt-1">
              {passport.employee.jobTitle} · {passport.employee.departmentName || 'Operations'} · Station: {passport.employee.station}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs text-slate-500">Staff Identifier</p>
            <p className="font-mono text-base font-bold text-[var(--aviance-blue)]">{passport.employee.employeeCode}</p>
            <p className="text-xs text-slate-500 mt-1">
              Completed Hours:{' '}
              <span className="font-mono font-bold text-[var(--aviance-navy)] tabular-nums">{passport.totalTrainingHours} hrs</span>
            </p>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-bold text-[var(--aviance-navy)] mb-3">Assigned &amp; Completed Courses</h3>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--aviance-bg)] text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Programme</th>
                  <th className="px-4 py-3 text-right">Hours</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {passport.assignments.map((a: any) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-mono text-[var(--aviance-blue)]">{a.courseCode}</td>
                    <td className="px-4 py-3 font-medium">{a.courseTitle}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{a.durationHours}</td>
                    <td className="px-4 py-3"><StatusLabel status={a.status} /></td>
                    <td className="px-4 py-3">{formatAccraDate(a.completionDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-bold text-[var(--aviance-navy)] mb-3">Assessment Record</h3>
            <div className="space-y-2">
              {passport.results.length === 0 ? (
                <p className="text-xs text-slate-500">No assessment records yet.</p>
              ) : (
                passport.results.map((r: any) => (
                  <div key={r.id} className="p-3.5 rounded-xl bg-[var(--aviance-bg)] flex items-center justify-between text-xs">
                    <span className="font-medium">{r.courseTitle} — {r.assessmentTitle}</span>
                    <span className="font-mono font-bold tabular-nums">{r.score}/{r.maxScore}</span>
                  </div>
                ))
              )}
            </div>
          </div>
          <div>
            <h3 className="text-sm font-bold text-[var(--aviance-navy)] mb-3">Verified Certificates</h3>
            <div className="space-y-2">
              {passport.certificates.length === 0 ? (
                <p className="text-xs text-slate-500">No certificates issued yet.</p>
              ) : (
                passport.certificates.map((c: any) => (
                  <div key={c.id} className="p-3.5 rounded-xl bg-[var(--aviance-bg)] flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-[var(--aviance-navy)]">{c.courseTitle}</p>
                      <p className="font-mono text-[var(--aviance-blue)]">{c.certificateNumber}</p>
                    </div>
                    <CheckCircle2 className="w-4 h-4 text-[var(--aviance-green)]" />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
};
