import { useState, useEffect } from 'react';
import { Shield } from 'lucide-react';
import { formatClock } from './ui';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function Header({
  connected,
  ingestLive,
  onQuickStatClick,
  timeRange,
  setTimeRange,
  tenant,
  setTenant,
  stats
}) {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);
  const ranges = ['24h', '7d', '30d'];
  return /*#__PURE__*/_jsx("header", {
    className: "sticky top-0 z-40 bg-slate-950/95 backdrop-blur-md border-b border-white/10",
    children: /*#__PURE__*/_jsxs("div", {
      className: "px-6 py-3",
      children: [/*#__PURE__*/_jsxs("div", {
        className: "flex items-center justify-between gap-4",
        children: [/*#__PURE__*/_jsxs("div", {
          className: "flex items-center gap-6",
          children: [/*#__PURE__*/_jsxs("div", {
            className: "flex items-center gap-2",
            children: [/*#__PURE__*/_jsx("div", {
              className: "w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-cyan-600 flex items-center justify-center shadow-lg shadow-sky-500/20",
              children: /*#__PURE__*/_jsx(Shield, {
                className: "w-5 h-5 text-white",
                strokeWidth: 2.5
              })
            }), /*#__PURE__*/_jsx("div", {
              children: /*#__PURE__*/_jsx("span", {
                className: "text-lg font-bold text-white tracking-tight",
                children: "CyberSIO"
              })
            })]
          }), /*#__PURE__*/_jsx("nav", {
            className: "hidden md:flex items-center gap-1",
            children: /*#__PURE__*/_jsx("button", {
              className: "px-3 py-1.5 text-sm font-medium text-sky-400 bg-sky-500/10 rounded-md",
              children: "Security KPIs"
            })
          })]
        }), /*#__PURE__*/_jsx("div", {
          className: "flex items-center gap-4",
          children: /*#__PURE__*/_jsx("span", {
            className: "text-xs text-slate-400 tabular-nums",
            children: formatClock(now)
          })
        })]
      }), /*#__PURE__*/_jsx("div", {
        className: "flex items-center justify-between gap-4 mt-3",
        children: /*#__PURE__*/_jsx("div", {
          className: "flex items-center gap-3",
          children: /*#__PURE__*/_jsx("div", {
            className: "flex items-center gap-1 bg-slate-800/60 rounded-md p-0.5",
            children: ranges.map(r => /*#__PURE__*/_jsx("button", {
              onClick: () => setTimeRange(r),
              className: `px-3 py-1 text-xs font-semibold rounded transition-all ${timeRange === r ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-slate-200'}`,
              children: r
            }, r))
          })
        })
      })]
    })
  });
}