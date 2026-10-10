import { TrendingUp, TrendingDown, ArrowRight, Info } from 'lucide-react';
import { Sparkline, Donut, Gauge, SeverityBars, ProgressBar } from './Charts';

const statusDot = {
  critical: 'bg-red-500',
  warning: 'bg-amber-500',
  normal: 'bg-emerald-500',
  elevated: 'bg-sky-500',
};

function mainValue(kpi) {
  if (kpi.displayValue != null && kpi.displayValue !== '') return kpi.displayValue;
  const val = Number(kpi.value) || 0;
  if (kpi.unit === '%' || kpi.widget === 'percentage') return `${val}%`;
  return val.toLocaleString();
}

export function KPICard({ kpi, onClick, onSeverityBarClick }) {
  const sparkColor =
    kpi.status === 'critical'
      ? '#ef4444'
      : kpi.status === 'warning'
        ? '#f59e0b'
        : kpi.status === 'elevated'
          ? '#38bdf8'
          : '#22c55e';

  const handleSeverityBar = onSeverityBarClick
    ? (severity) => onSeverityBarClick(kpi, severity)
    : undefined;
  const barOnly = kpi.visualType === 'severity-bars' && kpi.kpiKey !== 'all-scanner-vulns';

  return (
    <div
      role={barOnly ? undefined : 'button'}
      tabIndex={barOnly ? undefined : 0}
      onClick={barOnly ? undefined : onClick}
      onKeyDown={barOnly ? undefined : (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      title={kpi.description || undefined}
      className={`group relative text-left rounded-xl border theme-border-primary theme-bg-primary p-4 transition-all duration-300 ${
        barOnly
          ? ''
          : 'hover:border-sky-500/30 hover:theme-bg-tertiary hover:shadow-lg hover:shadow-sky-500/5 cursor-pointer'
      }`}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-[9px] font-bold theme-text-tertiary tabular-nums">{kpi.number}</span>
          <span className={`w-1.5 h-1.5 rounded-full ${statusDot[kpi.status] || statusDot.elevated}`} />
        </div>
        {/* {Number(kpi.change) !== 0 && kpi.trend !== 'flat' ? (
          <div
            className={`flex items-center gap-0.5 text-[10px] font-semibold tabular-nums ${
              kpi.trend === 'up' ? 'text-red-400' : 'text-emerald-400'
            }`}
          >
            {kpi.trend === 'up' ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
            {kpi.change > 0 ? '+' : ''}
            {kpi.change}%
          </div>
        ) : (
          <span className="text-[10px] theme-text-tertiary tabular-nums">—</span>
        )} */}
      </div>
      <h3 className="text-xs font-medium theme-text-secondary leading-tight min-h-[2rem] mb-2 flex items-start gap-1">
        <span>{kpi.title}</span>
        {kpi.description && (
          <Info className="w-3 h-3 mt-px shrink-0 theme-text-tertiary group-hover:text-sky-400 transition-colors" aria-hidden="true" />
        )}
      </h3>
      <div className="mb-3">
        <KpiVisual kpi={kpi} sparkColor={sparkColor} mainValue={mainValue(kpi)} onSeverityBarClick={handleSeverityBar} />
      </div>
      {!barOnly && (
        <div className="flex items-center justify-between pt-2 border-t theme-border-primary">
          <span className="text-[10px] theme-text-secondary group-hover:text-sky-400 transition-colors">{kpi.footer}</span>
          <ArrowRight className="w-3 h-3 theme-text-tertiary group-hover:text-sky-400 group-hover:translate-x-0.5 transition-all" />
        </div>
      )}
    </div>
  );
}

function KpiVisual({ kpi, sparkColor, mainValue, onSeverityBarClick }) {
  const val = Number(kpi.value) || 0;
  const spark = kpi.sparkline?.length ? kpi.sparkline : [0];
  const visual = kpi.visualType || (kpi.widget === 'percentage' ? 'donut' : kpi.widget === 'gauge' ? 'baseline-indicator' : 'number-trend');

  if (visual === 'donut' || (kpi.widget === 'percentage' && visual !== 'percentage-bars')) {
    const open = kpi.meta?.open ?? 0;
    const closed = kpi.meta?.closed ?? 0;
    return (
      <div className="flex items-center gap-3">
        <Donut percentage={Math.min(val, 100)} size={64} strokeWidth={6} color="#f59e0b" label={mainValue} />
        <div className="flex-1 min-w-0 text-[10px] theme-text-secondary space-y-0.5">
          {open + closed > 0 && (
            <>
              <div>Open: {open}</div>
              <div>Closed: {closed}</div>
            </>
          )}
          <Sparkline data={spark} stroke={sparkColor} fill="rgba(245,158,11,0.1)" />
        </div>
      </div>
    );
  }

  if (visual === 'percentage-outliers') {
    return (
      <div className="flex items-center gap-3">
        <Donut percentage={Math.min(val, 100)} size={64} strokeWidth={6} color="#f59e0b" label={mainValue} />
        <div className="text-[10px] theme-text-secondary">
          <div>High Risk: {kpi.meta?.highRisk ?? '—'}</div>
          <div>Outliers: {kpi.meta?.outliers ?? '—'}</div>
        </div>
      </div>
    );
  }

  if (visual === 'mitre-count') {
    const uniq =
      kpi.meta?.uniqueTechniques ?? kpi.meta?.uniqueTactics ?? null;
    return (
      <div>
        <div className="flex items-baseline gap-2 mb-2">
          <span className="text-3xl font-bold theme-text-primary tabular-nums">{mainValue}</span>
          {kpi.unit && <span className="text-xs theme-text-secondary">{kpi.unit}</span>}
        </div>
        {uniq != null && (
          <p className="text-[10px] theme-text-tertiary mb-1.5 tabular-nums">
            {kpi.meta?.uniqueTechniques != null
              ? `${uniq} distinct technique${uniq === 1 ? '' : 's'}`
              : `${uniq} distinct tactic${uniq === 1 ? '' : 's'}`}
          </p>
        )}
        <div className="flex flex-wrap gap-1">
          {(kpi.tags || []).map((t) => (
            <span key={t} className="text-[9px] px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-300 border border-sky-500/20 font-mono">
              {t}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (visual === 'severity-bars') {
    const sev = kpi.meta || {};
    return (
      <div>
        <div className="flex items-baseline gap-2 mb-2">
          <span className="text-2xl font-bold theme-text-primary tabular-nums">{mainValue}</span>
          <span className="text-xs theme-text-secondary">{kpi.unit}</span>
        </div>
        <SeverityBars
          data={[
            { label: 'Crit', count: sev.critical || 0, color: '#ef4444', severity: 'critical' },
            { label: 'High', count: sev.high || 0, color: '#f97316', severity: 'high' },
          ]}
          onBarClick={onSeverityBarClick}
        />
      </div>
    );
  }

  if (visual === 'percentage-bars') {
    const bars = kpi.bars || [];
    const max = Math.max(...bars.map((b) => b.value), 1);
    return (
      <div>
        <div className="text-2xl font-bold theme-text-primary tabular-nums mb-2">{mainValue}</div>
        <div className="space-y-1.5">
          {bars.map((b) => (
            <ProgressBar key={b.label} label={b.label} value={b.value} max={100} color={b.color} rightLabel={`${b.value}%`} />
          ))}
        </div>
      </div>
    );
  }

  if (visual === 'line-chart' || visual === 'timeline') {
    return (
      <div>
        <div className="flex items-baseline gap-2 mb-1">
          <span className="text-3xl font-bold theme-text-primary tabular-nums">{mainValue}</span>
          {kpi.unit && <span className="text-xs theme-text-secondary">{kpi.unit}</span>}
        </div>
        {val > 0 && spark.some((v) => v > 0) ? (
          <Sparkline
            data={spark}
            stroke={sparkColor}
            fill="rgba(56,189,248,0.12)"
            width={120}
            height={36}
          />
        ) : null}
      </div>
    );
  }

  if (visual === 'score-rank') {
    return (
      <div>
        <div className="flex items-baseline gap-2 mb-1">
          <span className="text-3xl font-bold theme-text-primary tabular-nums">{mainValue}</span>
          {kpi.unit && <span className="text-xs theme-text-secondary">{kpi.unit}</span>}
        </div>
        {val > 0 && spark.some((v) => v > 0) ? (
          <Sparkline
            data={spark}
            stroke={sparkColor}
            fill="rgba(56,189,248,0.12)"
            width={120}
            height={36}
          />
        ) : null}
      </div>
    );
  }

  if (visual === 'baseline-indicator' || kpi.widget === 'gauge') {
    return (
      <div className="flex items-center gap-3">
        <Gauge value={Math.min(val, 100)} max={100} size={80} label={kpi.unit?.startsWith('T') ? kpi.unit : undefined} />
        <div>
          <div className="text-2xl font-bold theme-text-primary tabular-nums">{mainValue}</div>
          {kpi.unit && !kpi.unit.startsWith('T') && <div className="text-xs theme-text-secondary">{kpi.unit}</div>}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-bold theme-text-primary tabular-nums">{mainValue}</span>
        {kpi.unit && kpi.unit !== '%' && !String(kpi.unit).startsWith('T') && (
          <span className="text-xs theme-text-secondary">{kpi.unit}</span>
        )}
        {kpi.unit?.startsWith('T') && <span className="text-xs theme-text-secondary font-mono">{kpi.unit}</span>}
      </div>
      {val > 0 && spark.some((v) => v > 0) ? (
        <div className="mt-1">
          <Sparkline data={spark} stroke={sparkColor} fill={`rgba(56,189,248,0.1)`} />
        </div>
      ) : null}
    </div>
  );
}

function KpiSkeleton() {
  return (
    <div className="rounded-xl border theme-border-primary theme-bg-primary p-4 animate-pulse min-h-[140px]">
      <div className="h-3 w-8 v2-fill-muted rounded mb-3" />
      <div className="h-3 w-full v2-fill-subtle rounded mb-4" />
      <div className="h-8 w-16 v2-fill-muted rounded mb-3" />
      <div className="h-6 w-full v2-fill-subtle rounded" />
    </div>
  );
}

export function KPIGrid({ kpis, loading, onKpiClick, onSeverityBarClick }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <h2 className="text-sm font-semibold theme-text-primary flex items-center gap-2">
          <span className="w-1 h-4 rounded-full bg-sky-500" />
          Security KPIs
        </h2>
      </div>
      <div className="ai-soc-v2-kpi-grid">
        {loading && kpis.length === 0
          ? SECURITY_KPI_PLACEHOLDER_IDS.map((n) => <KpiSkeleton key={n} />)
          : kpis.length === 0
            ? (
              <p className="col-span-full text-xs theme-text-secondary py-6 text-center">
                No security KPIs available for this window.
              </p>
            )
            : kpis.map((kpi) => (
                <KPICard
                  key={kpi.kpiKey || `${kpi.number}-${kpi.title}`}
                  kpi={kpi}
                  onClick={() => onKpiClick(kpi)}
                  onSeverityBarClick={onSeverityBarClick}
                />
              ))}
        {loading &&
          kpis.length > 0 &&
          kpis.length < 12 &&
          Array.from({ length: 12 - kpis.length }, (_, i) => <KpiSkeleton key={`sk-${i}`} />)}
      </div>
    </div>
  );
}

const SECURITY_KPI_PLACEHOLDER_IDS = [
  '01', '03', '04', '06', '07', '08', '09', '11', '12', '13', '14', '15',
];
