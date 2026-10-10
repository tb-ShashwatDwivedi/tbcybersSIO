import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Header } from './components/Header';
import { HeroCards } from './components/HeroCards';
import { RecentAlertsSection } from './components/RecentAlerts';
import { KPIGrid } from './components/KPICard';
import { DetailPanels } from './components/DetailPanels';
import { ReviewDrawer } from './components/ReviewDrawer';
import { TimeSliceDrawer } from './components/TimeSliceDrawer';
import { DrawerInfoContext } from './components/ui';
import {
  BaselineDrawer,
  PeerGroupDrawer,
  RiskyEntitiesDrawer,
  IncidentsDrawer,
  MitrePickDrawer,
  VulnSummaryDrawer,
} from './components/SpecialDrawers';
import { fetchConfig } from '@tb/cybersio-platform-shared';
import { api, exactWindow } from './api';
import { buildRuleAlertsPath } from '../ruleBased/navigate';
import { usePolling, resolveAiSocRefreshMs, AI_SOC_V2_POLL_MS } from './polling';
import {
  fetchIncidentStatusMixByPeriod,
  fetchThreatHuntingAlertCount,
  fetchRuleCriticalCount,
  fetchAllScannersVulnerabilitySummary,
} from '../../../components/api/apiHelpers';
import {
  mapAlert,
  recentStripFromWindow,
  recentAlertWindowMinutes,
  recentAlertDisplayLimit,
  filterAlertsByRecentMinutes,
  buildPanelData,
  buildAiSummary,
  filterSecurityKpis,
  heroStats,
  drawerDescription,
  isHiddenAlertModule,
  mapVulnSummaryToKpi,
} from './adapter';

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
}

export default function App() {
  const navigate = useNavigate();
  const [timeRange, setTimeRange] = useState('24h');
  /** Frozen date_from/date_to. New stamps only on range switch, Refresh, or auto-refresh. */
  const [queryWindow, setQueryWindow] = useState(() => exactWindow('24h'));
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(() => formatTime(new Date()));
  const [error, setError] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [peerGroups, setPeerGroups] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [recentAlerts, setRecentAlerts] = useState([]);
  const [verdictFlash, setVerdictFlash] = useState(false);
  /** Nested drill-down stack — Back pops; X / backdrop clears. */
  const [drawerStack, setDrawerStack] = useState([]);
  const [securityKpis, setSecurityKpis] = useState([]);
  const [highHero, setHighHero] = useState(null);
  const [refreshMs, setRefreshMs] = useState(AI_SOC_V2_POLL_MS);
  const [kpisLoading, setKpisLoading] = useState(true);
  const [incidentStatusMix, setIncidentStatusMix] = useState(null);
  const [ruleBasedCount, setRuleBasedCount] = useState(null);
  const [ruleBasedLoading, setRuleBasedLoading] = useState(true);
  const [ruleCriticalCount, setRuleCriticalCount] = useState(null);
  const [vulnKpi, setVulnKpi] = useState(null);
  const rangeRef = useRef(timeRange);
  const windowRef = useRef(queryWindow);
  const loadEpochRef = useRef(0);
  rangeRef.current = timeRange;
  windowRef.current = queryWindow;

  const commitWindow = useCallback((preset) => {
    const next = exactWindow(preset);
    windowRef.current = next;
    setQueryWindow(next);
    return next;
  }, []);

  const selectTimeRange = useCallback((id) => {
    loadEpochRef.current += 1;
    commitWindow(id);
    setTimeRange(id);
  }, [commitWindow]);

  const load = useCallback(async (opts) => {
    const preset = rangeRef.current;
    const range = windowRef.current;
    const stamp = `${range.date_from}|${range.date_to}`;
    const epoch = loadEpochRef.current;
    const silent = Boolean(opts?.silent);
    try {
      const [dash, alertRes, liveFeed, peers, highHeroData] = await Promise.all([
        api.dashboard(range, { fresh: opts?.fresh }),
        api.alertsPage(range, { page: 1, limit: 25 }).then(({ items }) => items),
        api.alerts(range, 80, { recentMinutes: recentAlertWindowMinutes }),
        api.peerGroups(range, { fresh: opts?.fresh }).catch(() => null),
        api.heroHighAlerts(range, { fresh: opts?.fresh }).catch(() => null),
      ]);
      if (epoch !== loadEpochRef.current || preset !== rangeRef.current || stamp !== `${windowRef.current.date_from}|${windowRef.current.date_to}`) return;
      setDashboard(dash);
      setHighHero(highHeroData);
      setPeerGroups(peers);
      const mapped = filterVisibleRecentAlerts(alertRes.map(mapAlert));
      setAlerts(mapped);
      const windowLive = liveFeed.map(mapAlert);
      setRecentAlerts(
        recentStripFromWindow(
          filterAlertsByRecentMinutes(windowLive, recentAlertWindowMinutes),
          recentAlertDisplayLimit,
        ),
      );
      setError(null);
      setLastUpdated(formatTime(new Date()));
    } catch (e) {
      if (preset === rangeRef.current && !silent) {
        setError(e instanceof Error ? e.message : 'Load failed');
      }
    } finally {
      if (preset === rangeRef.current && !silent) setLoading(false);
    }
  }, []);

  const loadSecurityKpis = useCallback(async (opts) => {
    const preset = rangeRef.current;
    const range = windowRef.current;
    const stamp = `${range.date_from}|${range.date_to}`;
    const epoch = loadEpochRef.current;
    const silent = Boolean(opts?.silent);
    if (!silent) {
      setKpisLoading(true);
      setSecurityKpis([]);
    }
    try {
      const data = await api.securityKpis(range, { fresh: opts?.fresh });
      if (epoch !== loadEpochRef.current || preset !== rangeRef.current || stamp !== `${windowRef.current.date_from}|${windowRef.current.date_to}`) return;
      const cards = Array.isArray(data?.cards) ? data.cards : Array.isArray(data) ? data : [];
      setSecurityKpis(filterSecurityKpis(cards));
    } catch {
      if (preset === rangeRef.current && !silent) setSecurityKpis([]);
    } finally {
      if (preset === rangeRef.current && !silent) setKpisLoading(false);
    }
  }, []);

  const loadIncidentStatusMix = useCallback(async (opts) => {
    const preset = rangeRef.current;
    const silent = Boolean(opts?.silent);
    if (!silent) setIncidentStatusMix(null);
    try {
      const mix = await fetchIncidentStatusMixByPeriod(preset);
      if (preset === rangeRef.current) setIncidentStatusMix(mix);
    } catch {
      if (preset === rangeRef.current && !silent) setIncidentStatusMix(null);
    }
  }, []);

  const loadVulnKpi = useCallback(async () => {
    const preset = rangeRef.current;
    try {
      const data = await fetchAllScannersVulnerabilitySummary({ interval: preset });
      if (preset !== rangeRef.current) return;
      setVulnKpi(mapVulnSummaryToKpi(data));
    } catch {
      if (preset === rangeRef.current) setVulnKpi(null);
    }
  }, []);

  const loadRuleBasedCount = useCallback(async (opts) => {
    const preset = rangeRef.current;
    const range = windowRef.current;
    const stamp = `${range.date_from}|${range.date_to}`;
    const silent = Boolean(opts?.silent);
    if (!silent) setRuleBasedLoading(true);
    const [total, critical] = await Promise.allSettled([
      fetchThreatHuntingAlertCount(range.date_from, range.date_to),
      fetchRuleCriticalCount(range.date_from, range.date_to),
    ]);
    try {
      if (preset !== rangeRef.current || stamp !== `${windowRef.current.date_from}|${windowRef.current.date_to}`) return;
      if (total.status === 'fulfilled') setRuleBasedCount(total.value);
      else if (!silent) setRuleBasedCount(null);
      if (critical.status === 'fulfilled') setRuleCriticalCount(critical.value);
      else if (!silent) setRuleCriticalCount(null);
    } finally {
      if (preset === rangeRef.current && !silent) setRuleBasedLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    setDashboard(null);
    setHighHero(null);
    load({ fresh: true });
  }, [timeRange, load]);

  useEffect(() => {
    loadSecurityKpis({ fresh: true });
  }, [timeRange, loadSecurityKpis]);

  useEffect(() => {
    loadIncidentStatusMix();
  }, [timeRange, loadIncidentStatusMix]);

  useEffect(() => {
    setVulnKpi(null);
    loadVulnKpi();
  }, [timeRange, loadVulnKpi]);

  useEffect(() => {
    loadRuleBasedCount();
  }, [timeRange, loadRuleBasedCount]);

  const refreshDashboard = useCallback(
    async (opts = {}) => {
      const silent = Boolean(opts.silent);
      if (!silent) {
        loadEpochRef.current += 1;
        commitWindow(rangeRef.current);
      }
      await Promise.all([
        load({ fresh: true, silent }),
        loadSecurityKpis({ fresh: true, silent }),
        loadIncidentStatusMix({ silent }),
        loadVulnKpi(),
        loadRuleBasedCount({ silent }),
      ]);
    },
    [commitWindow, load, loadSecurityKpis, loadIncidentStatusMix, loadVulnKpi, loadRuleBasedCount],
  );

  useEffect(() => {
    fetchConfig()
      .then((cfg) => setRefreshMs(resolveAiSocRefreshMs(cfg)))
      .catch(() => setRefreshMs(AI_SOC_V2_POLL_MS));
  }, []);

  /** Silent refresh — interval from config.json `AISOC_NGSIEM_Refresh_Time` (ms). */
  usePolling(
    () => (drawerStack.length ? undefined : refreshDashboard({ silent: true })),
    [timeRange, refreshDashboard],
    refreshMs,
  );

  const alertItems = alerts.map(a => ({
    id: a.id,
    time: a.timestamp,
    module: a.module || '',
    detector_name: a.detector,
    entity_type: a.entityType || (a.user ? 'user' : ''),
    entity_value: a.entity,
    severity: a.severity,
    score: 0,
    confidence_score: a.confidence === 'High' ? 0.85 : a.confidence === 'Medium' ? 0.6 : 0.3,
    title: a.title,
    summary: a.howItFired,
    verdict: null,
    reviewed: a.status === 'closed'
  }));
  const panelData = useMemo(() => {
    if (!dashboard) return null;
    const base = buildPanelData(dashboard, alertItems, peerGroups, recentAlerts);
    if (!base) return null;
    if (!incidentStatusMix) return base;
    // Same SOAR status-mix as v1 KpiGrid: open vs resolved/closed
    const open = Number(incidentStatusMix.open) || 0;
    const closed = Number(incidentStatusMix.resolved ?? incidentStatusMix.closed) || 0;
    const total = open + closed;
    return {
      ...base,
      openIncidents: open,
      closedIncidents: closed,
      openIncidentPct: total > 0 ? Math.round((open / total) * 100) : 0,
    };
  }, [dashboard, alertItems, peerGroups, recentAlerts, incidentStatusMix]);
  const hero = dashboard ? heroStats(dashboard, alertItems) : null;
  const heroForCards =
    hero
      ? {
          ...hero,
          highAlerts: highHero?.highAlerts ?? dashboard?.panels?.severityBreakdown?.high ?? 0,
          highAlertsTrend: (() => {
            const n = highHero?.highAlerts ?? dashboard?.panels?.severityBreakdown?.high ?? 0;
            if (!n) return null;
            const pct = highHero.highAlertsTrendPercent;
            if (pct == null || !Number.isFinite(Number(pct)) || !Number(pct)) return null;
            return `${Number(pct) > 0 ? '+' : ''}${pct}%`;
          })(),
          highHeroDrill:
            highHero?.drillDown || {
              type: 'alerts',
              title: 'High Alerts',
              subtitle: 'High severity only',
              filter: { severity: 'high' },
            },
        }
      : null;
  const aiSummary = dashboard ? buildAiSummary(dashboard, alertItems) : null;
  const kpisForGrid = useMemo(() => {
    const base = filterSecurityKpis(securityKpis);
    if (!vulnKpi) return base;
    return [
      ...base,
      { ...vulnKpi, number: String(base.length + 1).padStart(2, '0') },
    ];
  }, [securityKpis, vulnKpi]);
  const pushDrawer = useCallback((entry) => {
    const withInfo = { ...entry, description: entry.description || drawerDescription(entry) };
    setDrawerStack((stack) => [...stack, withInfo]);
  }, []);
  const goBack = useCallback(() => {
    setDrawerStack((stack) => (stack.length <= 1 ? [] : stack.slice(0, -1)));
  }, []);
  const closeDrawer = useCallback(() => {
    setDrawerStack([]);
  }, []);
  const hadDrawerRef = useRef(false);
  useEffect(() => {
    const open = drawerStack.length > 0;
    if (hadDrawerRef.current && !open) refreshDashboard({ silent: true });
    hadDrawerRef.current = open;
  }, [drawerStack.length, refreshDashboard]);
  const top = drawerStack[drawerStack.length - 1] ?? null;
  const canGoBack = drawerStack.length > 1;
  const drawerBack = canGoBack ? goBack : undefined;

  const openReviewForAlert = useCallback((alert) => {
    if (!alert?.id) return;
    pushDrawer({
      type: 'review',
      reviewAlert: { id: alert.id },
      reviewKpiTitle: undefined,
      reviewMitre: undefined,
      reviewEntity: undefined,
      reviewEntityType: undefined,
    });
  }, [pushDrawer]);
  const openTimeSlice = useCallback(
    (title, subtitle, filter, extra) => {
      pushDrawer({
        type: 'time-slice',
        timeSliceTitle: title,
        timeSliceSubtitle: subtitle,
        timeSliceFilter: filter,
        ...extra,
      });
    },
    [pushDrawer],
  );
  const openReviewForKpi = useCallback(
    (kpi) => {
      const drill = kpi.drillDown;
      const info = { description: kpi.description || '' };
      const pushKpiDrawer = (entry) => pushDrawer({ ...entry, ...info });
      const openKpiSlice = (title, subtitle, filter) => openTimeSlice(title, subtitle, filter, info);
      if (drill?.type === 'users') {
        pushKpiDrawer({
          type: 'entities',
          entityDrawer: {
            kind: 'user',
            cardId: kpi.sourceNumber || kpi.id,
            title: drill.title || kpi.title,
            subtitle: drill.subtitle || kpi.description,
            entityNoun: 'users',
          },
        });
        return;
      }
      if (drill?.type === 'hosts') {
        pushKpiDrawer({
          type: 'entities',
          entityDrawer: {
            kind: 'host',
            cardId: kpi.sourceNumber || kpi.id,
            title: drill.title || kpi.title,
            subtitle: drill.subtitle || kpi.description,
            entityNoun: 'hosts',
          },
        });
        return;
      }
      if (drill?.type === 'ips') {
        pushKpiDrawer({
          type: 'entities',
          entityDrawer: {
            kind: 'ip',
            cardId: kpi.sourceNumber || kpi.id,
            title: drill.title || kpi.title,
            subtitle: drill.subtitle || kpi.description,
            entityNoun: 'IPs',
          },
        });
        return;
      }
      if (drill?.type === 'incidents') {
        pushKpiDrawer({
          type: 'incidents',
          incidentsDrawer: {
            title: drill.title || kpi.title,
            subtitle: drill.subtitle,
            filter: drill.filter || {},
          },
        });
        return;
      }
      if (drill?.type === 'mitre-techniques') {
        pushKpiDrawer({
          type: 'mitre-pick',
          mitrePickDrawer: {
            cardId: kpi.id || '06',
            title: drill.title,
            subtitle: drill.subtitle,
          },
        });
        return;
      }
      if (drill?.type === 'mitre-tactics') {
        pushKpiDrawer({
          type: 'mitre-pick',
          mitrePickDrawer: {
            cardId: kpi.id || '07',
            title: drill.title,
            subtitle: drill.subtitle,
          },
        });
        return;
      }
      if (drill?.type === 'vuln-scanners') {
        pushKpiDrawer({
          type: 'vuln-summary',
          vulnDrawer: {
            title: drill.title,
            subtitle: drill.subtitle,
          },
        });
        return;
      }
      if (drill?.type === 'alerts') {
        openKpiSlice(drill.title || kpi.title, drill.subtitle, drill.filter || {});
        return;
      }
      if (kpi.module) {
        openKpiSlice(kpi.title, `Module: ${kpi.module.replace(/_/g, ' ')}`, {
          module: kpi.module,
          kpiKey: kpi.kpiKey,
          mitre: kpi.mitre,
        });
        return;
      }
      openKpiSlice(kpi.title, kpi.timeSliceSubtitle, kpi.timeSliceFilter);
    },
    [openTimeSlice, pushDrawer],
  );
  const openSeverityBarForKpi = useCallback(
    (kpi, severity) => {
      const drill = kpi?.drillDown;
      if (drill?.type === 'vuln-scanners' || kpi?.kpiKey === 'all-scanner-vulns') {
        pushDrawer({
          type: 'vuln-summary',
          vulnDrawer: {
            title: drill?.title || kpi?.title,
            subtitle: drill?.subtitle,
          },
          description: kpi?.description || '',
        });
        return;
      }
      const level = String(severity || '').toLowerCase();
      if (!level) return;
      const label = level.charAt(0).toUpperCase() + level.slice(1);
      openTimeSlice(`${label} Alerts`, `${label} severity in window`, { severity: level }, {
        description: kpi?.description || '',
      });
    },
    [openTimeSlice, pushDrawer],
  );
  const openReviewForUser = useCallback((user) => {
    if (!user?.name) return;
    pushDrawer({
      type: 'review',
      reviewAlert: undefined,
      reviewKpiTitle: undefined,
      reviewMitre: undefined,
      reviewEntity: user.name,
      reviewEntityType: 'user',
    });
  }, [pushDrawer]);
  const openReviewForHost = useCallback((host) => {
    if (!host?.hostname) return;
    pushDrawer({
      type: 'review',
      reviewAlert: undefined,
      reviewKpiTitle: undefined,
      reviewMitre: undefined,
      reviewEntity: host.hostname,
      reviewEntityType: 'host',
    });
  }, [pushDrawer]);
  const openReviewForIP = useCallback((ip) => {
    if (!ip?.ip) return;
    pushDrawer({
      type: 'review',
      reviewAlert: undefined,
      reviewKpiTitle: undefined,
      reviewMitre: undefined,
      reviewEntity: ip.ip,
      reviewEntityType: 'ip',
    });
  }, [pushDrawer]);
  const openBaseline = useCallback((entity) => {
    pushDrawer({ type: 'baseline', baselineEntity: entity || '' });
  }, [pushDrawer]);
  const openPeerGroup = useCallback((groupId) => {
    pushDrawer({ type: 'peer-group', peerGroupId: groupId });
  }, [pushDrawer]);
  const handleMitreClick = useCallback((target) => {
    if (target && typeof target === 'object' && target.name) {
      const nTech = (target.techniqueIds || []).length;
      const techs = `${nTech} technique${nTech === 1 ? '' : 's'}`;
      const sub =
        target.count != null
          ? `${target.count} detection${target.count === 1 ? '' : 's'} · ${techs} in this tactic`
          : techs;
      openTimeSlice(`MITRE ${target.name}`, sub, {
        mitre: target.name,
        mitreTechniques: target.techniqueIds,
      });
      return;
    }
    const id = String(target || '');
    openTimeSlice(`MITRE ${id}`, `Alerts for ${id}`, { mitreTechniques: [id] });
  }, [openTimeSlice]);
  const handleVerdictSaved = useCallback(() => {
    setVerdictFlash(true);
    setTimeout(() => setVerdictFlash(false), 2000);
  }, []);
  const mainClass = `ai-soc-v2-main space-y-3 transition-opacity ${loading ? 'opacity-40' : 'opacity-100'} ${verdictFlash ? 'ring-2 ring-emerald-500/20' : ''}`;

  return (
    <div className="ai-soc-v2-page theme-text-primary">
      <main className={mainClass}>
        <Header
          lastUpdated={lastUpdated}
          onRefresh={() => {
            setLoading(true);
            void refreshDashboard();
          }}
          timeRange={timeRange}
          setTimeRange={selectTimeRange}
          loading={loading}
        />

        {error && (
          <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-2 text-sm text-red-400">
            {error}
          </div>
        )}
        {verdictFlash && (
          <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-4 py-2 text-sm text-emerald-400 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Verdict saved locally (read-only mode — not written to OpenSearch).
          </div>
        )}

        {loading && !dashboard ? (
          <div className="flex items-center justify-center py-32">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-2 border-sky-500/30 border-t-sky-500 rounded-full animate-spin" />
              <span className="text-sm theme-text-secondary">Loading...</span>
            </div>
          </div>
        ) : dashboard && heroForCards && panelData ? (
          <>
            <HeroCards
              hero={heroForCards}
              ruleBasedCount={ruleBasedCount}
              ruleBasedLoading={ruleBasedLoading}
              ruleCriticalCount={ruleCriticalCount}
              onRuleCritical={() =>
                navigate(buildRuleAlertsPath({
                  ...windowRef.current,
                  range: timeRange,
                  critical: true,
                }))
              }
              onModelAlerts={() =>
                openTimeSlice(
                  'Model-based Alerts',
                  `${heroForCards.activeAlerts} AI detections in window`,
                  {},
                )
              }
              onRuleAlerts={() =>
                navigate(buildRuleAlertsPath({
                  ...windowRef.current,
                  range: timeRange,
                }))
              }
              onHighAlerts={() => {
                const drill = heroForCards?.highHeroDrill;
                if (drill?.type === 'alerts') {
                  openTimeSlice(drill.title || 'High Alerts', drill.subtitle, drill.filter || {});
                  return;
                }
                openTimeSlice('High Alerts', 'High severity only', {
                  severity: 'high',
                });
              }}
            />

            <RecentAlertsSection
              alerts={recentAlerts}
              windowMinutes={recentAlertWindowMinutes}
              aiSummary={aiSummary}
              onAlertClick={openReviewForAlert}
              onViewAll={() =>
                openTimeSlice('All Alerts', `${panelData.totalAlerts} alerts in window`, {})
              }
            />

            <KPIGrid
              kpis={kpisForGrid}
              loading={kpisLoading && securityKpis.length === 0}
              onKpiClick={openReviewForKpi}
              onSeverityBarClick={openSeverityBarForKpi}
            />

            <DetailPanels
              data={panelData}
              range={queryWindow}
              onAlertClick={(a) => openReviewForAlert(a)}
              onUserClick={openReviewForUser}
              onHostClick={openReviewForHost}
              onIPClick={openReviewForIP}
              onTimeSliceClick={(label, filter) =>
                openTimeSlice(label, filter ? undefined : 'Alerts for selected time window', filter)
              }
              onSeverityClick={(severity) => {
                const label = severity.charAt(0).toUpperCase() + severity.slice(1);
                openTimeSlice(`${label} Alerts`, `${label} severity in window`, { severity });
              }}
              onMitreClick={handleMitreClick}
            />

          </>
        ) : null}
      </main>

      <DrawerInfoContext.Provider value={top?.description || ''}>

      <ReviewDrawer
        open={top?.type === 'review'}
        range={queryWindow}
        onClose={closeDrawer}
        onBack={drawerBack}
        alert={top?.reviewAlert}
        kpiTitle={top?.reviewKpiTitle}
        mitreFilter={top?.reviewMitre}
        entity={top?.reviewEntity}
        entityType={top?.reviewEntityType}
        onVerdictSaved={handleVerdictSaved}
        onRelatedAlertClick={openReviewForAlert}
      />

      <TimeSliceDrawer
        key={
          top?.type === 'time-slice'
            ? JSON.stringify({
                range: queryWindow,
                title: top?.timeSliceTitle,
                filter: top?.timeSliceFilter ?? null,
              })
            : 'closed'
        }
        open={top?.type === 'time-slice'}
        onClose={closeDrawer}
        onBack={drawerBack}
        title={top?.timeSliceTitle}
        subtitle={top?.timeSliceSubtitle}
        filter={top?.timeSliceFilter}
        range={queryWindow}
        onAlertClick={openReviewForAlert}
      />

      <BaselineDrawer
        open={top?.type === 'baseline'}
        onClose={closeDrawer}
        onBack={drawerBack}
        entity={top?.baselineEntity}
        onViewRelated={() => {
          openTimeSlice('Related Alerts', `Alerts related to ${top?.baselineEntity || ''}`);
        }}
      />

      <PeerGroupDrawer
        open={top?.type === 'peer-group'}
        onClose={closeDrawer}
        onBack={drawerBack}
        groupId={top?.peerGroupId}
        range={queryWindow}
        onMemberClick={(user) => {
          openReviewForUser(user);
        }}
      />

      <RiskyEntitiesDrawer
        open={top?.type === 'entities'}
        onClose={closeDrawer}
        onBack={drawerBack}
        title={top?.entityDrawer?.title}
        subtitle={top?.entityDrawer?.subtitle}
        cardId={top?.entityDrawer?.cardId}
        range={queryWindow}
        entityNoun={top?.entityDrawer?.entityNoun}
        onUserClick={(row) => {
          const kind = top?.entityDrawer?.kind;
          if (kind === 'host') openReviewForHost(row);
          else if (kind === 'ip') openReviewForIP(row);
          else openReviewForUser(row);
        }}
      />

      <IncidentsDrawer
        open={top?.type === 'incidents'}
        onClose={closeDrawer}
        onBack={drawerBack}
        title={top?.incidentsDrawer?.title}
        subtitle={top?.incidentsDrawer?.subtitle}
        range={queryWindow}
        filter={top?.incidentsDrawer?.filter}
        onIncidentClick={(inc) => {
          openReviewForUser({ name: inc.entity_value });
        }}
      />

      <VulnSummaryDrawer
        open={top?.type === 'vuln-summary'}
        onClose={closeDrawer}
        onBack={drawerBack}
        title={top?.vulnDrawer?.title}
        subtitle={top?.vulnDrawer?.subtitle}
        range={queryWindow}
      />

      <MitrePickDrawer
        open={top?.type === 'mitre-pick'}
        onClose={closeDrawer}
        onBack={drawerBack}
        title={top?.mitrePickDrawer?.title}
        subtitle={top?.mitrePickDrawer?.subtitle}
        cardId={top?.mitrePickDrawer?.cardId}
        range={queryWindow}
        onPick={(pick) => {
          handleMitreClick(pick);
        }}
      />
      </DrawerInfoContext.Provider>
    </div>
  );
}
