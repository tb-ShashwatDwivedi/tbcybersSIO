import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { iconWell, progressTrack, sidebarPanel } from './themeClasses';
import { INCIDENT_SEVERITY_LEVELS } from '../data/aiSocKpiData';

export default function IncidentSeverityPanel({ severity, loading }) {
  const rows = INCIDENT_SEVERITY_LEVELS.map((level) => ({
    ...level,
    count: Number(severity?.[level.key]) || 0,
  }));
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const maxCount = Math.max(...rows.map((r) => r.count), 1);

  return (
    <div className={sidebarPanel}>
      <div className="flex items-center gap-2 mb-1">
        <div className={`p-1.5 rounded-md shrink-0 ${iconWell}`}>
          <AlertTriangle className="h-3.5 w-3.5 theme-text-secondary" />
        </div>
        <h3 className="text-xs font-semibold theme-text-primary">Incident by Severity</h3>
      </div>
      <p className="text-[10px] theme-text-secondary mb-3">
        {loading ? 'Loading…' : `${total} incidents`}
      </p>
      <ul className="space-y-2.5">
        {rows.map((row) => (
          <li key={row.key}>
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={`h-2 w-2 rounded-full shrink-0 ${row.dotClass}`} />
                <span className="text-[11px] theme-text-primary">{row.label}</span>
              </div>
              <span className="text-[11px] font-semibold theme-text-primary tabular-nums shrink-0">
                {loading ? '…' : row.count}
              </span>
            </div>
            <div className={`h-1.5 rounded-full overflow-hidden ${progressTrack}`}>
              <div
                className={`h-full rounded-full transition-all ${row.barClass}`}
                style={{ width: loading ? '0%' : `${(row.count / maxCount) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
