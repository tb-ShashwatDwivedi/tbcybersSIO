import React, { useCallback, useMemo, useState } from 'react';
import KpiCard from './KpiCard';
import KpiSectionHeader, { countKpiWarnings } from './KpiSectionHeader';
import AnomalyDetailPanel from './AnomalyDetailPanel';
import useAiSocPagedDetail from '../hooks/useAiSocPagedDetail';
import {
  AI_SOC_PAGE_LIMIT,
  fetchSocAiTopAnomalousUsers,
  fetchSocAiTopAnomalousHosts,
  fetchSocAiTopAnomalousProcesses,
  fetchSocAiLoginAttempts,
} from '../../../components/api/apiHelpers';

const ANOMALY_DETAIL_CONFIG = {
  'top-anomalous-users': {
    dataKey: 'topAnomalousUsers',
    metricKey: 'topAnomalousUsers',
    fetchPage: fetchSocAiTopAnomalousUsers,
    paginated: true,
  },
  'top-anomalous-hosts': {
    dataKey: 'topAnomalousHosts',
    metricKey: 'topAnomalousHosts',
    fetchPage: fetchSocAiTopAnomalousHosts,
    paginated: true,
  },
  'top-anomalous-processes': {
    dataKey: 'topAnomalousProcesses',
    metricKey: 'topAnomalousProcesses',
    fetchPage: fetchSocAiTopAnomalousProcesses,
    paginated: true,
  },
  'unusual-login-attempt': {
    dataKey: 'loginAttempts',
    metricKey: 'loginAttempts',
    fetchPage: fetchSocAiLoginAttempts,
    paginated: true,
  },
};

export default function BaselineAnomalyKpiGrid({
  kpis,
  baselineAnomalyMetrics,
  dateFrom,
  dateTo,
  onDetailSessionChange,
  silentRefreshTick = 0,
  hardRefreshTick = 0,
}) {
  const [selectedKpi, setSelectedKpi] = useState(null);

  const config = selectedKpi ? ANOMALY_DETAIL_CONFIG[selectedKpi.id] : null;
  const seedData = config ? baselineAnomalyMetrics?.[config.dataKey] : null;
  const seedRows = useMemo(() => seedData?.buckets ?? [], [seedData]);
  const seedTotal = useMemo(() => {
    if (!seedData) return undefined;
    // Login card uses total_attempts; modal list total should stay unique users.
    if (config?.metricKey === 'loginAttempts') {
      return seedData.uniqueUsers ?? seedData.pagination?.total ?? seedData.count;
    }
    return seedData.count;
  }, [config?.metricKey, seedData]);

  const seedPagination = useMemo(() => {
    if (!config) return null;
    return seedData?.pagination ?? null;
  }, [config, seedData?.pagination]);

  const fetchPage = useCallback(
    async (page) => {
      if (!config?.paginated || !config.fetchPage || !dateFrom || !dateTo) return null;
      const result = await config.fetchPage(dateFrom, dateTo, {
        page,
        limit: AI_SOC_PAGE_LIMIT,
      });
      if (!result) return null;
      return {
        rows: result.buckets ?? [],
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
      fetchPage: config?.paginated ? fetchPage : undefined,
      onSessionChange: onDetailSessionChange,
      silentRefreshTick,
      hardRefreshTick,
    });

  const detail = useMemo(() => {
    if (!selectedKpi?.clickable || !config) return null;
    return {
      title: selectedKpi.title,
      total,
      bucketLabel: selectedKpi.bucketLabel,
      rows,
    };
  }, [selectedKpi, config, total, rows]);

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
        <KpiSectionHeader
          title="Anomaly Analytics"
          kpiCount={kpis.length}
          warningCount={countKpiWarnings(kpis)}
        />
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

      {detail && (
        <AnomalyDetailPanel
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
