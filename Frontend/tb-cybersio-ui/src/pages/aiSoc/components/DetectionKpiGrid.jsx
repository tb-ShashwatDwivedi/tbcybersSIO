import React, { useMemo } from 'react';
import KpiCard from './KpiCard';
import BarMetricRows from './BarMetricRows';

function formatDetectorLabel(key) {
  return String(key || '').replace(/_v\d+$/, '').replace(/_/g, ' ');
}

export default function DetectionKpiGrid({ kpis, detectorPerformance, metricsLoading }) {
  const detectorRows = useMemo(
    () =>
      (detectorPerformance?.detectors || []).map((item) => {
        const avgScore = Number(item.avgScore) || 0;
        return {
          key: item.key,
          label: formatDetectorLabel(item.key),
          count: Number(item.docCount) || 0,
          displayValue: avgScore.toFixed(2),
        };
      }),
    [detectorPerformance],
  );

  if (!kpis?.length) return null;

  return (
    <section className="rounded-xl p-4 border theme-border-primary theme-bg-secondary overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {kpis.map((kpi) => (
          <KpiCard key={kpi.id} kpi={kpi} />
        ))}
      </div>

      <div className="mt-4 pt-4 border-t theme-border-primary min-w-0 overflow-hidden">
        <BarMetricRows
          title="Detector Performance"
          subtitle="Value: avg score"
          rows={detectorRows}
          loading={metricsLoading}
          barClass="bg-sky-500"
          labelWidth="w-[100px]"
          valueWidth="w-12"
          maxHeight="max-h-[180px]"
        />
      </div>
    </section>
  );
}
