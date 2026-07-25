import React, { useCallback, useMemo, useState } from 'react';
import KpiCard from './KpiCard';
import KpiSectionHeader, { countKpiWarnings } from './KpiSectionHeader';
import RarityDetailPanel from './RarityDetailPanel';
import useAiSocPagedDetail from '../hooks/useAiSocPagedDetail';
import {
  AI_SOC_PAGE_LIMIT,
  fetchSocAiExtremelyRareEvents,
  fetchSocAiRareUsers,
  fetchSocAiRareHosts,
  fetchSocAiRareProcesses,
  fetchSocAiRareIPs,
} from '../../../components/api/apiHelpers';

const RARITY_DETAIL_CONFIG = {
  'extremely-rare-events': {
    dataKey: 'extremelyRare',
    metricKey: 'extremelyRare',
    fetchPage: fetchSocAiExtremelyRareEvents,
  },
  'rare-users': {
    dataKey: 'rareUsers',
    metricKey: 'rareUsers',
    fetchPage: fetchSocAiRareUsers,
  },
  'rare-hosts': {
    dataKey: 'rareHosts',
    metricKey: 'rareHosts',
    fetchPage: fetchSocAiRareHosts,
  },
  'rare-processes': {
    dataKey: 'rareProcesses',
    metricKey: 'rareProcesses',
    fetchPage: fetchSocAiRareProcesses,
  },
  'rare-ips': {
    dataKey: 'rareIPs',
    metricKey: 'rareIPs',
    fetchPage: fetchSocAiRareIPs,
  },
};

export default function UebaKpiGrid({
  kpis,
  uebaMetrics,
  dateFrom,
  dateTo,
  onDetailSessionChange,
  silentRefreshTick = 0,
  hardRefreshTick = 0,
}) {
  const [selectedKpi, setSelectedKpi] = useState(null);

  const config = selectedKpi ? RARITY_DETAIL_CONFIG[selectedKpi.id] : null;
  const seedData = config ? uebaMetrics?.[config.dataKey] : null;

  const seedRows = useMemo(() => seedData?.items ?? [], [seedData]);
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
        rows: result.items ?? [],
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
    if (!selectedKpi?.clickable || !config) return null;
    return {
      title: selectedKpi.title,
      total,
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
          title="Event Rarity Analytics"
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
        <RarityDetailPanel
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
