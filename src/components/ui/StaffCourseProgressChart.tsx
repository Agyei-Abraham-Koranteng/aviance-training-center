import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { Card, EmptyState, Select, SkeletonBlock } from './Primitives.tsx';

export interface CourseProgressEntry {
  id: string;
  code?: string;
  label: string;
  departmentName: string;
  completed: number;
  inProgress: number;
  activeInProgress?: number;
  assignedPending?: number;
  total: number;
  avgProgressPercent?: number;
}

export interface StaffCourseProgressChartProps {
  title?: string;
  subtitle?: string;
  currentDepartment?: string | null;
  departments?: string[];
  entries: CourseProgressEntry[];
  allowDepartmentSwitch?: boolean;
  isLoading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  emptyActionTo?: string;
}

interface ChartDatum {
  key: string;
  name: string;
  fullLabel: string;
  code?: string;
  completed: number;
  inProgress: number;
  activeInProgress: number;
  assignedPending: number;
  total: number;
  completionRate: number;
  avgProgressPercent: number;
}

const truncateLabel = (value: string, max = 18) =>
  value.length > max ? `${value.slice(0, max - 1)}…` : value;

const CustomProgressTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ payload: ChartDatum }>;
  chartMode: 'counts' | 'rate';
}> = ({ active, payload, chartMode }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3.5 text-xs min-w-[210px] space-y-2">
      <div>
        {item.code && (
          <p className="font-mono text-[11px] font-semibold text-[var(--aviance-blue)]">{item.code}</p>
        )}
        <p className="font-bold text-[var(--aviance-navy)] leading-snug">{item.fullLabel}</p>
      </div>
      <div className="border-t border-slate-100 pt-2 space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#80C040] inline-block" />
            Completed
          </span>
          <span className="font-mono font-bold text-[#467815] tabular-nums">{item.completed}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#00B0D8] inline-block" />
            In Progress
          </span>
          <span className="font-mono font-bold text-[#0086a6] tabular-nums">{item.inProgress}</span>
        </div>
        {item.assignedPending > 0 && item.activeInProgress > 0 && (
          <div className="flex items-center justify-between gap-4 text-[11px] text-slate-400 pl-4">
            <span>Active / Assigned</span>
            <span className="font-mono tabular-nums">
              {item.activeInProgress} / {item.assignedPending}
            </span>
          </div>
        )}
        <div className="border-t border-slate-100 pt-1.5 flex items-center justify-between gap-4">
          <span className="text-slate-500">
            {chartMode === 'rate' ? 'Avg. Progress / Completion' : 'Completion Rate'}
          </span>
          <span className="font-mono font-bold text-[var(--aviance-navy)] tabular-nums">
            {item.completionRate}%
            {chartMode === 'rate' ? ` (${item.avgProgressPercent}% avg)` : ''}
          </span>
        </div>
      </div>
    </div>
  );
};

export const StaffCourseProgressChart: React.FC<StaffCourseProgressChartProps> = ({
  title = 'Department Staff Course Progress',
  subtitle,
  currentDepartment,
  departments = [],
  entries,
  allowDepartmentSwitch = true,
  isLoading = false,
  emptyTitle = 'No course progress records yet',
  emptyDescription = 'Course progress metrics will appear here once staff enrolments are recorded for this department.',
  emptyActionLabel,
  emptyActionTo,
}) => {
  const availableDepartments = useMemo(() => {
    const set = new Set<string>();
    if (currentDepartment && currentDepartment.trim()) {
      set.add(currentDepartment.trim());
    }
    for (const d of departments) {
      if (d && d.trim()) set.add(d.trim());
    }
    for (const e of entries) {
      if (e.departmentName && e.departmentName.trim()) set.add(e.departmentName.trim());
    }
    return Array.from(set);
  }, [currentDepartment, departments, entries]);

  const resolvedDefaultDept = useMemo(() => {
    if (currentDepartment && entries.some((e) => e.departmentName === currentDepartment)) {
      return currentDepartment;
    }
    if (currentDepartment && !allowDepartmentSwitch) {
      return currentDepartment;
    }
    if (entries.length > 0 && allowDepartmentSwitch) {
      // If user's current department has no enrolments yet, default to All Departments or first active dept
      if (currentDepartment) return currentDepartment;
      return '__ALL__';
    }
    return currentDepartment || '__ALL__';
  }, [currentDepartment, entries, allowDepartmentSwitch]);

  const [selectedDept, setSelectedDept] = useState<string>(resolvedDefaultDept);
  const [chartMode, setChartMode] = useState<'counts' | 'rate'>('counts');
  const [barLayout, setBarLayout] = useState<'grouped' | 'stacked'>('grouped');

  useEffect(() => {
    setSelectedDept(resolvedDefaultDept);
  }, [resolvedDefaultDept]);

  const scopedEntries = useMemo(() => {
    if (!allowDepartmentSwitch) {
      if (!currentDepartment) return entries;
      return entries.filter((e) => e.departmentName === currentDepartment);
    }
    if (selectedDept === '__ALL__') return entries;
    return entries.filter((e) => e.departmentName === selectedDept);
  }, [entries, selectedDept, allowDepartmentSwitch, currentDepartment]);

  // Build Recharts data:
  // - When a single department is active: aggregate by course/module in that department
  // - When "All Departments" is selected: aggregate by department so leadership sees dept-by-dept Completed vs In-Progress
  const chartData: ChartDatum[] = useMemo(() => {
    const isAllMode = allowDepartmentSwitch && selectedDept === '__ALL__';
    const map = new Map<string, ChartDatum>();

    for (const entry of scopedEntries) {
      const groupKey = isAllMode ? entry.departmentName || 'Unassigned' : entry.code || entry.id || entry.label;
      const fullLabel = isAllMode ? entry.departmentName || 'Unassigned' : entry.label;
      const existing = map.get(groupKey);
      const completed = Number(entry.completed || 0);
      const inProgress = Number(entry.inProgress || 0);
      const total = Number(entry.total || completed + inProgress);
      const activeInProgress = Number(entry.activeInProgress ?? inProgress);
      const assignedPending = Number(entry.assignedPending ?? 0);
      const weightedProg = Number(entry.avgProgressPercent ?? 0) * Math.max(1, total);

      if (existing) {
        const prevWeight = existing.avgProgressPercent * Math.max(1, existing.total);
        existing.completed += completed;
        existing.inProgress += inProgress;
        existing.activeInProgress += activeInProgress;
        existing.assignedPending += assignedPending;
        existing.total += total;
        existing.completionRate =
          existing.total > 0 ? Math.round((existing.completed / existing.total) * 100) : 0;
        existing.avgProgressPercent =
          existing.total > 0 ? Math.round((prevWeight + weightedProg) / existing.total) : 0;
      } else {
        map.set(groupKey, {
          key: groupKey,
          name: truncateLabel(isAllMode ? fullLabel : entry.code || fullLabel, 18),
          fullLabel,
          code: isAllMode ? undefined : entry.code,
          completed,
          inProgress,
          activeInProgress,
          assignedPending,
          total,
          completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
          avgProgressPercent: Math.round(Number(entry.avgProgressPercent ?? 0)),
        });
      }
    }

    return Array.from(map.values()).slice(0, 12);
  }, [scopedEntries, allowDepartmentSwitch, selectedDept]);

  const totals = useMemo(() => {
    const completed = scopedEntries.reduce((acc, e) => acc + Number(e.completed || 0), 0);
    const inProgress = scopedEntries.reduce((acc, e) => acc + Number(e.inProgress || 0), 0);
    const total = completed + inProgress;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
    const weightedAvg =
      total > 0
        ? Math.round(
            scopedEntries.reduce(
              (acc, e) => acc + Number(e.avgProgressPercent ?? (e.completed > 0 ? 100 : 0)) * Math.max(1, e.total),
              0
            ) / scopedEntries.reduce((acc, e) => acc + Math.max(1, e.total), 0)
          )
        : 0;
    return { completed, inProgress, total, completionRate, weightedAvg };
  }, [scopedEntries]);

  if (isLoading) {
    return <SkeletonBlock className="h-96" />;
  }

  const activeDeptLabel =
    selectedDept === '__ALL__'
      ? 'All Departments'
      : selectedDept || currentDepartment || 'Current Department';

  const resolvedSubtitle =
    subtitle ||
    (selectedDept === '__ALL__'
      ? 'Completed versus in-progress staff courses across all Aviance Ghana departments'
      : `Completed versus in-progress courses for ${activeDeptLabel}`);

  return (
    <Card className="p-6 space-y-5 min-w-0">
      {/* Header & Interactive Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[var(--aviance-cyan)]">Course Progress Analytics</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{activeDeptLabel}</span>
          </div>
          <h2 className="text-base sm:text-lg font-bold font-display text-[var(--aviance-navy)] mt-0.5">
            {title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{resolvedSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {allowDepartmentSwitch && availableDepartments.length > 0 && (
            <Select
              aria-label="Select department"
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="w-auto min-w-[190px] text-xs py-2"
            >
              <option value="__ALL__">All Departments</option>
              {availableDepartments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept === currentDepartment ? `${dept} (Current)` : dept}
                </option>
              ))}
            </Select>
          )}

          <div className="inline-flex items-center p-1 rounded-xl bg-[#F5F8FC] border border-slate-200/80">
            <button
              type="button"
              onClick={() => setChartMode('counts')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                chartMode === 'counts'
                  ? 'bg-white text-[var(--aviance-navy)] shadow-xs'
                  : 'text-slate-500 hover:text-[var(--aviance-navy)]'
              }`}
            >
              Completed vs In Progress
            </button>
            <button
              type="button"
              onClick={() => setChartMode('rate')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                chartMode === 'rate'
                  ? 'bg-white text-[var(--aviance-navy)] shadow-xs'
                  : 'text-slate-500 hover:text-[var(--aviance-navy)]'
              }`}
            >
              Completion %
            </button>
          </div>

          {chartMode === 'counts' && (
            <div className="inline-flex items-center p-1 rounded-xl bg-[#F5F8FC] border border-slate-200/80">
              <button
                type="button"
                onClick={() => setBarLayout('grouped')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  barLayout === 'grouped'
                    ? 'bg-white text-[var(--aviance-navy)] shadow-xs'
                    : 'text-slate-500 hover:text-[var(--aviance-navy)]'
                }`}
              >
                Grouped
              </button>
              <button
                type="button"
                onClick={() => setBarLayout('stacked')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  barLayout === 'stacked'
                    ? 'bg-white text-[var(--aviance-navy)] shadow-xs'
                    : 'text-slate-500 hover:text-[var(--aviance-navy)]'
                }`}
              >
                Stacked
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Summary Metric Strip (single-elevation hairline dividers, tabular figures) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-3.5 border-y border-slate-100">
        <div>
          <p className="text-xs text-slate-500">Courses Completed</p>
          <p className="mt-1 font-mono text-xl sm:text-2xl font-bold text-[#467815] tabular-nums">
            {totals.completed}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">In Progress</p>
          <p className="mt-1 font-mono text-xl sm:text-2xl font-bold text-[#0086a6] tabular-nums">
            {totals.inProgress}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Total Active Enrolments</p>
          <p className="mt-1 font-mono text-xl sm:text-2xl font-bold text-[var(--aviance-navy)] tabular-nums">
            {totals.total}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Completion Rate</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl sm:text-2xl font-bold text-[var(--aviance-blue)] tabular-nums">
              {totals.completionRate}%
            </span>
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
              ({totals.weightedAvg}% avg progress)
            </span>
          </div>
        </div>
      </div>

      {/* Recharts Canvas */}
      {chartData.length === 0 ? (
        <div className="py-6">
          <EmptyState
            icon={<BarChart3 className="w-6 h-6" />}
            title={emptyTitle}
            description={
              selectedDept !== '__ALL__' && entries.length > 0 && allowDepartmentSwitch
                ? `No enrolments have been assigned to ${activeDeptLabel} yet. Switch to "All Departments" or enrol staff in this department.`
                : emptyDescription
            }
            action={
              selectedDept !== '__ALL__' && entries.length > 0 && allowDepartmentSwitch ? (
                <button
                  type="button"
                  onClick={() => setSelectedDept('__ALL__')}
                  className="px-4 py-2 rounded-xl bg-[var(--aviance-blue)] text-white text-xs font-semibold hover:bg-[#1e3778] transition-colors whitespace-nowrap"
                >
                  View All Departments
                </button>
              ) : emptyActionLabel && emptyActionTo ? (
                <Link
                  to={emptyActionTo}
                  className="inline-flex items-center px-4 py-2 rounded-xl bg-[var(--aviance-blue)] text-white text-xs font-semibold hover:bg-[#1e3778] transition-colors whitespace-nowrap"
                >
                  {emptyActionLabel}
                </Link>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="h-72 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === 'counts' ? (
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#f1f5f9', opacity: 0.6 }}
                  content={<CustomProgressTooltip chartMode="counts" />}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                  iconType="square"
                />
                <Bar
                  dataKey="completed"
                  name="Completed"
                  stackId={barLayout === 'stacked' ? 'progress' : undefined}
                  fill="#80C040"
                  radius={barLayout === 'stacked' ? [0, 0, 0, 0] : [5, 5, 0, 0]}
                  maxBarSize={42}
                />
                <Bar
                  dataKey="inProgress"
                  name="In Progress"
                  stackId={barLayout === 'stacked' ? 'progress' : undefined}
                  fill="#00B0D8"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            ) : (
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  unit="%"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#f1f5f9', opacity: 0.6 }}
                  content={<CustomProgressTooltip chartMode="rate" />}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                  iconType="square"
                />
                <Bar
                  dataKey="completionRate"
                  name="Completion Rate (%)"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={44}
                >
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.key}
                      fill={
                        entry.completionRate >= 75
                          ? '#80C040'
                          : entry.completionRate >= 40
                          ? '#00B0D8'
                          : '#284898'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
};
