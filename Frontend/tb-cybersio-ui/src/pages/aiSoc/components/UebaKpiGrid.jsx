import React, { useCallback, useMemo, useState } from 'react';
import KpiCard from './KpiCard';
import RarityDetailPanel from './RarityDetailPanel';

const RARITY_DETAIL_KEYS = {
  'extremely-rare-events': 'extremelyRare',
  'rare-users': 'rareUsers',
  'rare-hosts': 'rareHosts',
  'rare-processes': 'rareProcesses',
  'rare-ips': 'rareIPs',
};

function buildDetailFromKpi(kpi, uebaMetrics) {
  if (!kpi?.clickable) return null;
  const dataKey = RARITY_DETAIL_KEYS[kpi.id];
  const data = uebaMetrics?.[dataKey];
  if (!data) return null;

  return {
    title: kpi.title,
    total: data.count ?? data.items?.length ?? 0,
    rows: data.items ?? [],
  };
}

export default function UebaKpiGrid({ kpis, uebaMetrics }) {
  const [selectedKpi, setSelectedKpi] = useState(null);

  const detail = useMemo(
    () => buildDetailFromKpi(selectedKpi, uebaMetrics),
    [selectedKpi, uebaMetrics],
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

      {detail && <RarityDetailPanel detail={detail} onClose={handleCloseDetail} />}
    </>
  );
}
