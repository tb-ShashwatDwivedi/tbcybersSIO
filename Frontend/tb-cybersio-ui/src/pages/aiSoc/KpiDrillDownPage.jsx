import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
    ChevronRight,
    ChevronLeft,
    ArrowLeft,
} from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { buildDateRangeParams } from '../../hooks/dashboardTimeframe';
import DetailMetricColumn from './components/DetailMetricColumn';
import DetailPanelListFooter from './components/DetailPanelListFooter';
import useKpiDrillDown from './hooks/useKpiDrillDown';
import {
    fetchIncidentStatsByPeriod,
    fetchIncidentAgingByPeriod,
} from '../../components/api/apiHelpers';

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
    if (view === 'rarity-breakdown') {
        return {
            label: 'Avg Score',
            value:
                row.avgScore != null
                    ? Number(row.avgScore).toFixed(2)
                    : '—',
        };
    }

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
    if(view === 'baseline-record') {
        return {
            label: 'Event count',
            value:
                row.
                event_count != null
                    ? Number(row.
                        event_count ?? 0)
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
    console.log('row', row);
    console.log('view', view);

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
            value: formatTimestamp(row.firstSeen)||row.firstSeen,
        });
    }

    if (row.lastSeen || row.last_seen) {
        lines.push({
            label: 'Last seen',
            value:
                formatTimestamp(row.lastSeen) || formatTimestamp(row.last_seen)||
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

function useIncidentDashboardContext(timeframeId) {
    const [incidentsMetrics, setIncidentsMetrics] = React.useState(null);
    const [incidentAging, setIncidentAging] = React.useState(null);
    const [incidentBySeverity, setIncidentBySeverity] = React.useState(null);
    const [loading, setLoading] = React.useState(true);
    const [incidentByStatus, setIncidentByStatus] = React.useState(null);

    useEffect(() => {
        let cancelled = false;
        async function load() {
            setLoading(true);
            try {
                const [incidentsResult, agingResult] = await Promise.allSettled([
                    fetchIncidentStatsByPeriod(timeframeId),
                    fetchIncidentAgingByPeriod(timeframeId),
                ]);

                if (cancelled) return;

                if (incidentsResult.status === 'fulfilled' && incidentsResult.value) {
                    const val = incidentsResult.value;
                    setIncidentsMetrics(val);
                    if (val && typeof val === 'object' && !Array.isArray(val)) {
                        setIncidentBySeverity(
                            val.status && typeof val.status === 'object' ? val.status : null,
                        );
                    }
                    setIncidentByStatus(
                        val.status && typeof val.status === 'object' ? val.status : null,
                    );
                }

                if (agingResult.status === 'fulfilled' && agingResult.value) {
                    setIncidentAging(agingResult.value);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        load();
        return () => {
            cancelled = true;
        };
    }, [timeframeId]);

    return useMemo(
        () => ({
            incidents: incidentsMetrics,
            efficiency: null,
            incidentAging,
            incidentByStatus,
            incidentBySeverity,
            loading,
        }),
        [incidentsMetrics, incidentAging, incidentByStatus, incidentBySeverity, loading],
    );
}

export default function KpiDrillDownPage() {
    const navigate = useNavigate();
    const location = useLocation();
    const listRef = useRef(null);
    const sentinelRef = useRef(null);

    const state = location.state || {};
    const initialKpi = state.kpi;
    const initialStep = state.step;
    const initialStepKpi = state.stepKpi;
    const initialTimeframe = state.timeframeId || '24h';
    const initialDateFrom = state.dateFrom;
    const initialDateTo = state.dateTo;
    const [searchParams] = useSearchParams()
    const timeRange = searchParams.get('timeRange')
    const drillDateRange = useMemo(() => {
        if (initialDateFrom && initialDateTo) {
            return { date_from: initialDateFrom, date_to: initialDateTo };
        }
        return buildDateRangeParams(initialTimeframe);
    }, [initialTimeframe, initialDateFrom, initialDateTo]);

    const dateFrom = drillDateRange.date_from;
    const dateTo = drillDateRange.date_to;

    const dashboardContextRaw = useIncidentDashboardContext(initialTimeframe);
    const dashboardContext = useMemo(
        () => ({
            incidents: dashboardContextRaw.incidents,
            efficiency: dashboardContextRaw.efficiency,
            incidentAging: dashboardContextRaw.incidentAging,
            incidentByStatus: dashboardContextRaw.incidentByStatus,
            incidentBySeverity: dashboardContextRaw.incidentBySeverity,
        }),
        [dashboardContextRaw],
    );

    const drillDown = useKpiDrillDown({
        dateFrom,
        dateTo,
        dashboardContext,
    });

    useEffect(() => {
        if (initialStep) {
            drillDown.openStep(initialStep, { kpi: initialStepKpi });
        } else if (initialKpi) {
            drillDown.openKpi(initialKpi);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const {
        stack,
        rows,
        insight,
        total,
        loading,
        loadingMore,
        hasMore,
        drillNotice,
        drillIntoRow,
        navigateTo,
        loadMore,
        kpi,
    } = drillDown;

    useEffect(() => {
        if (!hasMore) {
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
                    loadMore?.();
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
        hasMore,
        loadMore,
        rows.length,
    ]);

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

    const handleBackToDashboard = useCallback(() => {
        navigate(`/cybersio/ai-soc?timeRange=${timeRange}`, {
            replace: true,
            state: { timeframeId: initialTimeframe, fromDrillDown: true },
        });
    }, [navigate, initialTimeframe]);

    const handleBackOneLevel = useCallback(() => {
        if (stack.length > 1) {
            navigateTo(stack.length - 2);
        } else {
            handleBackToDashboard();
        }
    }, [stack.length, navigateTo, handleBackToDashboard]);

    return (
        <div className="-m-6 -mt-3 px-3 pt-0 pb-4 min-h-full w-full theme-text-primary">
            <header className="sticky top-0 z-40 -mx-3 px-3 py-3 mb-3 backdrop-blur-md theme-bg-primary/80 border-b theme-border-primary">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                        {stack.length > 0 && (
                            <nav className="flex flex-wrap items-center gap-1 mb-1.5 text-[10px] theme-text-secondary">
                                <button
                                    type="button"
                                    onClick={handleBackToDashboard}
                                    className="truncate max-w-[140px] hover:theme-text-primary transition-colors"
                                >
                                    AI SOC Dashboard
                                </button>
                                {stack.map((step, index) => (
                                    <React.Fragment
                                        key={`${step.view || step.clientView}-${index}`}
                                    >
                                        <ChevronRight className="h-3 w-3 shrink-0 opacity-50" />
                                        <button
                                            type="button"
                                            onClick={() =>
                                                navigateTo(index)
                                            }
                                            className={`truncate max-w-[180px] hover:theme-text-primary transition-colors ${index ===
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

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={handleBackToDashboard}
                                className="p-1 rounded-md theme-text-secondary hover:theme-bg-tertiary transition-colors shrink-0"
                                title="Back to Dashboard"
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </button>
                            {stack.length > 1 && (
                                <button
                                    type="button"
                                    onClick={handleBackOneLevel}
                                    className="p-1 rounded-md theme-text-secondary hover:theme-bg-tertiary transition-colors shrink-0"
                                    title="Up one level"
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                </button>
                            )}

                            <div className="min-w-0">
                                <h1 className="text-base font-semibold leading-tight theme-text-primary truncate">
                                    {title}
                                </h1>
                                <p className="text-[10px] leading-tight theme-text-secondary mt-0.5 truncate">
                                    {drillNotice ||
                                        currentStep?.subtitle ||
                                        (total != null
                                            ? `${total} total`
                                            : kpi?.sub || 'Drill-down details')}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </header>

            <div className="w-full">
                {drillNotice && (
                    <div className="mb-3 rounded-lg border theme-border-primary theme-bg-primary/60 px-3 py-2">
                        <p className="text-[10px] theme-text-secondary">
                            {drillNotice}
                        </p>
                        <p className="text-[10px] theme-text-secondary mt-0.5 opacity-80">
                            {currentStep?.subtitle ||
                                (total != null ? `${total} total` : '')}
                        </p>
                    </div>
                )}

                {(insight ||
                    currentStep?.insight) && (
                        <div className="mb-3 rounded-lg border theme-border-primary theme-bg-primary p-3 space-y-2">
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

                {loading && (
                    <p className="text-[11px] theme-text-secondary py-8 text-center">
                        Loading…
                    </p>
                )}

                {!loading && (
                    <ul
                        ref={listRef}
                        className="overflow-y-auto overflow-x-hidden space-y-2"
                        style={{ maxHeight: 'calc(100vh - 220px)' }}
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
                                loadMore?.();
                            }
                        }}
                    >
                        {rows.length === 0 &&
                            !loadingMore && (
                                <li className="text-[11px] theme-text-secondary py-4 rounded-lg border theme-border-primary theme-bg-primary/60 px-3">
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
                                                    drillIntoRow(row)
                                                : undefined
                                        }
                                        className={`text-left w-full rounded-lg border theme-border-primary theme-bg-primary p-3 ${clickable
                                            ? 'cursor-pointer hover:theme-bg-tertiary transition-colors'
                                            : ''
                                            }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">

                                            <div className="min-w-0">

                                                <p
                                                    className="text-sm font-semibold theme-text-primary truncate"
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

                                                {/* {row.failedAttempts !=
                                                    null && (
                                                        <p className="text-[10px] theme-text-secondary mt-1 tabular-nums">
                                                            {row.successfulAttempts ??
                                                                0}{' '}
                                                            ok /{' '}
                                                            {row.failedAttempts ??
                                                                0}{' '}
                                                            failed
                                                        </p>
                                                    )} */}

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
    );
}
