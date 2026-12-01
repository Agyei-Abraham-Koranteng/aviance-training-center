import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Users,
  ClipboardCheck,
  Upload,
  Plus,
  ArrowLeft,
  CheckCircle2,
  Calendar,
  Globe,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch, fileToBase64, formatAccraDateTime } from '../../lib/api.ts';
import {
  Button,
  Card,
  EmptyState,
  Input,
  ModalDialog,
  PageHeader,
  Select,
  SkeletonBlock,
  StatusLabel,
  Tabs,
  Textarea,
} from '../../components/ui/Primitives.tsx';
import { DataTable, DataTableColumn } from '../../components/ui/DataTable.tsx';
import { KpiCard, StaffCourseProgressChart } from '../../components/ui/ChartsAndKpis.tsx';

export const TrainerDashboard: React.FC = () => {
  const { user } = useAuth();
  const { data, isLoading } = useQuery<any>({
    queryKey: ['trainer-dashboard'],
    queryFn: () => apiFetch('/api/trainer/dashboard'),
  });

  if (isLoading) return <SkeletonBlock className="h-72" />;
  const courses = data?.courses || [];
  const sessions = data?.sessions || [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Instructor Workspace"
        title="Trainer & Instructor Dashboard"
        description="Manage assigned courses, participant rosters, session attendance, materials, and grading"
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard label="Assigned Courses" value={courses.length} icon={<BookOpen className="w-5 h-5" />} accent="blue" />
        <KpiCard label="Scheduled Sessions" value={sessions.length} icon={<Calendar className="w-5 h-5" />} accent="cyan" />
        <KpiCard label="Timezone Standard" value="Africa/Accra" sublabel="GMT Standard" icon={<Globe className="w-5 h-5" />} accent="navy" />
      </div>

      <StaffCourseProgressChart
        title="Trainee Course Progress by Department"
        subtitle="Completed versus in-progress enrolments across your instructed cohorts"
        currentDepartment={user?.departmentName}
        entries={data?.departmentCourseProgress || []}
        allowDepartmentSwitch
      />

      <div className="space-y-4">
        <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">My Assigned Courses</h2>
        {courses.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="w-6 h-6" />}
            title="No assigned courses yet"
            description="Training Administrators assign courses and instructional sessions to your instructor profile."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {courses.map((c: any) => (
              <Link
                key={c.id}
                to={`/portal/trainer-courses/${c.id}`}
                className="bg-white border border-slate-200/90 rounded-2xl p-6 hover:border-[var(--aviance-cyan)] hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[var(--aviance-blue)]">{c.code}</span>
                    <StatusLabel status={c.status} />
                  </div>
                  <h3 className="mt-2.5 text-base font-bold text-[var(--aviance-navy)]">{c.title}</h3>
                  <p className="mt-1 text-xs text-slate-500">{c.deliveryMode} · Capacity {c.capacity}</p>
                </div>
                <p className="mt-4 pt-3 border-t border-slate-100 text-xs font-semibold text-[var(--aviance-blue)]">
                  Manage Participants, Attendance &amp; Grading →
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const TrainerCourseWorkspacePage: React.FC = () => {
  const { courseId } = useParams();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'participants' | 'attendance' | 'materials' | 'assessments'>('participants');

  const { data, isLoading } = useQuery<any>({
    queryKey: ['trainer-course-details', courseId],
    queryFn: () => apiFetch(`/api/trainer/courses/${courseId}/details`),
    enabled: Boolean(courseId),
  });

  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [attDraft, setAttDraft] = useState<Record<string, string>>({});
  const [savingAtt, setSavingAtt] = useState(false);

  const [matOpen, setMatOpen] = useState(false);
  const [matTitle, setMatTitle] = useState('');
  const [matType, setMatType] = useState<'PDF' | 'Document' | 'Presentation' | 'Image' | 'Video' | 'Link'>('PDF');
  const [matUrl, setMatUrl] = useState('');
  const [matSize, setMatSize] = useState('');
  const [matDesc, setMatDesc] = useState('');
  const [uploadingMat, setUploadingMat] = useState(false);

  const [assessOpen, setAssessOpen] = useState(false);
  const [assessTitle, setAssessTitle] = useState('');
  const [assessType, setAssessType] = useState<'Written Examination' | 'Practical Assessment' | 'Assignment' | 'Evaluation'>('Written Examination');
  const [maxScore, setMaxScore] = useState('100');
  const [passScore, setPassScore] = useState('70');
  const [assessDate, setAssessDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [instructions, setInstructions] = useState('');

  const [gradeModal, setGradeModal] = useState<{ assessment: any; participant: any } | null>(null);
  const [scoreVal, setScoreVal] = useState('');
  const [feedbackVal, setFeedbackVal] = useState('');

  if (isLoading) return <SkeletonBlock className="h-96" />;
  if (!data) return <div className="text-sm text-red-600">Unable to load assigned course workspace.</div>;

  const { participants, sessions, materials, assessments, attendance, results } = data;
  const activeSessionId = selectedSessionId || (sessions[0]?.id ? String(sessions[0].id) : '');

  const participantColumns: DataTableColumn<any>[] = [
    {
      key: 'code',
      header: 'Staff ID',
      accessor: (p) => <span className="font-mono text-xs font-semibold text-[var(--aviance-blue)]">{p.employeeCode}</span>,
      sortValue: (p) => p.employeeCode,
    },
    {
      key: 'name',
      header: 'Full Name',
      accessor: (p) => <span className="font-semibold text-[var(--aviance-navy)]">{p.fullName}</span>,
      sortValue: (p) => p.fullName,
    },
    {
      key: 'dept',
      header: 'Department',
      accessor: (p) => <span className="text-xs text-slate-600">{p.departmentName || '—'}</span>,
      sortValue: (p) => p.departmentName || '',
    },
    {
      key: 'station',
      header: 'Station',
      accessor: (p) => <span className="text-xs">{p.station}</span>,
      sortValue: (p) => p.station,
    },
    {
      key: 'status',
      header: 'Status',
      accessor: (p) => <StatusLabel status={p.status} />,
      sortValue: (p) => p.status,
    },
    {
      key: 'progress',
      header: 'Progress',
      align: 'right',
      accessor: (p) => <span className="font-mono text-xs font-semibold tabular-nums">{p.progressPercent}%</span>,
      sortValue: (p) => Number(p.progressPercent),
    },
  ];

  const saveAttendance = async () => {
    if (!activeSessionId) return;
    setSavingAtt(true);
    try {
      const records = participants.map((p: any) => {
        const existing = attendance.find((a: any) => String(a.sessionId) === String(activeSessionId) && String(a.employeeUid || a.employeeId) === String(p.employeeId));
        return {
          assignmentId: p.assignmentId,
          employeeId: p.employeeId,
          status: (attDraft[String(p.employeeId)] || existing?.status || 'Present') as 'Present' | 'Absent' | 'Late' | 'Excused',
        };
      });
      await apiFetch(`/api/trainer/sessions/${activeSessionId}/attendance`, {
        method: 'POST',
        body: JSON.stringify({ records }),
      });
      toast.success('Attendance saved for session.');
      queryClient.invalidateQueries({ queryKey: ['trainer-course-details', courseId] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to save attendance.');
    } finally {
      setSavingAtt(false);
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingMat(true);
    try {
      const base64Data = await fileToBase64(file);
      const res = await apiFetch<{ url: string; sizeLabel: string }>('/api/admin/upload', {
        method: 'POST',
        body: JSON.stringify({ fileName: file.name, mimeType: file.type, base64Data }),
      });
      setMatUrl(res.url);
      setMatSize(res.sizeLabel);
      if (!matTitle) setMatTitle(file.name);
      toast.success('File uploaded securely.');
    } catch (err: any) {
      toast.error(err.message || 'File upload failed.');
    } finally {
      setUploadingMat(false);
    }
  };

  const handlePublishMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/trainer/courses/${courseId}/materials`, {
        method: 'POST',
        body: JSON.stringify({
          title: matTitle,
          description: matDesc,
          materialType: matType,
          fileUrl: matUrl,
          fileSizeLabel: matSize,
        }),
      });
      toast.success('Learning material published to enrolled staff.');
      setMatOpen(false);
      setMatTitle('');
      setMatUrl('');
      setMatDesc('');
      queryClient.invalidateQueries({ queryKey: ['trainer-course-details', courseId] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to publish material.');
    }
  };

  const handleCreateAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/trainer/courses/${courseId}/assessments`, {
        method: 'POST',
        body: JSON.stringify({
          title: assessTitle,
          assessmentType: assessType,
          instructions,
          maxScore: Number(maxScore),
          passScore: Number(passScore),
          assessmentDate: assessDate,
        }),
      });
      toast.success('Assessment created.');
      setAssessOpen(false);
      setAssessTitle('');
      setInstructions('');
      queryClient.invalidateQueries({ queryKey: ['trainer-course-details', courseId] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to create assessment.');
    }
  };

  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradeModal) return;
    try {
      await apiFetch(`/api/trainer/assessments/${gradeModal.assessment.id}/results`, {
        method: 'POST',
        body: JSON.stringify({
          assignmentId: gradeModal.participant.assignmentId,
          employeeId: gradeModal.participant.employeeId,
          score: Number(scoreVal),
          feedback: feedbackVal,
        }),
      });
      toast.success('Assessment score & feedback saved.');
      setGradeModal(null);
      setScoreVal('');
      setFeedbackVal('');
      queryClient.invalidateQueries({ queryKey: ['trainer-course-details', courseId] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to record score.');
    }
  };

  return (
    <div className="space-y-6">
      <Link to="/portal/trainer-courses" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--aviance-blue)] hover:underline">
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to My Assigned Courses</span>
      </Link>

      <Tabs
        layoutId="trainer-workspace-tabs"
        activeTab={tab}
        onChange={(id) => setTab(id as any)}
        tabs={[
          { id: 'participants', label: 'Participants', count: participants.length, icon: <Users className="w-3.5 h-3.5" /> },
          { id: 'attendance', label: 'Attendance', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
          { id: 'materials', label: 'Materials', count: materials.length, icon: <Upload className="w-3.5 h-3.5" /> },
          { id: 'assessments', label: 'Assessments & Grading', count: assessments.length, icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
        ]}
      />

      {tab === 'participants' && (
        <DataTable
          rows={participants}
          columns={participantColumns}
          getRowId={(p) => p.assignmentId}
          searchPlaceholder="Search enrolled staff..."
          exportFilename={`course-${courseId}-participants.csv`}
          emptyIcon={<Users className="w-6 h-6" />}
          emptyTitle="No enrolled participants yet"
          emptyDescription="Staff enrolled by Training Administration will appear here."
          mobileCardTitle={(p) => p.fullName}
          mobileCardSubtitle={(p) => `${p.employeeCode} · ${p.station}`}
        />
      )}

      {tab === 'attendance' && (
        <Card className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="w-full sm:w-96">
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1.5">Select Scheduled Session</label>
              <Select value={activeSessionId} onChange={(e) => setSelectedSessionId(e.target.value)}>
                {sessions.length === 0 && <option value="">No sessions scheduled</option>}
                {sessions.map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {s.sessionTitle} ({formatAccraDateTime(s.startTime)})
                  </option>
                ))}
              </Select>
            </div>
            {sessions.length > 0 && participants.length > 0 && (
              <Button size="md" onClick={saveAttendance} loading={savingAtt} className="w-full sm:w-auto">
                <CheckCircle2 className="w-4 h-4" />
                <span>Save Session Attendance</span>
              </Button>
            )}
          </div>

          {sessions.length === 0 ? (
            <p className="text-xs text-slate-500">Ask a Training Administrator to schedule a session before recording attendance.</p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {participants.map((p: any) => {
                const existing = attendance.find((a: any) => String(a.sessionId) === String(activeSessionId) && String(a.employeeUid || a.employeeId) === String(p.employeeId));
                const val = attDraft[String(p.employeeId)] || existing?.status || 'Present';
                return (
                  <div key={p.employeeId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
                    <div>
                      <p className="text-sm font-bold text-[var(--aviance-navy)]">{p.fullName}</p>
                      <p className="text-xs text-slate-500 font-mono">{p.employeeCode} · {p.station}</p>
                    </div>
                    {/* Touch-friendly Segmented Attendance Selector */}
                    <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--aviance-bg)] border border-slate-200" role="group" aria-label={`Attendance for ${p.fullName}`}>
                      {(['Present', 'Late', 'Excused', 'Absent'] as const).map((statusOpt) => {
                        const active = val === statusOpt;
                        const activeCls =
                          statusOpt === 'Present'
                            ? 'bg-[#80C040] text-[#172B4D] font-bold'
                            : statusOpt === 'Absent'
                            ? 'bg-red-600 text-white font-semibold'
                            : statusOpt === 'Late'
                            ? 'bg-amber-500 text-white font-semibold'
                            : 'bg-[#284898] text-white font-semibold';
                        return (
                          <button
                            key={statusOpt}
                            type="button"
                            onClick={() => setAttDraft((prev) => ({ ...prev, [p.employeeId]: statusOpt }))}
                            className={`min-h-[38px] px-2.5 rounded-lg text-xs transition-colors cursor-pointer ${
                              active ? activeCls : 'text-slate-600 hover:bg-white'
                            }`}
                          >
                            {statusOpt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {tab === 'materials' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setMatOpen(true)}>
              <Upload className="w-4 h-4" />
              <span>Upload Learning Material</span>
            </Button>
          </div>
          <Card className="divide-y divide-slate-100">
            {materials.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500">No materials uploaded for this course yet.</p>
            ) : (
              materials.map((m: any) => (
                <div key={m.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-[var(--aviance-cyan)] font-semibold">
                      {m.materialType} {m.fileSizeLabel ? `· ${m.fileSizeLabel}` : ''}
                    </p>
                    <p className="text-sm font-bold text-[var(--aviance-navy)] mt-0.5">{m.title}</p>
                    {m.description && <p className="text-xs text-slate-500 mt-1">{m.description}</p>}
                  </div>
                  <a
                    href={m.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--aviance-blue)] hover:underline"
                  >
                    <span>View File</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))
            )}
          </Card>
        </div>
      )}

      {tab === 'assessments' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setAssessOpen(true)}>
              <Plus className="w-4 h-4" />
              <span>Create Assessment</span>
            </Button>
          </div>
          {assessments.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck className="w-6 h-6" />}
              title="No assessments configured"
              description="Create a written exam, practical evaluation, or assignment to enter participant scores."
            />
          ) : (
            assessments.map((a: any) => (
              <Card key={a.id} className="p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-[var(--aviance-cyan)] font-semibold">
                      {a.assessmentType} · Pass: {a.passScore}/{a.maxScore}
                    </p>
                    <h3 className="text-base font-bold font-display text-[var(--aviance-navy)] mt-0.5">{a.title}</h3>
                  </div>
                </div>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {participants.map((p: any) => {
                    const res = results.find((r: any) => r.assessmentId === a.id && r.employeeId === p.employeeId);
                    return (
                      <div key={p.employeeId} className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs bg-white">
                        <div>
                          <p className="font-semibold text-sm text-[var(--aviance-navy)]">{p.fullName}</p>
                          <p className="text-slate-500 font-mono">{p.employeeCode}</p>
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-3">
                          {res ? (
                            <span className="font-mono font-bold text-[var(--aviance-blue)] tabular-nums">
                              {res.score}/{a.maxScore} ({res.passed ? 'PASS' : 'FAIL'})
                            </span>
                          ) : (
                            <span className="text-slate-400">Not graded</span>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setGradeModal({ assessment: a, participant: p });
                              setScoreVal(res?.score ? String(res.score) : '');
                              setFeedbackVal(res?.feedback || '');
                            }}
                          >
                            {res ? 'Edit Score' : 'Enter Score'}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Upload Material Modal */}
      <ModalDialog open={matOpen} onClose={() => setMatOpen(false)} title="Publish Learning Material">
        <form onSubmit={handlePublishMaterial} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Upload File (PDF, PPTX, DOCX, Image)</label>
            <input type="file" onChange={handleFilePick} className="text-xs block w-full" />
            {uploadingMat && <p className="text-xs text-[var(--aviance-cyan)] mt-1">Uploading...</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Resource Title *</label>
            <Input required value={matTitle} onChange={(e) => setMatTitle(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Format</label>
              <Select value={matType} onChange={(e) => setMatType(e.target.value as any)}>
                <option value="PDF">PDF</option>
                <option value="Presentation">Presentation</option>
                <option value="Document">Document</option>
                <option value="Image">Image</option>
                <option value="Video">Video</option>
                <option value="Link">External Link</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">File URL *</label>
              <Input required value={matUrl} onChange={(e) => setMatUrl(e.target.value)} placeholder="/uploads/..." />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Description</label>
            <Textarea rows={2} value={matDesc} onChange={(e) => setMatDesc(e.target.value)} />
          </div>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setMatOpen(false)}>Cancel</Button>
            <Button type="submit">Publish Material</Button>
          </div>
        </form>
      </ModalDialog>

      {/* Create Assessment Modal */}
      <ModalDialog open={assessOpen} onClose={() => setAssessOpen(false)} title="Create Assessment">
        <form onSubmit={handleCreateAssessment} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Assessment Title *</label>
            <Input required value={assessTitle} onChange={(e) => setAssessTitle(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Type</label>
              <Select value={assessType} onChange={(e) => setAssessType(e.target.value as any)}>
                <option value="Written Examination">Written Examination</option>
                <option value="Practical Assessment">Practical Assessment</option>
                <option value="Assignment">Assignment</option>
                <option value="Evaluation">Evaluation</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Date</label>
              <Input type="date" required value={assessDate} onChange={(e) => setAssessDate(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Maximum Score</label>
              <Input type="number" required value={maxScore} onChange={(e) => setMaxScore(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Pass Mark</label>
              <Input type="number" required value={passScore} onChange={(e) => setPassScore(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Instructions</label>
            <Textarea rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
          </div>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setAssessOpen(false)}>Cancel</Button>
            <Button type="submit">Create Assessment</Button>
          </div>
        </form>
      </ModalDialog>

      {/* Grade Participant Modal */}
      <ModalDialog
        open={Boolean(gradeModal)}
        onClose={() => setGradeModal(null)}
        title={`Grade: ${gradeModal?.participant?.fullName || ''}`}
        subtitle={gradeModal?.assessment?.title}
      >
        <form onSubmit={handleSaveGrade} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">
              Score (Max: {gradeModal?.assessment?.maxScore}) *
            </label>
            <Input type="number" step="0.01" required value={scoreVal} onChange={(e) => setScoreVal(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1">Trainer Feedback</label>
            <Textarea rows={3} value={feedbackVal} onChange={(e) => setFeedbackVal(e.target.value)} />
          </div>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setGradeModal(null)}>Cancel</Button>
            <Button type="submit">Save Result</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
