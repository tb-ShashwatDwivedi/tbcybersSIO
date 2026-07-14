import React, { useCallback, useMemo, useState } from 'react';
import KpiCard from './KpiCard';
import AnomalyDetailPanel from './AnomalyDetailPanel';

const ANOMALY_DETAIL_KEYS = {
  'top-anomalous-users': 'topAnomalousUsers',
  'top-anomalous-hosts': 'topAnomalousHosts',
  'top-anomalous-processes': 'topAnomalousProcesses',
  'unusual-login-attempt': 'loginAttempts',
};

function buildDetailFromKpi(kpi, baselineAnomalyMetrics) {
  if (!kpi?.clickable) return null;
  const dataKey = ANOMALY_DETAIL_KEYS[kpi.id];
  const data = baselineAnomalyMetrics?.[dataKey];
  if (!data) return null;

  return {
    title: kpi.title,
    total: data.count ?? data.buckets?.length ?? 0,
    bucketLabel: kpi.bucketLabel,
    rows: data.buckets ?? [],
  };
}

export default function BaselineAnomalyKpiGrid({ kpis, baselineAnomalyMetrics }) {
  const [selectedKpi, setSelectedKpi] = useState(null);

  const detail = useMemo(
    () => buildDetailFromKpi(selectedKpi, baselineAnomalyMetrics),
    [selectedKpi, baselineAnomalyMetrics],
  );

  const handleKpiClick = useCallback((kpi) => {
    if (kpi.clickable) setSelectedKpi(kpi);
  }, []);

  const handleCloseDetail = useCallback(() => {
    setSelectedKpi(null);
  }, []);

  if (!kpis?.length) return null;

  return (
    <>
      <section className="rounded-xl p-4 border theme-border-primary theme-bg-secondary overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {kpis.map((kpi) => (
            <KpiCard
              key={kpi.id}
              kpi={kpi}
              onClick={kpi.clickable ? handleKpiClick : undefined}
            />
          ))}
        </div>
      </section>

      {detail && <AnomalyDetailPanel detail={detail} onClose={handleCloseDetail} />}
    </>
  );
}
