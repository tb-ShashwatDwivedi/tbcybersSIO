import { TrendingUp, TrendingDown, ArrowRight } from 'lucide-react';
import { Sparkline, Donut, Gauge } from './Charts';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
const statusDot = {
  critical: 'bg-red-500',
  warning: 'bg-amber-500',
  normal: 'bg-emerald-500',
  elevated: 'bg-sky-500'
};
export function KPICard({
  kpi,
  onClick
}) {
  const sparkColor = kpi.status === 'critical' ? '#ef4444' : kpi.status === 'warning' ? '#f59e0b' : kpi.status === 'elevated' ? '#38bdf8' : '#22c55e';
  return /*#__PURE__*/_jsxs("button", {
    onClick: onClick,
    className: "group relative text-left rounded-xl border border-white/10 bg-slate-900/60 p-4 hover:border-sky-500/30 hover:bg-slate-900/90 transition-all duration-300 hover:shadow-lg hover:shadow-sky-500/5",
    children: [/*#__PURE__*/_jsxs("div", {
      className: "flex items-start justify-between mb-3",
      children: [/*#__PURE__*/_jsxs("div", {
        className: "flex items-center gap-2",
        children: [/*#__PURE__*/_jsx("span", {
          className: "text-[9px] font-bold text-slate-600 tabular-nums",
          children: kpi.number
        }), /*#__PURE__*/_jsx("span", {
          className: `w-1.5 h-1.5 rounded-full ${statusDot[kpi.status]}`
        })]
      }), /*#__PURE__*/_jsxs("div", {
        className: `flex items-center gap-0.5 text-[10px] font-semibold tabular-nums ${kpi.trend === 'up' ? 'text-red-400' : 'text-emerald-400'}`,
        children: [kpi.trend === 'up' ? /*#__PURE__*/_jsx(TrendingUp, {
          className: "w-3 h-3"
        }) : /*#__PURE__*/_jsx(TrendingDown, {
          className: "w-3 h-3"
        }), kpi.change > 0 ? '+' : '', kpi.change, "%"]
      })]
    }), /*#__PURE__*/_jsx("h3", {
      className: "text-xs font-medium text-slate-400 leading-tight min-h-[2rem] mb-2",
      children: kpi.title
    }), /*#__PURE__*/_jsx("div", {
      className: "mb-3",
      children: /*#__PURE__*/_jsx(KpiVisual, {
        kpi: kpi,
        sparkColor: sparkColor
      })
    }), /*#__PURE__*/_jsxs("div", {
      className: "flex items-center justify-between pt-2 border-t border-white/5",
      children: [/*#__PURE__*/_jsx("span", {
        className: "text-[10px] text-slate-500 group-hover:text-sky-400 transition-colors",
        children: kpi.footer
      }), /*#__PURE__*/_jsx(ArrowRight, {
        className: "w-3 h-3 text-slate-600 group-hover:text-sky-400 group-hover:translate-x-0.5 transition-all"
      })]
    })]
  });
}
function KpiVisual({
  kpi,
  sparkColor
}) {
  const val = Number(kpi.value) || 0;
  const spark = kpi.sparkline?.length ? kpi.sparkline : [0];
  const sparkMax = Math.max(...spark, 1);
  if (kpi.widget === 'percentage') {
    return /*#__PURE__*/_jsxs("div", {
      className: "flex items-center gap-3",
      children: [/*#__PURE__*/_jsx(Donut, {
        percentage: Math.min(val, 100),
        size: 64,
        strokeWidth: 6,
        color: "#f59e0b",
        label: `${val}${kpi.unit === '%' ? '%' : ''}`
      }), /*#__PURE__*/_jsxs("div", {
        className: "flex-1 min-w-0",
        children: [/*#__PURE__*/_jsxs("div", {
          className: "text-2xl font-bold text-white tabular-nums",
          children: [val, kpi.unit === '%' ? '%' : '']
        }), kpi.unit && kpi.unit !== '%' && /*#__PURE__*/_jsx("div", {
          className: "text-xs text-slate-500",
          children: kpi.unit
        }), /*#__PURE__*/_jsx(Sparkline, {
          data: spark,
          stroke: sparkColor,
          fill: "rgba(245,158,11,0.1)"
        })]
      })]
    });
  }
  if (kpi.widget === 'gauge') {
    return /*#__PURE__*/_jsxs("div", {
      className: "flex items-center gap-3",
      children: [/*#__PURE__*/_jsx(Gauge, {
        value: val,
        max: 100,
        size: 80
      }), /*#__PURE__*/_jsxs("div", {
        children: [/*#__PURE__*/_jsxs("div", {
          className: "text-2xl font-bold text-white tabular-nums",
          children: [val, kpi.unit === '%' ? '%' : '']
        }), kpi.unit && kpi.unit !== '%' && /*#__PURE__*/_jsx("div", {
          className: "text-xs text-slate-500",
          children: kpi.unit
        })]
      })]
    });
  }

  // counter (default)
  return /*#__PURE__*/_jsxs("div", {
    children: [/*#__PURE__*/_jsxs("div", {
      className: "flex items-baseline gap-2",
      children: [/*#__PURE__*/_jsx("span", {
        className: "text-3xl font-bold text-white tabular-nums",
        children: val.toLocaleString()
      }), kpi.unit && /*#__PURE__*/_jsx("span", {
        className: "text-xs text-slate-500",
        children: kpi.unit
      })]
    }), /*#__PURE__*/_jsx("div", {
      className: "mt-1",
      children: /*#__PURE__*/_jsx(Sparkline, {
        data: spark,
        stroke: sparkColor,
        fill: `rgba(56,189,248,0.1)`
      })
    }), val === 0 && sparkMax <= 1 && /*#__PURE__*/_jsx("div", {
      className: "mt-2 flex gap-0.5 h-4",
      children: spark.map((v, i) => /*#__PURE__*/_jsx("div", {
        className: "flex-1 rounded-sm bg-white/5",
        style: {
          height: `${v / sparkMax * 100}%`
        }
      }, i))
    })]
  });
}
export function KPIGrid({
  kpis,
  onKpiClick
}) {
  return /*#__PURE__*/_jsxs("div", {
    children: [/*#__PURE__*/_jsxs("div", {
      className: "flex items-center gap-2 mb-3",
      children: [/*#__PURE__*/_jsxs("h2", {
        className: "text-sm font-semibold text-white flex items-center gap-2",
        children: [/*#__PURE__*/_jsx("span", {
          className: "w-1 h-4 rounded-full bg-sky-500"
        }), "Security KPIs"]
      }), /*#__PURE__*/_jsxs("span", {
        className: "text-xs text-slate-500",
        children: [kpis.length, " metrics \xB7 tbsiem-detections-v8"]
      })]
    }), /*#__PURE__*/_jsx("div", {
      className: "grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3",
      children: kpis.map(kpi => /*#__PURE__*/_jsx(KPICard, {
        kpi: kpi,
        onClick: () => onKpiClick(kpi)
      }, `${kpi.number}-${kpi.title}`))
    })]
  });
}