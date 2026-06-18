import React from 'react';
import { Clock } from 'lucide-react';
import { iconWell, progressTrack, sidebarPanel } from './themeClasses';
import { INCIDENT_AGING_BUCKETS } from '../data/aiSocKpiData';

export default function IncidentAgingPanel({ aging, loading }) {
  const buckets = INCIDENT_AGING_BUCKETS.map((bucket) => ({
    ...bucket,
    count: Number(aging?.[bucket.key]) || 0,
  }));
  const maxCount = Math.max(...buckets.map((b) => b.count), 1);
  const total = buckets.reduce((sum, b) => sum + b.count, 0);

  return (
    <div className={sidebarPanel}>
      <div className="flex items-center gap-2 mb-1">
        <div className={`p-1.5 rounded-md shrink-0 ${iconWell}`}>
          <Clock className="h-3.5 w-3.5 theme-text-secondary" />
        </div>
        <h3 className="text-xs font-semibold theme-text-primary">Incident Aging</h3>
      </div>
      <p className="text-[10px] theme-text-secondary mb-3">
        {loading ? 'Loading…' : `${total} open incidents by age`}
      </p>
      <ul className="space-y-2.5">
        {buckets.map((bucket) => (
          <li key={bucket.key} className="flex items-center gap-2">
            <span className="text-[10px] theme-text-secondary w-[72px] shrink-0 truncate">
              {bucket.label}
            </span>
            <div className={`flex-1 h-1.5 rounded-full overflow-hidden ${progressTrack}`}>
              <div
                className="h-full rounded-full bg-sky-500 transition-all"
                style={{ width: loading ? '0%' : `${(bucket.count / maxCount) * 100}%` }}
              />
            </div>
            <span className="text-[11px] font-semibold theme-text-primary tabular-nums w-6 text-right shrink-0">
              {loading ? '…' : bucket.count}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
