import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Bell, Activity, ArrowRight, TrendingUp, TrendingDown } from 'lucide-react';
import { api } from '../api';
import { Sparkline } from './Charts';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
const EPS_HISTORY_LEN = 60;
export function HeroCards({
  hero,
  onActiveAlerts,
  onCriticalAlerts
}) {
  const trendUp = hero.activeAlertsTrend.startsWith('+');
  const critTrendUp = hero.criticalAlertsTrend.startsWith('+');
  const {
    eps,
    epsHistory,
    epsStatus
  } = useOpenSearchEps();
  const epsDisplay = epsStatus === 'live' && eps != null ? eps.toLocaleString('en-IN') : epsStatus === 'error' ? '—' : '…';
  return /*#__PURE__*/_jsxs("div", {
    className: "grid grid-cols-1 md:grid-cols-3 gap-4",
    children: [/*#__PURE__*/_jsx(EpsHeroCard, {
      eps: epsDisplay,
      history: epsHistory,
      live: epsStatus === 'live',
      error: epsStatus === 'error'
    }), /*#__PURE__*/_jsx(HeroCard, {
      label: "ACTIVE ALERTS",
      value: String(hero.activeAlerts),
      trend: hero.activeAlertsTrend,
      trendUp: trendUp,
      subtitle: "Open alerts in window",
      icon: /*#__PURE__*/_jsx(Bell, {
        className: "w-6 h-6 text-sky-400"
      }),
      gradient: "from-sky-500/10 to-sky-900/5",
      border: "border-sky-500/30",
      actionText: "View alert trend",
      onClick: onActiveAlerts
    }), /*#__PURE__*/_jsx(HeroCard, {
      label: "CRITICAL ALERTS",
      value: String(hero.criticalAlerts),
      trend: hero.criticalAlertsTrend,
      trendUp: critTrendUp,
      subtitle: "Critical severity",
      icon: /*#__PURE__*/_jsx(AlertTriangle, {
        className: "w-6 h-6 text-orange-400"
      }),
      gradient: "from-orange-500/10 to-orange-900/5",
      border: "border-orange-500/30",
      actionText: "Review alerts",
      onClick: onCriticalAlerts
    })]
  });
}
function useOpenSearchEps() {
  const [eps, setEps] = useState(null);
  const [epsHistory, setEpsHistory] = useState([]);
  const [epsStatus, setEpsStatus] = useState('connecting');
  const prevRef = useRef(null);
  useEffect(() => {
    let cancelled = false;
    let timer;
    const tick = async () => {
      try {
        const {
          indexTotal
        } = await api.openSearchIndexing();
        if (cancelled) return;
        const prev = prevRef.current;
        if (prev != null) {
          const delta = indexTotal - prev;
          const sample = delta >= 0 ? delta : 0;
          setEps(sample);
          setEpsHistory(h => {
            const next = [...h, sample];
            return next.length > EPS_HISTORY_LEN ? next.slice(-EPS_HISTORY_LEN) : next;
          });
          setEpsStatus('live');
        }
        prevRef.current = indexTotal;
      } catch {
        if (!cancelled) setEpsStatus('error');
      }
      if (!cancelled) timer = window.setTimeout(tick, 1000);
    };
    tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);
  return {
    eps,
    epsHistory,
    epsStatus
  };
}
function EpsHeroCard({
  eps,
  history,
  live,
  error
}) {
  const spark = history.length >= 2 ? history : history.length === 1 ? [history[0], history[0]] : [0, 0];
  return /*#__PURE__*/_jsxs("div", {
    className: "relative text-left rounded-xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 to-emerald-900/5 bg-slate-900/60 p-5 overflow-hidden",
    children: [/*#__PURE__*/_jsxs("div", {
      className: "flex items-start justify-between",
      children: [/*#__PURE__*/_jsx("span", {
        className: "text-[10px] font-bold tracking-widest text-slate-400 uppercase",
        children: "EPS"
      }), /*#__PURE__*/_jsx(Activity, {
        className: `w-6 h-6 ${live ? 'text-emerald-400 animate-pulse' : 'text-slate-500'}`
      })]
    }), /*#__PURE__*/_jsxs("div", {
      className: "mt-4",
      children: [/*#__PURE__*/_jsxs("div", {
        className: "flex items-baseline gap-2",
        children: [/*#__PURE__*/_jsx("div", {
          className: "text-4xl font-bold text-white tracking-tight tabular-nums",
          children: eps
        }), live && /*#__PURE__*/_jsx("span", {
          className: "text-xs font-semibold text-emerald-400 uppercase tracking-wide",
          children: "live"
        })]
      }), /*#__PURE__*/_jsx("div", {
        className: "text-sm text-slate-400 mt-1",
        children: "logs / sec"
      })]
    }), /*#__PURE__*/_jsxs("div", {
      className: "mt-4 flex items-end justify-between gap-3",
      children: [/*#__PURE__*/_jsxs("div", {
        className: "min-w-0",
        children: [/*#__PURE__*/_jsx("p", {
          className: "text-[10px] font-medium text-slate-500 uppercase tracking-wide",
          children: "Last 1 min"
        }), error && /*#__PURE__*/_jsx("p", {
          className: "text-xs text-red-400/90 mt-1",
          children: "Ingest unreachable"
        })]
      }), /*#__PURE__*/_jsx("div", {
        className: "shrink-0 opacity-90",
        children: /*#__PURE__*/_jsx(Sparkline, {
          data: spark,
          width: 140,
          height: 36,
          stroke: "#34d399",
          fill: "rgba(52, 211, 153, 0.12)"
        })
      })]
    }), /*#__PURE__*/_jsx("div", {
      className: "absolute -right-8 -bottom-8 w-32 h-32 rounded-full bg-white/5 blur-2xl"
    })]
  });
}
function HeroCard({
  label,
  value,
  score,
  subtitle,
  trend,
  trendUp,
  icon,
  gradient,
  border,
  actionText,
  onClick
}) {
  return /*#__PURE__*/_jsxs("button", {
    onClick: onClick,
    className: `group relative text-left rounded-xl border ${border} bg-gradient-to-br ${gradient} bg-slate-900/60 p-5 hover:bg-slate-900/80 transition-all duration-300 hover:scale-[1.01] hover:shadow-xl overflow-hidden`,
    children: [/*#__PURE__*/_jsxs("div", {
      className: "flex items-start justify-between",
      children: [/*#__PURE__*/_jsx("span", {
        className: "text-[10px] font-bold tracking-widest text-slate-400 uppercase",
        children: label
      }), icon]
    }), /*#__PURE__*/_jsxs("div", {
      className: "mt-4",
      children: [/*#__PURE__*/_jsx("div", {
        className: "text-4xl font-bold text-white tracking-tight",
        children: value
      }), score && /*#__PURE__*/_jsx("div", {
        className: "text-sm text-slate-400 mt-1 tabular-nums",
        children: score
      }), trend && /*#__PURE__*/_jsxs("div", {
        className: `flex items-center gap-1 mt-2 text-sm font-semibold ${trendUp ? 'text-red-400' : 'text-emerald-400'}`,
        children: [trendUp ? /*#__PURE__*/_jsx(TrendingUp, {
          className: "w-4 h-4"
        }) : /*#__PURE__*/_jsx(TrendingDown, {
          className: "w-4 h-4"
        }), trend]
      })]
    }), /*#__PURE__*/_jsx("p", {
      className: "text-xs text-slate-400 mt-3",
      children: subtitle
    }), /*#__PURE__*/_jsxs("div", {
      className: "mt-4 flex items-center gap-1 text-xs font-medium text-sky-400 group-hover:gap-2 transition-all",
      children: [actionText, /*#__PURE__*/_jsx(ArrowRight, {
        className: "w-3.5 h-3.5"
      })]
    }), /*#__PURE__*/_jsx("div", {
      className: "absolute -right-8 -bottom-8 w-32 h-32 rounded-full bg-white/5 blur-2xl group-hover:bg-white/10 transition-colors"
    })]
  });
}
