import { useState, useEffect, useCallback, useRef } from 'react';
import { Header } from './components/Header';
import { HeroCards } from './components/HeroCards';
import { RecentAlertsSection } from './components/RecentAlerts';
import { KPIGrid } from './components/KPICard';
import { DetailPanels } from './components/DetailPanels';
import { ReviewDrawer } from './components/ReviewDrawer';
import { TimeSliceDrawer } from './components/TimeSliceDrawer';
import { BaselineDrawer, PeerGroupDrawer } from './components/SpecialDrawers';
import { api } from './api';
import { mapKpis, mapAlert, buildPanelData, buildAiSummary, heroStats, headerStats, isHiddenAlertModule } from './adapter';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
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
  const isHiddenRef = useRef(false);
  const rangeRef = useRef(timeRange);
  rangeRef.current = timeRange;
  const load = useCallback(async opts => {
    if (typeof document !== 'undefined' && document.hidden && !opts?.fresh) return;
    const range = rangeRef.current;
    try {
      const [dash, alertRes, health, ingest, peers] = await Promise.all([api.dashboard(range, {
        fresh: opts?.fresh
      }), api.alerts(range, 200), api.ingestStatus().catch(() => null), api.peerGroups(range).catch(() => null)]);
      if (range !== rangeRef.current) return;
      setDashboard(dash);
      setPeerGroups(peers);
      setAlerts(alertRes.filter(a => !isHiddenAlertModule(a.module, a.detector_name)).map(mapAlert));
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
    load({
      fresh: true
    });
    const t = setInterval(() => load({
      fresh: true
    }), 15000);
    const onVis = () => {
      if (!document.hidden) load({
        fresh: true
      });
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [timeRange, load]);
  useEffect(() => {
    const handler = () => {
      isHiddenRef.current = document.hidden;
    };
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  }, []);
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
  const kpis = dashboard ? mapKpis(dashboard) : [];
  const hero = dashboard ? heroStats(dashboard, alertItems) : null;
  const header = dashboard ? headerStats(dashboard) : null;
  const aiSummary = dashboard ? buildAiSummary(dashboard, alertItems) : null;
  const panelData = dashboard ? buildPanelData(dashboard, alertItems, peerGroups) : null;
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
  const openReviewForKpi = useCallback(kpi => {
    if (kpi.module) {
      openTimeSlice(kpi.title, `Module: ${kpi.module.replace(/_/g, ' ')}`, {
        module: kpi.module,
        kpiKey: kpi.kpiKey
      });
      return;
    }
    setReviewAlert(undefined);
    setReviewMitre(undefined);
    setReviewKpiTitle(kpi.title);
    setReviewEntity(undefined);
    setReviewEntityType(undefined);
    setReviewEntityDetail(undefined);
    setActiveDrawer('review');
  }, [openTimeSlice]);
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
  const handleMitreClick = useCallback(techniqueId => {
    openTimeSlice(`MITRE ${techniqueId}`, `Alerts tagged ${techniqueId}`, {
      mitre: techniqueId
    });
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
    low: 'Low'
  };
  return /*#__PURE__*/_jsxs("div", {
    className: "min-h-screen bg-slate-950 text-slate-200",
    children: [/*#__PURE__*/_jsx(Header, {
      connected: connected,
      ingestLive: ingestLive,
      onQuickStatClick: handleQuickStatClick,
      timeRange: timeRange,
      setTimeRange: r => setTimeRange(r),
      tenant: tenant,
      setTenant: setTenant,
      stats: header
    }), /*#__PURE__*/_jsxs("main", {
      className: `px-6 py-5 space-y-5 max-w-[1600px] mx-auto transition-opacity ${loading ? 'opacity-40' : 'opacity-100'} ${verdictFlash ? 'ring-2 ring-emerald-500/20' : ''}`,
      children: [error && /*#__PURE__*/_jsx("div", {
        className: "rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-2 text-sm text-red-400",
        children: error
      }), verdictFlash && /*#__PURE__*/_jsxs("div", {
        className: "rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-4 py-2 text-sm text-emerald-400 flex items-center gap-2",
        children: [/*#__PURE__*/_jsx("span", {
          className: "w-2 h-2 rounded-full bg-emerald-400 animate-pulse"
        }), "Verdict saved locally (read-only mode \u2014 not written to OpenSearch)."]
      }), loading && !dashboard ? /*#__PURE__*/_jsx("div", {
        className: "flex items-center justify-center py-32",
        children: /*#__PURE__*/_jsxs("div", {
          className: "flex flex-col items-center gap-3",
          children: [/*#__PURE__*/_jsx("div", {
            className: "w-8 h-8 border-2 border-sky-500/30 border-t-sky-500 rounded-full animate-spin"
          }), /*#__PURE__*/_jsx("span", {
            className: "text-sm text-slate-500",
            children: "Loading dashboard from OpenSearch\u2026"
          })]
        })
      }) : dashboard && hero && panelData ? /*#__PURE__*/_jsxs(_Fragment, {
        children: [/*#__PURE__*/_jsx(HeroCards, {
          hero: hero,
          onThreatLevel: () => openTimeSlice('Critical Alerts', 'Threat level driven by open incidents', {
            severity: 'critical'
          }),
          onActiveAlerts: () => openTimeSlice('All Alerts', `${hero.activeAlerts} open alerts in window`),
          onCriticalAlerts: () => openTimeSlice('Critical Alerts', 'Critical severity only', {
            severity: 'critical'
          })
        }), /*#__PURE__*/_jsx(RecentAlertsSection, {
          alerts: alerts.slice(0, 6),
          aiSummary: aiSummary,
          onAlertClick: openReviewForAlert,
          onViewAll: () => openTimeSlice('All Alerts', `${panelData.totalAlerts} alerts in window`)
        }), /*#__PURE__*/_jsx(KPIGrid, {
          kpis: kpis,
          onKpiClick: openReviewForKpi
        }), /*#__PURE__*/_jsx(DetailPanels, {
          data: panelData,
          onAlertClick: a => {
            const full = alerts.find(x => x.id === a.id);
            if (full) openReviewForAlert(full);
          },
          onUserClick: openReviewForUser,
          onHostClick: openReviewForHost,
          onIPClick: openReviewForIP,
          onTimeSliceClick: (label, filter) => openTimeSlice(label, filter ? undefined : 'Alerts for selected time window', filter),
          onSeverityClick: severity => openTimeSlice(`${severityLabels[severity]} Alerts`, `${severity} severity in window`, {
            severity
          }),
          onPeerGroupClick: openPeerGroup,
          onMitreClick: handleMitreClick
        }), /*#__PURE__*/_jsxs("div", {
          className: "pt-4 border-t border-white/5 flex flex-wrap items-center gap-3 text-[10px] text-slate-600",
          children: [/*#__PURE__*/_jsx("span", {
            children: "Data Sources (read-only):"
          }), ['tbsiem-incidents-v8', 'tbsiem-detections-v8', 'tbsiem-entity-risk-v8', 'tbsiem-features-v8', 'tbsiem-baselines-v8', 'tbsiem-peer-groups-v8'].map(src => /*#__PURE__*/_jsx("span", {
            className: "px-2 py-0.5 rounded bg-white/5 font-mono",
            children: src
          }, src)), /*#__PURE__*/_jsxs("span", {
            className: "ml-auto",
            children: ["Live \xB7 ", dashboard.generatedAt ? new Date(dashboard.generatedAt).toLocaleString('en-IN') : '—']
          })]
        })]
      }) : null]
    }), /*#__PURE__*/_jsx(ReviewDrawer, {
      open: activeDrawer === 'review',
      range: timeRange,
      onClose: closeDrawer,
      alert: reviewAlert,
      kpiTitle: reviewKpiTitle,
      mitreFilter: reviewMitre,
      entity: reviewEntity,
      entityType: reviewEntityType,
      entityDetail: reviewEntityDetail,
      alerts: alerts,
      onVerdictSaved: handleVerdictSaved,
      onRelatedAlertClick: openReviewForAlert
    }), /*#__PURE__*/_jsx(TimeSliceDrawer, {
      open: activeDrawer === 'time-slice',
      onClose: closeDrawer,
      title: timeSliceTitle,
      subtitle: timeSliceSubtitle,
      filter: timeSliceFilter,
      range: timeRange,
      alerts: alerts,
      onAlertClick: openReviewForAlert
    }), /*#__PURE__*/_jsx(BaselineDrawer, {
      open: activeDrawer === 'baseline',
      onClose: closeDrawer,
      entity: baselineEntity,
      onViewRelated: () => {
        closeDrawer();
        openTimeSlice('Related Alerts', `Alerts related to ${baselineEntity}`);
      }
    }), /*#__PURE__*/_jsx(PeerGroupDrawer, {
      open: activeDrawer === 'peer-group',
      onClose: closeDrawer,
      groupId: peerGroupId,
      range: timeRange,
      onMemberClick: user => {
        closeDrawer();
        openReviewForUser(user);
      }
    })]
  });
}