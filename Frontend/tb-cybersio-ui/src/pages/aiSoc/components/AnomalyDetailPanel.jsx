import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { panelCard } from './themeClasses';
import DetailMetricColumn from './DetailMetricColumn';

function formatProcessLabel(key) {
  const normalized = String(key || '').replace(/\\/g, '/');
  const parts = normalized.split('/');
  return parts[parts.length - 1] || key;
}

function formatHourLabel(hourKey) {
  const hour = Number(hourKey);
  if (Number.isNaN(hour)) return String(hourKey);
  return `${String(hour).padStart(2, '0')}:00`;
}

function formatRowLabel(key, bucketLabel) {
  if (bucketLabel === 'process') return formatProcessLabel(key);
  return key;
}

export default function AnomalyDetailPanel({ detail, onClose }) {
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  if (!detail) return null;

  const rows = detail.rows || [];
  const showHours = detail.bucketLabel === 'login';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/40 dark:bg-black/60" onClick={onClose} aria-hidden />

      <div className={`relative w-full max-w-lg shadow-2xl overflow-hidden ${panelCard}`}>
        <div className="p-5">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-bold theme-text-primary">{detail.title}</h2>
              <p className="text-[11px] theme-text-secondary mt-0.5">
                {detail.total != null ? `${detail.total} total` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md theme-text-secondary hover:theme-bg-tertiary transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <ul className="max-h-[360px] overflow-y-auto overflow-x-hidden space-y-2 border-t theme-border-primary pt-3">
            {rows.length === 0 && (
              <li className="text-[11px] theme-text-secondary py-2">No details available</li>
            )}
            {rows.map((row) => (
              <li
                key={row.key}
                className="rounded-lg border theme-border-primary theme-bg-primary px-2.5 py-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <p
                    className="text-[11px] font-semibold theme-text-primary truncate min-w-0"
                    title={row.key}
                  >
                    {formatRowLabel(row.key, detail.bucketLabel)}
                  </p>
                  <DetailMetricColumn
                    label="Occurrences"
                    value={row.occurrences ?? row.docCount ?? '—'}
                  />
                </div>
                {showHours && row.hours?.length > 0 && (
                  <ul className="mt-2 space-y-1 border-t theme-border-primary pt-2">
                    {row.hours.map((hour) => (
                      <li
                        key={`${row.key}-${hour.key}`}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="text-[10px] theme-text-secondary">
                          {formatHourLabel(hour.key)}
                        </span>
                        <span className="text-[10px] font-semibold tabular-nums theme-text-primary">
                          {hour.occurrences ?? hour.docCount ?? '—'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
