import React, { useCallback, useMemo, useState } from 'react';
import KpiCard from './KpiCard';
import KpiSectionHeader, { countKpiWarnings } from './KpiSectionHeader';
import RiskDetailPanel from './RiskDetailPanel';
import RiskDistributionPanel from './RiskDistributionPanel';
import useAiSocPagedDetail from '../hooks/useAiSocPagedDetail';
import {
  AI_SOC_PAGE_LIMIT,
  fetchSocAiTopRiskEntities,
  fetchSocAiTopRiskHosts,
  fetchSocAiTopRiskUsers,
  fetchSocAiTopRiskProcesses,
} from '../../../components/api/apiHelpers';

const RISK_DETAIL_CONFIG = {
  'top-risk-entities': {
    metricsKey: 'entities',
    metricKey: 'topRiskEntities',
    type: 'entities',
    rowsKey: 'entities',
    fetchPage: fetchSocAiTopRiskEntities,
  },
  'top-risk-hosts': {
    metricsKey: 'hosts',
    metricKey: 'topRiskHosts',
    type: 'buckets',
    rowsKey: 'buckets',
    bucketLabel: 'host',
    fetchPage: fetchSocAiTopRiskHosts,
  },
  'top-risk-users': {
    metricsKey: 'users',
    metricKey: 'topRiskUsers',
    type: 'buckets',
    rowsKey: 'buckets',
    bucketLabel: 'user',
    fetchPage: fetchSocAiTopRiskUsers,
  },
  'top-risk-processes': {
    metricsKey: 'processes',
    metricKey: 'topRiskProcesses',
    type: 'buckets',
    rowsKey: 'buckets',
    bucketLabel: 'process',
    fetchPage: fetchSocAiTopRiskProcesses,
  },
};

export default function RiskKpiGrid({
  kpis,
  riskMetrics,
  riskDistribution,
  metricsLoading,
  dateFrom,
  dateTo,
  onDetailSessionChange,
  silentRefreshTick = 0,
  hardRefreshTick = 0,
}) {
  const [selectedKpi, setSelectedKpi] = useState(null);

  const config = selectedKpi ? RISK_DETAIL_CONFIG[selectedKpi.id] : null;
  const seedData = config ? riskMetrics?.[config.metricsKey] : null;
  const seedRows = useMemo(
    () => seedData?.[config?.rowsKey] ?? [],
    [seedData, config?.rowsKey],
  );
  const seedPagination = seedData?.pagination ?? null;
  const seedTotal = seedData?.count;

  const fetchPage = useCallback(
    async (page) => {
      if (!config?.fetchPage || !dateFrom || !dateTo) return null;
      const result = await config.fetchPage(dateFrom, dateTo, {
        page,
        limit: AI_SOC_PAGE_LIMIT,
      });
      if (!result) return null;
      return {
        rows: result[config.rowsKey] ?? [],
        pagination: result.pagination,
      };
    },
    [config, dateFrom, dateTo],
  );

  const { rows, total, hasMore, loadingMore, handleListScroll, listRef, sentinelRef } =
    useAiSocPagedDetail({
      open: Boolean(selectedKpi && config),
      seedKey: selectedKpi?.id ?? null,
      metricKey: config?.metricKey ?? null,
      seedRows,
      seedTotal,
      seedPagination,
      fetchPage: config ? fetchPage : undefined,
      onSessionChange: onDetailSessionChange,
      silentRefreshTick,
      hardRefreshTick,
    });

  const detail = useMemo(() => {
    if (!selectedKpi || !config) return null;
    return {
      title: selectedKpi.title,
      type: config.type,
      total,
      bucketLabel: selectedKpi.bucketLabel || config.bucketLabel,
      rows,
    };
  }, [selectedKpi, config, total, rows]);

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
        <KpiSectionHeader
          title="Risk Intelligence"
          kpiCount={kpis.length}
          warningCount={countKpiWarnings(kpis)}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {kpis.map((kpi) => (
            <KpiCard key={kpi.id} kpi={kpi} onClick={handleKpiClick} />
          ))}
        </div>

        <RiskDistributionPanel distribution={riskDistribution} loading={metricsLoading} />
      </section>

      {detail && (
        <RiskDetailPanel
          detail={detail}
          onClose={handleCloseDetail}
          onListScroll={handleListScroll}
          loadingMore={loadingMore}
          hasMore={hasMore}
          listRef={listRef}
          sentinelRef={sentinelRef}
        />
      )}
    </>
  );
}
