import { useState, useEffect, useCallback, useRef } from 'react';
import { Header } from './components/Header';
import { HeroCards } from './components/HeroCards';
import { RecentAlertsSection } from './components/RecentAlerts';
import { KPIGrid } from './components/KPICard';
import { DetailPanels } from './components/DetailPanels';
import { ReviewDrawer } from './components/ReviewDrawer';
import { TimeSliceDrawer } from './components/TimeSliceDrawer';
import {
  BaselineDrawer,
  PeerGroupDrawer,
  RiskyEntitiesDrawer,
  IncidentsDrawer,
  MitrePickDrawer,
} from './components/SpecialDrawers';
import { mapDrillUsers, mapDrillHosts, mapDrillIps } from './kpiDrill';
import { api, SECURITY_KPI_CARD_IDS } from './api';
import {
  mapAlert,
  recentStripFromWindow,
  recentAlertWindowMinutes,
  buildPanelData,
  buildAiSummary,
  heroStats,
  headerStats,
  isHiddenAlertModule,
} from './adapter';

const DATA_SOURCES = [
  'tbsiem-incidents-v8',
  'tbsiem-detections-v8',
  'tbsiem-entity-risk-v8',
  'tbsiem-baselines-v8',
  'tbsiem-peer-groups-v8',
];

export default function App() {
  const [connected, setConnected] = useState(false);
  const [ingestLive, setIngestLive] = useState(false);
  const [timeRange, setTimeRange] = useState('24h');
  const [tenant, setTenant] = useState('NG SIEM');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [peerGroups, setPeerGroups] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [recentAlerts, setRecentAlerts] = useState([]);
  const [verdictFlash, setVerdictFlash] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState(null);
  const [reviewAlert, setReviewAlert] = useState();
  const [reviewKpiTitle, setReviewKpiTitle] = useState();
  const [reviewMitre, setReviewMitre] = useState();
  const [reviewEntity, setReviewEntity] = useState();
  const [reviewEntityType, setReviewEntityType] = useState();
  const [reviewEntityDetail, setReviewEntityDetail] = useState();
  const [timeSliceTitle, setTimeSliceTitle] = useState('');
  const [timeSliceSubtitle, setTimeSliceSubtitle] = useState();
  const [timeSliceFilter, setTimeSliceFilter] = useState();
  const [baselineEntity, setBaselineEntity] = useState('');
  const [peerGroupId, setPeerGroupId] = useState('');
  const [entityDrawer, setEntityDrawer] = useState(null);
  const [incidentsDrawer, setIncidentsDrawer] = useState(null);
  const [mitrePickDrawer, setMitrePickDrawer] = useState(null);
  const [securityKpis, setSecurityKpis] = useState([]);
  const [kpisLoading, setKpisLoading] = useState(true);
  const rangeRef = useRef(timeRange);
  rangeRef.current = timeRange;
  const load = useCallback(async (opts) => {
    const range = rangeRef.current;
    try {
      const [dash, alertRes, liveFeed, health, ingest, peers] = await Promise.all([
        api.dashboard(range, { fresh: opts?.fresh }),
        api.alertsPage(range, { page: 1, limit: 25 }).then(({ items }) => items),
        api.alerts(range, 80, { recentMinutes: recentAlertWindowMinutes }),
        api.health().catch(() => null),
        api.ingestStatus().catch(() => null),
        api.peerGroups(range, { fresh: opts?.fresh }).catch(() => null),
      ]);
      if (range !== rangeRef.current) return;
      setDashboard(dash);
      setPeerGroups(peers);
      const mapped = alertRes
        .filter((a) => !isHiddenAlertModule(a.module, a.detector_name))
        .map(mapAlert);
      setAlerts(mapped);
      const windowLive = liveFeed
        .filter((a) => !isHiddenAlertModule(a.module, a.detector_name))
        .map(mapAlert);
      setRecentAlerts(recentStripFromWindow(windowLive));
      setConnected(health?.os?.cluster !== 'red');
      setIngestLive(ingest != null && (ingest.ingestLagSec ?? 999) < 120);
      setError(null);
    } catch (e) {
      if (range === rangeRef.current) setError(e instanceof Error ? e.message : 'Load failed');
    } finally {
      if (range === rangeRef.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    setLoading(true);
    setDashboard(null);
    load({ fresh: true });
  }, [timeRange, load]);

  useEffect(() => {
    let cancelled = false;
    setKpisLoading(true);
    setSecurityKpis([]);
    Promise.all(
      SECURITY_KPI_CARD_IDS.map((id) =>
        api.securityKpi(timeRange, id, { fresh: true }).catch(() => null)
      )
    ).then((rows) => {
      if (cancelled) return;
      setSecurityKpis(
        rows.filter(Boolean).sort((a, b) => String(a.number).localeCompare(String(b.number)))
      );
    }).finally(() => {
      if (!cancelled) setKpisLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [timeRange]);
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
  const panelData = dashboard ? buildPanelData(dashboard, alertItems, peerGroups, recentAlerts) : null;
  const hero = dashboard ? heroStats(dashboard, alertItems) : null;
  const header = dashboard ? headerStats(dashboard) : null;
  const aiSummary = dashboard ? buildAiSummary(dashboard, alertItems) : null;
  const openReviewForAlert = useCallback(alert => {
    setReviewAlert(alert);
    setReviewKpiTitle(undefined);
    setReviewMitre(undefined);
    setReviewEntity(undefined);
    setReviewEntityType(undefined);
    setReviewEntityDetail(undefined);
    setActiveDrawer('review');
  }, []);
  const openTimeSlice = useCallback((title, subtitle, filter) => {
    setTimeSliceTitle(title);
    setTimeSliceSubtitle(subtitle);
    setTimeSliceFilter(filter);
    setActiveDrawer('time-slice');
  }, []);
  const openReviewForKpi = useCallback(
    (kpi) => {
      const drill = kpi.drillDown;
      if (drill?.type === 'users') {
        setEntityDrawer({
          kind: 'user',
          title: drill.title || kpi.title,
          subtitle: drill.subtitle,
          users: mapDrillUsers(drill.users),
          total: drill.total ?? drill.users?.length ?? kpi.value,
          entityNoun: 'users',
          sourceHint: 'tbsiem-detections-v8 · entity_type user · tbsiem-entity-risk-v8',
        });
        setActiveDrawer('entities');
        return;
      }
      if (drill?.type === 'hosts') {
        setEntityDrawer({
          kind: 'host',
          title: drill.title || kpi.title,
          subtitle: drill.subtitle,
          users: mapDrillHosts(drill.hosts),
          total: drill.total ?? drill.hosts?.length ?? kpi.value,
          entityNoun: 'hosts',
          sourceHint: 'tbsiem-entity-risk-v8 · hosts with live detections',
        });
        setActiveDrawer('entities');
        return;
      }
      if (drill?.type === 'ips') {
        setEntityDrawer({
          kind: 'ip',
          title: drill.title || kpi.title,
          subtitle: drill.subtitle,
          users: mapDrillIps(drill.ips),
          total: drill.total ?? drill.ips?.length ?? kpi.value,
          entityNoun: 'IPs',
          sourceHint: 'tbsiem-entity-risk-v8 · risky source IPs',
        });
        setActiveDrawer('entities');
        return;
      }
      if (drill?.type === 'incidents') {
        setIncidentsDrawer({
          title: drill.title || kpi.title,
          subtitle: drill.subtitle,
          filter: drill.filter || {},
        });
        setActiveDrawer('incidents');
        return;
      }
      if (drill?.type === 'mitre-techniques') {
        setMitrePickDrawer({
          title: drill.title,
          subtitle: drill.subtitle,
          techniques: drill.techniques,
        });
        setActiveDrawer('mitre-pick');
        return;
      }
      if (drill?.type === 'mitre-tactics') {
        setMitrePickDrawer({
          title: drill.title,
          subtitle: drill.subtitle,
          tactics: drill.tactics,
        });
        setActiveDrawer('mitre-pick');
        return;
      }
      if (drill?.type === 'alerts') {
        openTimeSlice(drill.title || kpi.title, drill.subtitle, drill.filter || {});
        return;
      }
      if (kpi.module) {
        openTimeSlice(kpi.title, `Module: ${kpi.module.replace(/_/g, ' ')}`, {
          module: kpi.module,
          kpiKey: kpi.kpiKey,
          mitre: kpi.mitre,
        });
        return;
      }
      openTimeSlice(kpi.title, kpi.timeSliceSubtitle, kpi.timeSliceFilter);
    },
    [openTimeSlice]
  );
  const openReviewForUser = useCallback(user => {
    setReviewAlert(undefined);
    setReviewKpiTitle(undefined);
    setReviewMitre(undefined);
    setReviewEntity(user.name);
    setReviewEntityType('user');
    setReviewEntityDetail(user);
    setActiveDrawer('review');
  }, []);
  const openReviewForHost = useCallback(host => {
    setReviewAlert(undefined);
    setReviewKpiTitle(undefined);
    setReviewMitre(undefined);
    setReviewEntity(host.hostname);
    setReviewEntityType('host');
    setReviewEntityDetail(host);
    setActiveDrawer('review');
  }, []);
  const openReviewForIP = useCallback(ip => {
    setReviewAlert(undefined);
    setReviewKpiTitle(undefined);
    setReviewMitre(undefined);
    setReviewEntity(ip.ip);
    setReviewEntityType('ip');
    setReviewEntityDetail(ip);
    setActiveDrawer('review');
  }, []);
  const openBaseline = useCallback(entity => {
    if (entity) setBaselineEntity(entity);
    setActiveDrawer('baseline');
  }, []);
  const openPeerGroup = useCallback(groupId => {
    setPeerGroupId(groupId);
    setActiveDrawer('peer-group');
  }, []);
  const handleQuickStatClick = useCallback(stat => {
    if (stat === 'critical') {
      openTimeSlice('Critical Alerts', 'Critical severity detections', {
        severity: 'critical'
      });
    } else if (stat === 'incidents') {
      openTimeSlice('High Severity Alerts', 'High and critical — incident-grade signals', {
        severity: 'high'
      });
    } else if (stat === 'alerts') {
      openTimeSlice('All Alerts', `${alerts.length} alerts in current window`);
    }
  }, [alerts.length, openTimeSlice]);
  const handleMitreClick = useCallback((target) => {
    if (target && typeof target === 'object' && target.name) {
      const nTech = (target.techniqueIds || []).length;
      const sub =
        target.count != null
          ? `${target.count} detection(s) · ${nTech} technique(s) in this tactic`
          : `${nTech} technique(s)`;
      openTimeSlice(`MITRE ${target.name}`, sub, {
        mitre: target.name,
        mitreTechniques: target.techniqueIds,
      });
      return;
    }
    const id = String(target || '');
    openTimeSlice(`MITRE ${id}`, `Alerts tagged ${id}`, { mitre: id });
  }, [openTimeSlice]);
  const handleVerdictSaved = useCallback(() => {
    setVerdictFlash(true);
    setTimeout(() => setVerdictFlash(false), 2000);
  }, []);
  const closeDrawer = useCallback(() => {
    setActiveDrawer(null);
    setReviewMitre(undefined);
    setTimeSliceFilter(undefined);
  }, []);
  const severityLabels = {
    critical: 'Critical',
    high: 'High',
    medium: 'Medium',
    low: 'Low',
  };

  const mainClass = `px-6 py-5 space-y-5 max-w-[1600px] mx-auto transition-opacity ${loading ? 'opacity-40' : 'opacity-100'} ${verdictFlash ? 'ring-2 ring-emerald-500/20' : ''}`;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200">
      <Header
        connected={connected}
        ingestLive={ingestLive}
        onQuickStatClick={handleQuickStatClick}
        timeRange={timeRange}
        setTimeRange={(r) => setTimeRange(r)}
        tenant={tenant}
        setTenant={setTenant}
        stats={header}
      />

      <main className={mainClass}>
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
              <span className="text-sm text-slate-500">Loading...</span>
            </div>
          </div>
        ) : dashboard && hero && panelData ? (
          <>
            <HeroCards
              hero={hero}
              onActiveAlerts={() => openTimeSlice('All Alerts', `${hero.activeAlerts} open alerts in window`)}
              onCriticalAlerts={() => openTimeSlice('Critical Alerts', 'Critical severity only', { severity: 'critical' })}
            />

            <RecentAlertsSection
              alerts={recentAlerts}
              windowMinutes={recentAlertWindowMinutes}
              aiSummary={aiSummary}
              onAlertClick={openReviewForAlert}
              onViewAll={() => openTimeSlice('All Alerts', `${panelData.totalAlerts} alerts in window`)}
            />

            <KPIGrid kpis={securityKpis} loading={kpisLoading} onKpiClick={openReviewForKpi} />

            <DetailPanels
              data={panelData}
              onAlertClick={(a) => {
                const full = alerts.find((x) => x.id === a.id);
                if (full) openReviewForAlert(full);
              }}
              onUserClick={openReviewForUser}
              onHostClick={openReviewForHost}
              onIPClick={openReviewForIP}
              onTimeSliceClick={(label, filter) =>
                openTimeSlice(label, filter ? undefined : 'Alerts for selected time window', filter)
              }
              onSeverityClick={(severity) =>
                openTimeSlice(`${severityLabels[severity]} Alerts`, `${severity} severity in window`, { severity })
              }
              onPeerGroupClick={openPeerGroup}
              onMitreClick={handleMitreClick}
            />

            <div className="pt-4 border-t border-white/5 flex flex-wrap items-center gap-3 text-[10px] text-slate-600">
              <span>Data Sources (read-only):</span>
              {DATA_SOURCES.map((src) => (
                <span key={src} className="px-2 py-0.5 rounded bg-white/5 font-mono">
                  {src}
                </span>
              ))}
              <span className="ml-auto">
                Live · {dashboard.generatedAt ? new Date(dashboard.generatedAt).toLocaleString('en-IN') : '—'}
              </span>
            </div>
          </>
        ) : null}
      </main>

      <ReviewDrawer
        open={activeDrawer === 'review'}
        range={timeRange}
        onClose={closeDrawer}
        alert={reviewAlert}
        kpiTitle={reviewKpiTitle}
        mitreFilter={reviewMitre}
        entity={reviewEntity}
        entityType={reviewEntityType}
        entityDetail={reviewEntityDetail}
        alerts={alerts}
        onVerdictSaved={handleVerdictSaved}
        onRelatedAlertClick={openReviewForAlert}
      />

      <TimeSliceDrawer
        open={activeDrawer === 'time-slice'}
        onClose={closeDrawer}
        title={timeSliceTitle}
        subtitle={timeSliceSubtitle}
        filter={timeSliceFilter}
        range={timeRange}
        alerts={alerts}
        windowTotal={dashboard?.header?.openAlerts}
        onAlertClick={openReviewForAlert}
      />

      <BaselineDrawer
        open={activeDrawer === 'baseline'}
        onClose={closeDrawer}
        entity={baselineEntity}
        onViewRelated={() => {
          closeDrawer();
          openTimeSlice('Related Alerts', `Alerts related to ${baselineEntity}`);
        }}
      />

      <PeerGroupDrawer
        open={activeDrawer === 'peer-group'}
        onClose={closeDrawer}
        groupId={peerGroupId}
        range={timeRange}
        onMemberClick={(user) => {
          closeDrawer();
          openReviewForUser(user);
        }}
      />

      <RiskyEntitiesDrawer
        open={activeDrawer === 'entities'}
        onClose={closeDrawer}
        title={entityDrawer?.title}
        subtitle={entityDrawer?.subtitle}
        users={entityDrawer?.users}
        totalCount={entityDrawer?.total}
        entityNoun={entityDrawer?.entityNoun}
        sourceHint={entityDrawer?.sourceHint}
        onUserClick={(row) => {
          closeDrawer();
          if (entityDrawer?.kind === 'host') openReviewForHost(row);
          else if (entityDrawer?.kind === 'ip') openReviewForIP(row);
          else openReviewForUser(row);
        }}
      />

      <IncidentsDrawer
        open={activeDrawer === 'incidents'}
        onClose={closeDrawer}
        title={incidentsDrawer?.title}
        subtitle={incidentsDrawer?.subtitle}
        range={timeRange}
        filter={incidentsDrawer?.filter}
        onIncidentClick={(inc) => {
          closeDrawer();
          openReviewForUser({ name: inc.entity_value, score: inc.score, reason: inc.title });
        }}
      />

      <MitrePickDrawer
        open={activeDrawer === 'mitre-pick'}
        onClose={closeDrawer}
        title={mitrePickDrawer?.title}
        subtitle={mitrePickDrawer?.subtitle}
        techniques={mitrePickDrawer?.techniques}
        tactics={mitrePickDrawer?.tactics}
        onPick={(pick) => {
          closeDrawer();
          handleMitreClick(pick);
        }}
      />
    </div>
  );
}
