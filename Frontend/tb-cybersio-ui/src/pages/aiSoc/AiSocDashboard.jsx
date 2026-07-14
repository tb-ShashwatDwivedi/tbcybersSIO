import React, { useCallback, useEffect, useMemo, useState } from 'react';
import DashboardHeader from './components/DashboardHeader';
import SummaryCards from './components/SummaryCards';
import UebaKpiGrid from './components/UebaKpiGrid';
import DetectionKpiGrid from './components/DetectionKpiGrid';
import RiskKpiGrid from './components/RiskKpiGrid';
import BaselineAnomalyKpiGrid from './components/BaselineAnomalyKpiGrid';
import KpiGrid from './components/KpiGrid';
import DashboardSidebar from './components/DashboardSidebar';
import {
  fetchSocAiEfficiencyMetrics,
  fetchSocAiIncidentsMetrics,
  fetchSocAiAverageRarityScore,
  fetchSocAiRareEventsCount,
  fetchSocAiExtremelyRareEvents,
  fetchSocAiRareUsers,
  fetchSocAiRareHosts,
  fetchSocAiRareProcesses,
  fetchSocAiRareIPs,
  fetchSocAiAIConfidenceScore,
  fetchSocAiDetectionEfficiency,
  fetchSocAiDetectorCoverage,
  fetchSocAiDetectorPerformance,
  fetchSocAiTopRiskEntities,
  fetchSocAiTopRiskHosts,
  fetchSocAiTopRiskUsers,
  fetchSocAiTopRiskProcesses,
  fetchSocAiRiskDistribution,
  fetchSocAiHostBaselines,
  fetchSocAiIPBaselines,
  fetchSocAiProcessBaselines,
  fetchSocAiTotalAnomaliesDetected,
  fetchSocAiAverageAnomalyScore,
  fetchSocAiHighConfidenceAnomalies,
  fetchSocAiTopAnomalousUsers,
  fetchSocAiTopAnomalousHosts,
  fetchSocAiTopAnomalousProcesses,
  fetchSocAiLoginAttempts,
  fetchSiemMitreDashboard,
  fetchSiemFreqRules,
} from '../../components/api/apiHelpers';
import {
  buildDateRangeParams,
  buildIntervalParams,
  buildPatchChartDateRange,
} from '../../hooks/dashboardTimeframe';
import {
  buildEfficiencySummaryCards,
  buildUebaKpis,
  buildDetectionKpis,
  buildRiskKpis,
  buildBaselineAnomalyKpis,
  buildIncidentKpis,
} from './data/aiSocKpiData';

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
}

function getSettledValue(result, label) {
  if (result.status === 'fulfilled') return result.value;
  console.error(`Failed to load AI SOC ${label} metrics:`, result.reason);
  return null;
}

export default function AiSocDashboard() {
  const [timeframeId, setTimeframeId] = useState('24h');
  const [lastUpdated, setLastUpdated] = useState(() => formatTime(new Date()));
  const [efficiencyMetrics, setEfficiencyMetrics] = useState(null);
  const [incidentsMetrics, setIncidentsMetrics] = useState(null);
  const [mitreMetrics, setMitreMetrics] = useState(null);
  const [freqRulesMetrics, setFreqRulesMetrics] = useState(null);
  const [rarityMetrics, setRarityMetrics] = useState(null);
  const [rareEventsMetrics, setRareEventsMetrics] = useState(null);
  const [extremelyRareEvents, setExtremelyRareEvents] = useState(null);
  const [rareUsers, setRareUsers] = useState(null);
  const [rareHosts, setRareHosts] = useState(null);
  const [rareProcesses, setRareProcesses] = useState(null);
  const [rareIPs, setRareIPs] = useState(null);
  const [confidenceMetrics, setConfidenceMetrics] = useState(null);
  const [detectionEfficiencyMetrics, setDetectionEfficiencyMetrics] = useState(null);
  const [detectorCoverageMetrics, setDetectorCoverageMetrics] = useState(null);
  const [detectorPerformanceMetrics, setDetectorPerformanceMetrics] = useState(null);
  const [topRiskEntities, setTopRiskEntities] = useState(null);
  const [topRiskHosts, setTopRiskHosts] = useState(null);
  const [topRiskUsers, setTopRiskUsers] = useState(null);
  const [topRiskProcesses, setTopRiskProcesses] = useState(null);
  const [riskDistribution, setRiskDistribution] = useState(null);
  const [hostBaselines, setHostBaselines] = useState(null);
  const [ipBaselines, setIPBaselines] = useState(null);
  const [processBaselines, setProcessBaselines] = useState(null);
  const [totalAnomalies, setTotalAnomalies] = useState(null);
  const [avgAnomalyScore, setAvgAnomalyScore] = useState(null);
  const [highConfidenceAnomalies, setHighConfidenceAnomalies] = useState(null);
  const [topAnomalousUsers, setTopAnomalousUsers] = useState(null);
  const [topAnomalousHosts, setTopAnomalousHosts] = useState(null);
  const [topAnomalousProcesses, setTopAnomalousProcesses] = useState(null);
  const [loginAttempts, setLoginAttempts] = useState(null);
  const [metricsLoading, setMetricsLoading] = useState(true);

  const summaryCards = useMemo(
    () => buildEfficiencySummaryCards(efficiencyMetrics, metricsLoading),
    [efficiencyMetrics, metricsLoading],
  );

  const uebaKpis = useMemo(
    () =>
      buildUebaKpis(
        {
          rarity: rarityMetrics,
          rareEvents: rareEventsMetrics,
          extremelyRare: extremelyRareEvents,
          rareUsers,
          rareHosts,
          rareProcesses,
          rareIPs,
        },
        metricsLoading,
      ),
    [
      rarityMetrics,
      rareEventsMetrics,
      extremelyRareEvents,
      rareUsers,
      rareHosts,
      rareProcesses,
      rareIPs,
      metricsLoading,
    ],
  );

  const detectionKpis = useMemo(
    () =>
      buildDetectionKpis(
        {
          confidence: confidenceMetrics,
          efficiency: detectionEfficiencyMetrics,
          coverage: detectorCoverageMetrics,
          performance: detectorPerformanceMetrics,
        },
        metricsLoading,
      ),
    [
      confidenceMetrics,
      detectionEfficiencyMetrics,
      detectorCoverageMetrics,
      detectorPerformanceMetrics,
      metricsLoading,
    ],
  );

  const riskKpis = useMemo(
    () =>
      buildRiskKpis(
        {
          entities: topRiskEntities,
          hosts: topRiskHosts,
          users: topRiskUsers,
          processes: topRiskProcesses,
        },
        metricsLoading,
      ),
    [topRiskEntities, topRiskHosts, topRiskUsers, topRiskProcesses, metricsLoading],
  );

  const baselineAnomalyKpis = useMemo(
    () =>
      buildBaselineAnomalyKpis(
        {
          hostBaselines,
          ipBaselines,
          processBaselines,
          totalAnomalies,
          avgAnomalyScore,
          highConfidenceAnomalies,
          topAnomalousUsers,
          topAnomalousHosts,
          topAnomalousProcesses,
          loginAttempts,
        },
        metricsLoading,
      ),
    [
      hostBaselines,
      ipBaselines,
      processBaselines,
      totalAnomalies,
      avgAnomalyScore,
      highConfidenceAnomalies,
      topAnomalousUsers,
      topAnomalousHosts,
      topAnomalousProcesses,
      loginAttempts,
      metricsLoading,
    ],
  );

  const incidentKpis = useMemo(
    () => buildIncidentKpis(incidentsMetrics, metricsLoading),
    [incidentsMetrics, metricsLoading],
  );

  const loadMetrics = useCallback(async () => {
    setMetricsLoading(true);
    try {
      const { date_from: startDate, date_to: endDate } = buildPatchChartDateRange(timeframeId);
      const { date_from, date_to } = buildDateRangeParams(timeframeId);
      const { interval } = buildIntervalParams(timeframeId);

      const [
        efficiencyResult,
        incidentsResult,
        mitreResult,
        freqRulesResult,
        rarityResult,
        rareEventsResult,
        extremelyRareResult,
        rareUsersResult,
        rareHostsResult,
        rareProcessesResult,
        rareIPsResult,
        confidenceResult,
        detectionEfficiencyResult,
        detectorCoverageResult,
        detectorPerformanceResult,
        topRiskEntitiesResult,
        topRiskHostsResult,
        topRiskUsersResult,
        topRiskProcessesResult,
        riskDistributionResult,
        hostBaselinesResult,
        ipBaselinesResult,
        processBaselinesResult,
        totalAnomaliesResult,
        avgAnomalyScoreResult,
        highConfidenceAnomaliesResult,
        topAnomalousUsersResult,
        topAnomalousHostsResult,
        topAnomalousProcessesResult,
        loginAttemptsResult,
      ] = await Promise.allSettled([
        fetchSocAiEfficiencyMetrics(startDate, endDate),
        fetchSocAiIncidentsMetrics(startDate, endDate),
        fetchSiemMitreDashboard(date_from, date_to),
        fetchSiemFreqRules(interval),
        fetchSocAiAverageRarityScore(date_from, date_to),
        fetchSocAiRareEventsCount(date_from, date_to),
        fetchSocAiExtremelyRareEvents(date_from, date_to),
        fetchSocAiRareUsers(date_from, date_to),
        fetchSocAiRareHosts(date_from, date_to),
        fetchSocAiRareProcesses(date_from, date_to),
        fetchSocAiRareIPs(date_from, date_to),
        fetchSocAiAIConfidenceScore(date_from, date_to),
        fetchSocAiDetectionEfficiency(date_from, date_to),
        fetchSocAiDetectorCoverage(date_from, date_to),
        fetchSocAiDetectorPerformance(date_from, date_to),
        fetchSocAiTopRiskEntities(date_from, date_to),
        fetchSocAiTopRiskHosts(date_from, date_to),
        fetchSocAiTopRiskUsers(date_from, date_to),
        fetchSocAiTopRiskProcesses(date_from, date_to),
        fetchSocAiRiskDistribution(date_from, date_to),
        fetchSocAiHostBaselines(date_from, date_to),
        fetchSocAiIPBaselines(date_from, date_to),
        fetchSocAiProcessBaselines(date_from, date_to),
        fetchSocAiTotalAnomaliesDetected(date_from, date_to),
        fetchSocAiAverageAnomalyScore(date_from, date_to),
        fetchSocAiHighConfidenceAnomalies(date_from, date_to),
        fetchSocAiTopAnomalousUsers(date_from, date_to),
        fetchSocAiTopAnomalousHosts(date_from, date_to),
        fetchSocAiTopAnomalousProcesses(date_from, date_to),
        fetchSocAiLoginAttempts(date_from, date_to),
      ]);

      setEfficiencyMetrics(getSettledValue(efficiencyResult, 'efficiency'));
      setIncidentsMetrics(getSettledValue(incidentsResult, 'incidents'));
      setMitreMetrics(getSettledValue(mitreResult, 'mitre'));
      setFreqRulesMetrics(getSettledValue(freqRulesResult, 'freq rules'));
      setRarityMetrics(getSettledValue(rarityResult, 'rarity'));
      setRareEventsMetrics(getSettledValue(rareEventsResult, 'rare events'));
      setExtremelyRareEvents(getSettledValue(extremelyRareResult, 'extremely rare events'));
      setRareUsers(getSettledValue(rareUsersResult, 'rare users'));
      setRareHosts(getSettledValue(rareHostsResult, 'rare hosts'));
      setRareProcesses(getSettledValue(rareProcessesResult, 'rare processes'));
      setRareIPs(getSettledValue(rareIPsResult, 'rare IPs'));
      setConfidenceMetrics(getSettledValue(confidenceResult, 'AI confidence'));
      setDetectionEfficiencyMetrics(getSettledValue(detectionEfficiencyResult, 'detection efficiency'));
      setDetectorCoverageMetrics(getSettledValue(detectorCoverageResult, 'detector coverage'));
      setDetectorPerformanceMetrics(getSettledValue(detectorPerformanceResult, 'detector performance'));
      setTopRiskEntities(getSettledValue(topRiskEntitiesResult, 'top risk entities'));
      setTopRiskHosts(getSettledValue(topRiskHostsResult, 'top risk hosts'));
      setTopRiskUsers(getSettledValue(topRiskUsersResult, 'top risk users'));
      setTopRiskProcesses(getSettledValue(topRiskProcessesResult, 'top risk processes'));
      setRiskDistribution(getSettledValue(riskDistributionResult, 'risk distribution'));
      setHostBaselines(getSettledValue(hostBaselinesResult, 'host baselines'));
      setIPBaselines(getSettledValue(ipBaselinesResult, 'IP baselines'));
      setProcessBaselines(getSettledValue(processBaselinesResult, 'process baselines'));
      setTotalAnomalies(getSettledValue(totalAnomaliesResult, 'total anomalies'));
      setAvgAnomalyScore(getSettledValue(avgAnomalyScoreResult, 'average anomaly score'));
      setHighConfidenceAnomalies(
        getSettledValue(highConfidenceAnomaliesResult, 'high confidence anomalies'),
      );
      setTopAnomalousUsers(getSettledValue(topAnomalousUsersResult, 'top anomalous users'));
      setTopAnomalousHosts(getSettledValue(topAnomalousHostsResult, 'top anomalous hosts'));
      setTopAnomalousProcesses(
        getSettledValue(topAnomalousProcessesResult, 'top anomalous processes'),
      );
      setLoginAttempts(getSettledValue(loginAttemptsResult, 'login attempts'));
      setLastUpdated(formatTime(new Date()));
    } finally {
      setMetricsLoading(false);
    }
  }, [timeframeId]);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  const handleRefresh = useCallback(() => {
    loadMetrics();
  }, [loadMetrics]);

  return (
    <div className="-m-6 -mt-3 px-3 pt-0 pb-4 min-h-full w-full theme-text-primary">
      <DashboardHeader
        lastUpdated={lastUpdated}
        onRefresh={handleRefresh}
        timeframeId={timeframeId}
        onTimeframeChange={setTimeframeId}
        loading={metricsLoading}
      />

      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_300px] md:items-start">
        <div className="md:col-span-2">
          <SummaryCards cards={summaryCards} />
        </div>

        <div className="min-w-0 space-y-3">
          <UebaKpiGrid
            kpis={uebaKpis}
            uebaMetrics={{
              extremelyRare: extremelyRareEvents,
              rareUsers,
              rareHosts,
              rareProcesses,
              rareIPs,
            }}
          />

          <DetectionKpiGrid
            kpis={detectionKpis}
            detectorPerformance={detectorPerformanceMetrics}
            metricsLoading={metricsLoading}
          />

          <RiskKpiGrid
            kpis={riskKpis}
            riskMetrics={{
              entities: topRiskEntities,
              hosts: topRiskHosts,
              users: topRiskUsers,
              processes: topRiskProcesses,
            }}
            riskDistribution={riskDistribution}
            metricsLoading={metricsLoading}
          />

          <BaselineAnomalyKpiGrid
            kpis={baselineAnomalyKpis}
            baselineAnomalyMetrics={{
              topAnomalousUsers,
              topAnomalousHosts,
              topAnomalousProcesses,
              loginAttempts,
            }}
          />

          <KpiGrid
            kpis={incidentKpis}
            metricsLoading={metricsLoading}
            mitreMetrics={mitreMetrics}
            freqRulesMetrics={freqRulesMetrics}
          />
        </div>

        <DashboardSidebar
          incidentAging={incidentsMetrics?.incident_aging}
          incidentByStatus={incidentsMetrics?.incident_by_status}
          incidentBySeverity={incidentsMetrics?.incident_by_severity}
          metricsLoading={metricsLoading}
        />
      </div>
    </div>
  );
}
