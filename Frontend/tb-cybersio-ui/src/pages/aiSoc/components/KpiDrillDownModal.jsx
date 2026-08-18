import React, { useEffect, useRef } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { panelCard } from './themeClasses';
import DetailMetricColumn from './DetailMetricColumn';
import DetailPanelListFooter from './DetailPanelListFooter';

function formatProcessLabel(key) {
  const normalized = String(key || '').replace(/\\/g, '/');
  const parts = normalized.split('/');
  return parts[parts.length - 1] || key;
}

function formatTimestamp(value, { withSeconds = false, withMs = false } = {}) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  if (!withMs) {
    return date.toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      ...(withSeconds ? { second: '2-digit' } : {}),
    });
  }

  const month = date.toLocaleString([], { month: 'short' });
  const day = date.getDate();
  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  const ms = String(date.getMilliseconds()).padStart(3, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const hourStr = String(hours).padStart(2, '0');

  return `${month} ${day}, ${hourStr}:${minutes}:${seconds}.${ms} ${ampm}`;
}

function formatRowLabel(row) {
  const label = row.label || row.key || '';

  if (row.entityType === 'process' || String(label).includes('\\')) {
    return formatProcessLabel(label);
  }

  return label;
}

function getRowMetric(row, view) {
  // Rarity breakdown should display avgScore
  if (view === 'rarity-breakdown') {
    return {
      label: 'Avg Score',
      value:
        row.avgScore != null
          ? Number(row.avgScore).toFixed(2)
          : '—',
    };
  }

  // Other rarity views can continue using rarityScore
  if (view === 'rarity-occurrences') {
    if (row.isRaritySummary) {
      return {
        label: 'Rarity',
        value:
          row.rarityScore != null
            ? Number(row.rarityScore).toFixed(2)
            : '—',
      };
    }
    return {
      label: 'Severity',
      value:
        row.severity != null
          ? row.severity
          : row.eventCategory || '—',
    };
  }

  if (view?.includes('rarity')) {
    return {
      label: 'Rarity',
      value:
        row.rarityScore != null
          ? Number(row.rarityScore).toFixed(2)
          : '—',
    };
  }

  if (view === 'risk-breakdown') {
    return {
      label: 'Avg Score',
      value:
        row.avgScore != null
          ? Number(row.avgScore).toFixed(2)
          : '—',
    };
  }

  if (view?.includes('risk')) {
    const score = row.riskScore ?? row.maxRisk;
    return {
      label: 'Risk',
      value: score != null ? Number(score).toFixed(2) : '—',
    };
  }

  if (view?.includes('anomaly')) {
    return {
      label: 'Score',
      value:
        row.anomalyScore != null
          ? Number(row.anomalyScore).toFixed(2)
          : row.avgScore != null
            ? Number(row.avgScore).toFixed(2)
            : '—',
    };
  }

  if (view === 'login-users') {
    return {
      label: 'Attempts',
      value: row.count ?? row.docCount ?? '—',
    };
  }

  if (view === 'detector-list') {
    return {
      label: row.active ? 'Active' : 'Inactive',
      value: row.count ?? 0,
    };
  }

  if (view === 'baseline-list' || view === 'baseline-record') {
    return {
      label: 'Events',
      value: row.eventCount ?? row.count ?? '—',
    };
  }

  return {
    label: 'Count',
    value:
      row.count ??
      row.docCount ??
      row.occurrences ??
      '—',
  };
}

function RecordDetails({ row, view }) {
  const lines = [];

  if (row.timestamp) {
    lines.push({
      label: 'Time',
      value: formatTimestamp(row.timestamp, {
        withSeconds: true,
        withMs: true,
      }),
    });
  }

  if (row.entityType) {
    lines.push({
      label: 'Type',
      value: row.accountType || row.entityType,
    });
  }

  if (row.linkedHost) {
    lines.push({
      label: 'Computer / host',
      value: row.linkedHost,
    });
  }

  if (row.userDomain) {
    lines.push({
      label: 'Domain',
      value: row.userDomain,
    });
  }

  if (row.sampleEvent) {
    lines.push({
      label: 'Latest event',
      value: row.sampleEventCode
        ? `${row.sampleEvent} (${row.sampleEventCode})`
        : row.sampleEvent,
    });
  }

  if (row.detectorName) {
    lines.push({
      label: 'Detector',
      value: row.detectorName,
    });
  }

  if (row.riskLevel) {
    lines.push({
      label: 'Risk level',
      value: row.riskLevel,
    });
  }

  if (row.confidence != null) {
    lines.push({
      label: 'Confidence',
      value: Number(row.confidence).toFixed(1),
    });
  }

  if (row.confidenceScore != null) {
    lines.push({
      label: 'Confidence',
      value: Number(row.confidenceScore).toFixed(1),
    });
  }

  if (row.featureName) {
    lines.push({
      label: 'Feature',
      value: `${row.featureName}: ${row.featureValue ?? '—'}`,
    });
  }

  if (row.authStatus) {
    lines.push({
      label: 'Status',
      value: row.authStatus,
    });
  }

  if (row.hostName) {
    lines.push({
      label: 'Host',
      value: row.hostName,
    });
  }

  if (row.hostIp) {
    lines.push({
      label: 'Host IP',
      value: row.hostIp,
    });
  }

  if (row.username) {
    lines.push({
      label: 'User',
      value: row.username,
    });
  }

  if (row.processPath) {
    lines.push({
      label: 'Process',
      value: row.processPath,
    });
  }

  if (
    row.processCommand &&
    row.processCommand !== row.processPath
  ) {
    lines.push({
      label: 'Command',
      value: row.processCommand,
    });
  }

  if (row.sourceIp) {
    lines.push({
      label: 'Source IP',
      value: row.sourceIp,
    });
  }

  if (row.eventCategory) {
    lines.push({
      label: 'Category',
      value: row.eventCategory,
    });
  }

  if (row.eventAction) {
    lines.push({
      label: 'Action',
      value: row.eventAction,
    });
  }

  if (row.eventCode) {
    lines.push({
      label: 'Event code',
      value: row.eventCode,
    });
  }

  if (row.ruleId) {
    lines.push({
      label: 'Rule',
      value: row.ruleId,
    });
  }

  if (row.sourceType) {
    lines.push({
      label: 'Source',
      value: row.sourceType,
    });
  }

  if (row.message) {
    lines.push({
      label: 'Message',
      value: row.message,
    });
  }

  if (row.anomalyCount != null && view === 'entity-risk-list') {
    lines.push({
      label: 'Anomalies',
      value: row.anomalyCount,
    });
  }

  if (row.historicalAverage != null) {
    lines.push({
      label: 'Historical avg',
      value: row.historicalAverage,
    });
  }

  if (
    row.occurrences != null &&
    view?.includes('rarity')
  ) {
    lines.push({
      label: 'Occurrences',
      value: row.occurrences,
    });
  }

  if (row.firstSeen) {
    lines.push({
      label: 'First seen',
      value: row.firstSeen,
    });
  }

  if (row.lastSeen) {
    lines.push({
      label: 'Last seen',
      value:
        formatTimestamp(row.lastSeen) ||
        row.lastSeen,
    });
  }

  if (!lines.length) {
    return null;
  }

  return (
    <div className="mt-1.5 space-y-0.5">
      {lines.map((line) => (
        <p
          key={line.label}
          className="text-[10px] theme-text-secondary"
        >
          <span className="opacity-70">
            {line.label}:{' '}
          </span>
          {line.value}
        </p>
      ))}
    </div>
  );
}

export default function KpiDrillDownModal({
  open,
  kpi,
  stack,
  rows,
  insight,
  total,
  loading,
  loadingMore,
  hasMore,
  drillNotice,
  onClose,
  onRowClick,
  onNavigate,
  onLoadMore,
}) {
  const listRef = useRef(null);
  const sentinelRef = useRef(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener(
      'keydown',
      handleEscape
    );

    return () =>
      document.removeEventListener(
        'keydown',
        handleEscape
      );
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !hasMore) {
      return undefined;
    }

    const sentinel = sentinelRef.current;
    const root = listRef.current;

    if (!sentinel || !root) {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries.some(
            (entry) => entry.isIntersecting
          )
        ) {
          onLoadMore?.();
        }
      },
      {
        root,
        rootMargin: '80px',
        threshold: 0,
      }
    );

    observer.observe(sentinel);

    return () => observer.disconnect();
  }, [
    open,
    hasMore,
    onLoadMore,
    rows.length,
  ]);

  if (!open) {
    return null;
  }

  const currentStep =
    stack[stack.length - 1];

  const view = currentStep?.view;

  const title =
    currentStep?.title ||
    kpi?.title ||
    'Details';

  const isLeaf =
    view?.endsWith('-records') ||
    view === 'rarity-occurrences' ||
    view === 'baseline-record' ||
    currentStep?.insight;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/40 dark:bg-black/60"
        onClick={onClose}
        aria-hidden
      />

      <div
        className={`relative w-full max-w-lg shadow-2xl overflow-hidden ${panelCard}`}
      >
        <div className="p-5">

          {/* Header */}
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="min-w-0">

              {stack.length > 1 && (
                <nav className="flex flex-wrap items-center gap-1 mb-2 text-[10px] theme-text-secondary">
                  {stack.map((step, index) => (
                    <React.Fragment
                      key={`${step.view || step.clientView}-${index}`}
                    >
                      {index > 0 && (
                        <ChevronRight className="h-3 w-3 shrink-0 opacity-50" />
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          onNavigate(index)
                        }
                        className={`truncate max-w-[120px] hover:theme-text-primary transition-colors ${
                          index ===
                          stack.length - 1
                            ? 'font-semibold theme-text-primary'
                            : ''
                        }`}
                      >
                        {step.breadcrumb ||
                          step.title}
                      </button>
                    </React.Fragment>
                  ))}
                </nav>
              )}

              <h2 className="text-lg font-bold theme-text-primary">
                {title}
              </h2>

              <p className="text-[11px] theme-text-secondary mt-0.5">
                {drillNotice ||
                  currentStep?.subtitle ||
                  (total != null
                    ? `${total} total`
                    : kpi?.sub || '')}
              </p>
              {drillNotice && (
                <p className="text-[10px] theme-text-secondary mt-1 opacity-80">
                  {currentStep?.subtitle ||
                    (total != null ? `${total} total` : '')}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md theme-text-secondary hover:theme-bg-tertiary transition-colors shrink-0"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Insight */}
          {(insight ||
            currentStep?.insight) && (
            <div className="mb-4 rounded-lg border theme-border-primary theme-bg-primary p-3 space-y-2">
              {(insight ||
                currentStep?.insight)?.value !=
                null && (
                <p className="text-2xl font-bold theme-text-primary tabular-nums">
                  {(insight ||
                    currentStep?.insight).value}
                </p>
              )}

              {(insight ||
                currentStep?.insight)?.formula && (
                <p className="text-[10px] theme-text-secondary">
                  {(insight ||
                    currentStep?.insight).formula}
                </p>
              )}

              {(insight ||
                currentStep?.insight)?.source && (
                <p className="text-[10px] theme-text-secondary opacity-70">
                  Source:{' '}
                  {(insight ||
                    currentStep?.insight).source}
                </p>
              )}

              {(insight ||
                currentStep?.insight)?.sub && (
                <p className="text-[10px] theme-text-secondary">
                  {(insight ||
                    currentStep?.insight).sub}
                </p>
              )}
            </div>
          )}

          {/* Loading */}
          {loading && (
            <p className="text-[11px] theme-text-secondary py-4 text-center">
              Loading…
            </p>
          )}

          {/* Rows */}
          {!loading && (
            <ul
              ref={listRef}
              className="max-h-[360px] overflow-y-auto overflow-x-hidden space-y-2 border-t theme-border-primary pt-3"
              onScroll={(e) => {
                const el = e.currentTarget;

                if (!hasMore || loadingMore) {
                  return;
                }

                const nearBottom =
                  el.scrollTop +
                    el.clientHeight >=
                  el.scrollHeight - 64;

                if (nearBottom) {
                  onLoadMore?.();
                }
              }}
            >
              {rows.length === 0 &&
                !loadingMore && (
                  <li className="text-[11px] theme-text-secondary py-2">
                    No details available
                  </li>
                )}

              {rows.map((row) => {
                const metric =
                  getRowMetric(
                    row,
                    view
                  );

                const clickable =
                  row.drillable !== false &&
                  !isLeaf;

                const Tag = clickable
                  ? 'button'
                  : 'div';

                return (
                  <li
                    key={
                      row.id ||
                      row.key
                    }
                  >
                    <Tag
                      type={
                        clickable
                          ? 'button'
                          : undefined
                      }
                      onClick={
                        clickable
                          ? () =>
                              onRowClick(row)
                          : undefined
                      }
                      className={`text-left w-full rounded-lg border theme-border-primary theme-bg-primary p-2.5 ${
                        clickable
                          ? 'cursor-pointer hover:theme-bg-tertiary transition-colors'
                          : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">

                        <div className="min-w-0">

                          <p
                            className="text-[11px] font-semibold theme-text-primary truncate"
                            title={
                              row.label ||
                              row.key
                            }
                          >
                            {formatRowLabel(
                              row
                            )}
                          </p>

                          {row.entityType && (
                            <p className="text-[10px] theme-text-secondary capitalize mt-0.5">
                              {row.entityType}
                            </p>
                          )}

                          {row.category && (
                            <p className="text-[10px] theme-text-secondary mt-0.5">
                              {row.category}
                            </p>
                          )}

                          {row.failedAttempts !=
                            null && (
                            <p className="text-[10px] theme-text-secondary mt-1 tabular-nums">
                              {row.successfulAttempts ??
                                0}{' '}
                              ok /{' '}
                              {row.failedAttempts ??
                                0}{' '}
                              failed
                            </p>
                          )}

                          <RecordDetails
                            row={row}
                            view={view}
                          />
                        </div>

                        <DetailMetricColumn
                          label={
                            metric.label
                          }
                          value={
                            metric.value
                          }
                        />
                      </div>
                    </Tag>
                  </li>
                );
              })}

              {hasMore && (
                <li
                  ref={sentinelRef}
                  className="h-1 list-none"
                  aria-hidden
                />
              )}

              <DetailPanelListFooter
                loadingMore={
                  loadingMore
                }
              />
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}