import React, { useCallback, useMemo, useState } from 'react';
import KpiCard from './KpiCard';
import RiskDetailPanel from './RiskDetailPanel';
import RiskDistributionPanel from './RiskDistributionPanel';

function buildDetailFromKpi(kpi, riskMetrics) {
  if (!kpi) return null;

  if (kpi.id === 'top-risk-entities') {
    const data = riskMetrics?.entities;
    return {
      title: kpi.title,
      type: 'entities',
      total: data?.count ?? data?.entities?.length ?? 0,
      rows: data?.entities ?? [],
    };
  }

  const bucketMap = {
    'top-risk-hosts': riskMetrics?.hosts,
    'top-risk-users': riskMetrics?.users,
    'top-risk-processes': riskMetrics?.processes,
  };
  const data = bucketMap[kpi.id];
  if (!data) return null;

  return {
    title: kpi.title,
    type: 'buckets',
    total: data.count ?? data.buckets?.length ?? 0,
    bucketLabel: kpi.bucketLabel,
    rows: data.buckets ?? [],
  };
}

export default function RiskKpiGrid({ kpis, riskMetrics, riskDistribution, metricsLoading }) {
  const [selectedKpi, setSelectedKpi] = useState(null);

  const detail = useMemo(
    () => buildDetailFromKpi(selectedKpi, riskMetrics),
    [selectedKpi, riskMetrics],
  );

  const handleKpiClick = useCallback((kpi) => {
    setSelectedKpi(kpi);
  }, []);

  const handleCloseDetail = useCallback(() => {
    setSelectedKpi(null);
  }, []);

  if (!kpis?.length) return null;

  return (
    <>
      <section className="rounded-xl p-4 border theme-border-primary theme-bg-secondary overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {kpis.map((kpi) => (
            <KpiCard key={kpi.id} kpi={kpi} onClick={handleKpiClick} />
          ))}
        </div>

        <RiskDistributionPanel distribution={riskDistribution} loading={metricsLoading} />
      </section>

      {detail && <RiskDetailPanel detail={detail} onClose={handleCloseDetail} />}
    </>
  );
}
