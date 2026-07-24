import React, { useMemo } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { AlertTriangle } from 'lucide-react';
import { iconWell } from './themeClasses';
import { INCIDENT_SEVERITY_LEVELS } from '../data/aiSocKpiData';

const SEVERITY_FILL = {
  critical: '#f43f5e',
  high: '#f97316',
  medium: '#f59e0b',
  low: '#10b981',
};

function SeverityTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const entry = payload[0]?.payload;
  if (!entry) return null;
  return (
    <div className="rounded-lg border theme-border-primary theme-bg-primary px-2.5 py-1.5 shadow-sm">
      <p className="text-[10px] theme-text-secondary">{entry.name}</p>
      <p className="text-[11px] font-semibold theme-text-primary tabular-nums mt-0.5">
        {entry.value} incident{entry.value === 1 ? '' : 's'}
        {entry.percent != null ? ` · ${entry.percent}%` : ''}
      </p>
    </div>
  );
}

export default function IncidentSeverityPieChart({ data, loading = false }) {
  const { slices, total } = useMemo(() => {
    const levels = INCIDENT_SEVERITY_LEVELS.map((level) => ({
      key: level.key,
      name: level.label,
      value: Number(data?.[level.key]) || 0,
      fill: SEVERITY_FILL[level.key] || '#94a3b8',
      dotClass: level.dotClass,
    }));
    const sum = levels.reduce((acc, row) => acc + row.value, 0);
    const withPercent = levels.map((row) => ({
      ...row,
      percent: sum > 0 ? Math.round((row.value / sum) * 1000) / 10 : 0,
    }));
    const visible = withPercent.filter((row) => row.value > 0);
    return {
      slices: visible.length > 0 ? visible : [],
      total: sum,
    };
  }, [data]);

  return (
    <section className="rounded-xl p-4 border theme-border-primary theme-bg-secondary overflow-hidden h-full">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className={`p-1.5 rounded-md shrink-0 ${iconWell}`}>
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-semibold theme-text-primary">Incident Severity</h3>
            {/* <p className="text-[10px] theme-text-secondary mt-0.5">
              {loading ? 'Loading…' : `${total} total in selected range`}
            </p> */}
          </div>
        </div>
      </div>

      <div className="h-[200px] w-full min-w-0 flex flex-col">
        {loading && !data ? (
          <div className="h-full flex items-center justify-center text-[11px] theme-text-secondary">
            Loading chart…
          </div>
        ) : slices.length === 0 ? (
          <div className="h-full flex items-center justify-center text-[11px] theme-text-secondary">
            No severity data
          </div>
        ) : (
          <>
            <div className="flex-1 min-h-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={slices}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="46%"
                    innerRadius={42}
                    outerRadius={62}
                    paddingAngle={2}
                    stroke="transparent"
                  >
                    {slices.map((entry) => (
                      <Cell key={entry.key} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip content={<SeverityTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 pt-1">
              {INCIDENT_SEVERITY_LEVELS.map((level) => {
                const count = Number(data?.[level.key]) || 0;
                return (
                  <li key={level.key} className="flex items-center gap-1.5 text-[10px]">
                    <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${level.dotClass}`} />
                    <span className="theme-text-secondary">{level.label}</span>
                    <span className="font-semibold theme-text-primary tabular-nums">{count}</span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
