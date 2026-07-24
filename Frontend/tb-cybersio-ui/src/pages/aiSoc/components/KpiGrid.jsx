import React, { useMemo } from 'react';
import KpiCard from './KpiCard';
import KpiSectionHeader, { countKpiWarnings } from './KpiSectionHeader';
import BarMetricRows from './BarMetricRows';

export default function KpiGrid({
  kpis,
  onKpiClick,
  searchQuery = '',
  mitreMetrics,
  freqRulesMetrics,
  metricsLoading,
}) {
  const filteredKpis = searchQuery
    ? kpis.filter(
        (k) =>
          k.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (k.source && k.source.toLowerCase().includes(searchQuery.toLowerCase())),
      )
    : kpis;

  const tacticRows = useMemo(() => {
    const tactics = mitreMetrics?.Top_tactics || mitreMetrics?.data?.Top_tactics || [];
    return tactics.map((item) => ({
      key: item.key,
      label: item.key,
      count: Number(item.doc_count) || 0,
    }));
  }, [mitreMetrics]);

  const ruleRows = useMemo(
    () =>
      (freqRulesMetrics?.agent_details || []).map((item) => ({
        key: item.key,
        label: `Rule ${item.key}`,
        count: Number(item.doc_count) || 0,
      })),
    [freqRulesMetrics],
  );

  const mitreTotal = tacticRows.reduce((sum, row) => sum + row.count, 0);

  if (!filteredKpis.length) return null;

  return (
    <section className="rounded-xl p-4 border theme-border-primary theme-bg-secondary">
      <KpiSectionHeader
        title="Incident Analytics"
        kpiCount={filteredKpis.length}
        warningCount={countKpiWarnings(filteredKpis)}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {filteredKpis.map((kpi) => (
          <KpiCard key={kpi.id} kpi={kpi} onClick={onKpiClick} />
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 pt-4 border-t theme-border-primary">
        <BarMetricRows
          title="Top MITRE Tactics"
          // subtitle={metricsLoading ? 'Loading…' : `${mitreTotal} tactic matches`}
          rows={tacticRows}
          loading={metricsLoading}
          barClass="bg-violet-500"
          labelWidth="w-[100px]"
          maxHeight="max-h-[160px]"
        />
        <BarMetricRows
          title="Rules Matched"
          // subtitle={
            // metricsLoading ? 'Loading…' : `${freqRulesMetrics?.totalHits ?? 0} total rule hits`
          // }
          rows={ruleRows}
          loading={metricsLoading}
          barClass="bg-orange-500"
          labelWidth="w-[72px]"
          maxHeight="max-h-[160px]"
        />
      </div>
    </section>
  );
}
