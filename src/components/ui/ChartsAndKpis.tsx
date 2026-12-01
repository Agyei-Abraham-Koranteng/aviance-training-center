import React from 'react';
import { motion } from 'motion/react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { Card, cn } from './Primitives.tsx';

export const KpiCard: React.FC<{
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: React.ReactNode;
  accent?: 'blue' | 'cyan' | 'green' | 'navy';
  progressPercent?: number;
}> = ({ label, value, sublabel, icon, accent = 'blue', progressPercent }) => {
  const iconBg = {
    blue: 'bg-[#284898]/10 text-[#284898]',
    cyan: 'bg-[#00B0D8]/12 text-[#0086a6]',
    green: 'bg-[#80C040]/15 text-[#467815]',
    navy: 'bg-[#172B4D]/8 text-[#172B4D]',
  }[accent];

  const valueColor = {
    blue: 'text-[var(--aviance-blue)]',
    cyan: 'text-[#0086a6]',
    green: 'text-[#467815]',
    navy: 'text-[var(--aviance-navy)]',
  }[accent];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <Card className="p-5 h-full flex flex-col justify-between">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className={cn('text-2xl sm:text-[28px] font-bold font-mono mt-1.5 tabular-nums tracking-tight', valueColor)}>
              {value}
            </p>
          </div>
          {icon && (
            <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center shrink-0', iconBg)}>
              {icon}
            </div>
          )}
        </div>
        {(sublabel || typeof progressPercent === 'number') && (
          <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
            {typeof progressPercent === 'number' && (
              <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
                  transition={{ duration: 0.55 }}
                  className="h-full bg-[var(--aviance-green)] rounded-full"
                />
              </div>
            )}
            {sublabel && <p className="text-xs text-slate-500 truncate">{sublabel}</p>}
          </div>
        )}
      </Card>
    </motion.div>
  );
};

export const ProgressRing: React.FC<{
  percent: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}> = ({ percent, size = 84, strokeWidth = 7, label }) => {
  const clamped = Math.min(100, Math.max(0, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="inline-flex flex-col items-center justify-center gap-1.5 shrink-0">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#E8EEF6"
            strokeWidth={strokeWidth}
            fill="none"
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="var(--aviance-green)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 0.65, ease: 'easeOut' }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="font-mono text-sm font-bold text-[var(--aviance-navy)] tabular-nums">{clamped}%</span>
        </div>
      </div>
      {label && <span className="text-[11px] font-medium text-slate-500">{label}</span>}
    </div>
  );
};

export const DonutDistributionChart: React.FC<{
  data: Array<{ name: string; value: number; color: string }>;
  emptyText?: string;
}> = ({ data, emptyText = 'No distribution data recorded yet.' }) => {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  if (total === 0) {
    return <p className="text-xs text-slate-500 py-14 text-center">{emptyText}</p>;
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
      <div className="sm:col-span-6 h-52 min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={52}
              outerRadius={78}
              paddingAngle={3}
              strokeWidth={0}
            >
              {data.map((entry, idx) => (
                <Cell key={`${entry.name}-${idx}`} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: any) => [`${value}`, 'Count']}
              contentStyle={{
                borderRadius: '10px',
                border: '1px solid #e2e8f0',
                fontSize: '12px',
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="sm:col-span-6 space-y-2.5">
        {data.map((item) => {
          const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
          return (
            <div key={item.name} className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: item.color }} />
                <span className="text-slate-600 truncate">{item.name}</span>
              </div>
              <span className="font-mono font-semibold text-[var(--aviance-navy)] tabular-nums shrink-0">
                {item.value} <span className="text-slate-400 font-normal">({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export { StaffCourseProgressChart } from './StaffCourseProgressChart.tsx';
export type { CourseProgressEntry, StaffCourseProgressChartProps } from './StaffCourseProgressChart.tsx';

