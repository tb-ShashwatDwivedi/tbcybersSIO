import React, { useMemo } from 'react';
import { PieChart } from 'lucide-react';
import { iconWell, progressTrack } from './themeClasses';
import { RISK_DISTRIBUTION_TIERS } from '../data/aiSocKpiData';

function tierMeta(key) {
  const match = RISK_DISTRIBUTION_TIERS.find(
    (tier) => tier.key === String(key || '').toLowerCase(),
  );
  return (
    match ?? {
      key,
      label: String(key || '').replace(/^\w/, (c) => c.toUpperCase()),
      barClass: 'bg-slate-500',
      dotClass: 'bg-slate-500',
    }
  );
}

export default function RiskDistributionPanel({ distribution, loading }) {
  const rows = useMemo(() => {
    const tierMap = new Map((distribution?.tiers || []).map((tier) => [tier.key, tier.count]));
    const ordered = RISK_DISTRIBUTION_TIERS.map((tier) => ({
      ...tier,
      count: tierMap.get(tier.key) ?? 0,
    }));
    const knownKeys = new Set(RISK_DISTRIBUTION_TIERS.map((tier) => tier.key));
    const extras = (distribution?.tiers || [])
      .filter((tier) => !knownKeys.has(tier.key))
      .map((tier) => ({ ...tierMeta(tier.key), count: tier.count }));

    return [...ordered.filter((row) => row.count > 0), ...extras];
  }, [distribution]);

  const total =
    distribution?.count ??
    rows.reduce((sum, row) => sum + row.count, 0);
  const maxCount = Math.max(...rows.map((row) => row.count), 1);

  return (
    <div className="mt-4 pt-4 border-t theme-border-primary min-w-0 overflow-hidden">
      <div className="flex items-center gap-2 mb-1">
        <div className={`p-1.5 rounded-md shrink-0 ${iconWell}`}>
          <PieChart className="h-3.5 w-3.5 theme-text-secondary" />
        </div>
        <h4 className="text-[10px] font-semibold theme-text-primary">Risk Distribution</h4>
      </div>
      <p className="text-[10px] theme-text-secondary mb-3">
        {loading ? 'Loading…' : `${total} entities by risk tier`}
      </p>
      <ul className="space-y-2.5 max-h-[180px] overflow-y-auto overflow-x-hidden pr-1">
        {loading && <li className="text-[10px] theme-text-secondary">Loading…</li>}
        {!loading && rows.length === 0 && (
          <li className="text-[10px] theme-text-secondary">No distribution data</li>
        )}
        {!loading &&
          rows.map((row) => {
            const pct = total > 0 ? ((row.count / total) * 100).toFixed(1) : '0.0';
            return (
              <li key={row.key}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`h-2 w-2 rounded-full shrink-0 ${row.dotClass}`} />
                    <span className="text-[11px] theme-text-primary">{row.label}</span>
                  </div>
                  <span className="text-[11px] font-semibold theme-text-primary tabular-nums shrink-0">
                    {row.count}
                    <span className="text-[10px] font-normal theme-text-secondary ml-1">
                      ({pct}%)
                    </span>
                  </span>
                </div>
                <div className={`h-1.5 rounded-full overflow-hidden ${progressTrack}`}>
                  <div
                    className={`h-full rounded-full transition-all ${row.barClass}`}
                    style={{ width: `${(row.count / maxCount) * 100}%` }}
                  />
                </div>
              </li>
            );
          })}
      </ul>
    </div>
  );
}
