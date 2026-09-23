import { AlertTriangle, Bell, ShieldAlert, ArrowRight, TrendingUp, TrendingDown } from 'lucide-react';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function HeroCards({
  hero,
  onThreatLevel,
  onActiveAlerts,
  onCriticalAlerts
}) {
  const trendUp = hero.activeAlertsTrend.startsWith('+');
  const critTrendUp = hero.criticalAlertsTrend.startsWith('+');
  return /*#__PURE__*/_jsxs("div", {
    className: "grid grid-cols-1 md:grid-cols-3 gap-4",
    children: [/*#__PURE__*/_jsx(HeroCard, {
      label: "THREAT LEVEL",
      value: hero.threatLevel,
      score: hero.threatScore,
      subtitle: hero.threatSubtitle,
      icon: /*#__PURE__*/_jsx(ShieldAlert, {
        className: "w-6 h-6 text-red-400"
      }),
      gradient: "from-red-500/10 to-red-900/5",
      border: "border-red-500/30",
      actionText: "View critical incidents",
      onClick: onThreatLevel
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