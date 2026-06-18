import React from 'react';
import { progressTrack } from './themeClasses';

export default function BarMetricRows({
  title,
  subtitle,
  rows = [],
  loading = false,
  barClass = 'bg-sky-500',
  labelWidth = 'w-[88px]',
  maxHeight = 'max-h-[140px]',
  emptyMessage = 'No data',
}) {
  const maxCount = Math.max(...rows.map((row) => row.count), 1);

  return (
    <div className="min-w-0">
      <h4 className="text-[10px] font-semibold theme-text-primary">{title}</h4>
      {subtitle && (
        <p className="text-[10px] theme-text-secondary mt-0.5 mb-2">{subtitle}</p>
      )}
      <ul className={`space-y-2 ${maxHeight} overflow-y-auto overflow-x-hidden pr-1`}>
        {loading && (
          <li className="text-[10px] theme-text-secondary py-1">Loading…</li>
        )}
        {!loading && rows.length === 0 && (
          <li className="text-[10px] theme-text-secondary py-1">{emptyMessage}</li>
        )}
        {!loading &&
  rows.map((row) => {
            const displayValue =
              row.displayValue != null ? row.displayValue : row.count;

            return (
            <li key={row.key} className="flex items-center gap-2 min-w-0">
              <span
                className={`text-[10px] theme-text-secondary shrink-0 truncate ${labelWidth}`}
                title={row.label}
              >
                {row.label}
              </span>
              <div className={`flex-1 min-w-0 h-1.5 rounded-full overflow-hidden ${progressTrack}`}>
                <div
                  className={`h-full rounded-full transition-all ${barClass}`}
                  style={{ width: `${(row.count / maxCount) * 100}%` }}
                />
              </div>
              <span className="text-[11px] font-semibold theme-text-primary tabular-nums w-10 text-right shrink-0">
                {displayValue}
              </span>
            </li>
            );
          })}
      </ul>
    </div>
  );
}
