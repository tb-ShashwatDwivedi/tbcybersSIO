import React from 'react';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function Sparkline({
  data,
  width = 80,
  height = 28,
  stroke = '#38bdf8',
  fill = 'rgba(56, 189, 248, 0.12)',
  strokeWidth = 1.5
}) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const stepX = width / (data.length - 1);
  const points = data.map((d, i) => {
    const x = i * stepX;
    const y = height - (d - min) / range * (height - 4) - 2;
    return `${x},${y}`;
  });
  const linePath = `M ${points.join(' L ')}`;
  const fillPath = `${linePath} L ${width},${height} L 0,${height} Z`;
  return /*#__PURE__*/_jsxs("svg", {
    width: width,
    height: height,
    className: "overflow-visible",
    children: [/*#__PURE__*/_jsx("path", {
      d: fillPath,
      fill: fill,
      stroke: "none"
    }), /*#__PURE__*/_jsx("path", {
      d: linePath,
      fill: "none",
      stroke: stroke,
      strokeWidth: strokeWidth,
      strokeLinecap: "round",
      strokeLinejoin: "round"
    })]
  });
}
export function Donut({
  percentage,
  size = 80,
  strokeWidth = 8,
  color = '#f59e0b',
  trackColor = 'rgba(255,255,255,0.08)',
  label,
  sublabel
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - percentage / 100 * circumference;
  return /*#__PURE__*/_jsxs("div", {
    className: "relative inline-flex items-center justify-center",
    style: {
      width: size,
      height: size
    },
    children: [/*#__PURE__*/_jsxs("svg", {
      width: size,
      height: size,
      className: "-rotate-90",
      children: [/*#__PURE__*/_jsx("circle", {
        cx: size / 2,
        cy: size / 2,
        r: radius,
        fill: "none",
        stroke: trackColor,
        strokeWidth: strokeWidth
      }), /*#__PURE__*/_jsx("circle", {
        cx: size / 2,
        cy: size / 2,
        r: radius,
        fill: "none",
        stroke: color,
        strokeWidth: strokeWidth,
        strokeDasharray: circumference,
        strokeDashoffset: offset,
        strokeLinecap: "round",
        className: "transition-all duration-700 ease-out"
      })]
    }), /*#__PURE__*/_jsxs("div", {
      className: "absolute inset-0 flex flex-col items-center justify-center",
      children: [label && /*#__PURE__*/_jsx("span", {
        className: "text-lg font-bold text-white",
        children: label
      }), sublabel && /*#__PURE__*/_jsx("span", {
        className: "text-[10px] text-slate-400 uppercase tracking-wide",
        children: sublabel
      })]
    })]
  });
}
export function SeverityBars({
  data,
  onBarClick
}) {
  const max = Math.max(...data.map(d => d.count), 1);
  return /*#__PURE__*/_jsx("div", {
    className: "space-y-1.5",
    children: data.map(d => /*#__PURE__*/_jsxs("button", {
      type: "button",
      disabled: !onBarClick || d.count === 0,
      onClick: () => d.severity && onBarClick?.(d.severity),
      className: `w-full flex items-center gap-2 text-left rounded-md px-1 py-0.5 -mx-1 transition-colors ${onBarClick && d.count > 0 ? 'hover:bg-white/5 cursor-pointer' : 'cursor-default'}`,
      children: [/*#__PURE__*/_jsx("span", {
        className: "text-[10px] text-slate-400 w-12 shrink-0",
        children: d.label
      }), /*#__PURE__*/_jsx("div", {
        className: "flex-1 h-3 bg-white/5 rounded-sm overflow-hidden",
        children: /*#__PURE__*/_jsx("div", {
          className: "h-full rounded-sm transition-all duration-700 ease-out",
          style: {
            width: `${d.count / max * 100}%`,
            backgroundColor: d.color
          }
        })
      }), /*#__PURE__*/_jsx("span", {
        className: "text-[10px] text-slate-300 w-6 text-right tabular-nums",
        children: d.count
      })]
    }, d.label))
  });
}
export function LineChart({
  data,
  height = 200,
  color = '#38bdf8',
  labels,
  onClick,
  yLabels
}) {
  const width = 720;
  const padding = {
    top: 16,
    right: 16,
    bottom: 28,
    left: 40
  };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;
  const min = 0;
  const max = Math.max(...data) * 1.15;
  const range = max - min || 1;
  const stepX = chartW / (data.length - 1);
  const yTicks = yLabels || [0, Math.floor(max * 0.25), Math.floor(max * 0.5), Math.floor(max * 0.75), Math.floor(max)];
  const points = data.map((d, i) => {
    const x = padding.left + i * stepX;
    const y = padding.top + chartH - (d - min) / range * chartH;
    return {
      x,
      y,
      value: d
    };
  });
  const linePath = `M ${points.map(p => `${p.x},${p.y}`).join(' L ')}`;
  const areaPath = `${linePath} L ${points[points.length - 1].x},${padding.top + chartH} L ${points[0].x},${padding.top + chartH} Z`;
  return /*#__PURE__*/_jsxs("svg", {
    viewBox: `0 0 ${width} ${height}`,
    className: "w-full",
    style: {
      height
    },
    preserveAspectRatio: "none",
    children: [yTicks.map((tick, i) => {
      const y = padding.top + chartH - tick / range * chartH;
      return /*#__PURE__*/_jsxs("g", {
        children: [/*#__PURE__*/_jsx("line", {
          x1: padding.left,
          y1: y,
          x2: width - padding.right,
          y2: y,
          stroke: "rgba(255,255,255,0.05)",
          strokeWidth: 1
        }), /*#__PURE__*/_jsx("text", {
          x: padding.left - 8,
          y: y + 3,
          textAnchor: "end",
          fontSize: 10,
          fill: "#64748b",
          className: "tabular-nums",
          children: tick
        })]
      }, i);
    }), /*#__PURE__*/_jsx("path", {
      d: areaPath,
      fill: "rgba(56,189,248,0.08)"
    }), /*#__PURE__*/_jsx("path", {
      d: linePath,
      fill: "none",
      stroke: color,
      strokeWidth: 2,
      strokeLinecap: "round",
      strokeLinejoin: "round"
    }), points.map((p, i) => /*#__PURE__*/_jsxs("g", {
      className: "cursor-pointer",
      onClick: () => onClick?.(i),
      children: [/*#__PURE__*/_jsx("rect", {
        x: p.x - stepX / 2,
        y: padding.top,
        width: stepX,
        height: chartH,
        fill: "transparent"
      }), /*#__PURE__*/_jsx("circle", {
        cx: p.x,
        cy: p.y,
        r: 3,
        fill: color,
        className: "opacity-60 hover:opacity-100 transition-opacity"
      }), labels && i % 3 === 0 && /*#__PURE__*/_jsx("text", {
        x: p.x,
        y: height - 8,
        textAnchor: "middle",
        fontSize: 10,
        fill: "#64748b",
        children: labels[i]
      })]
    }, i))]
  });
}
export function Gauge({
  value,
  max = 100,
  size = 80,
  label
}) {
  const percentage = Math.min(value / max * 100, 100);
  const radius = (size - 12) / 2;
  const circumference = Math.PI * radius;
  const offset = circumference - percentage / 100 * circumference;
  const color = percentage > 70 ? '#ef4444' : percentage > 40 ? '#f59e0b' : '#22c55e';
  return /*#__PURE__*/_jsxs("div", {
    className: "relative inline-flex flex-col items-center justify-center",
    style: {
      width: size,
      height: size / 2 + 8
    },
    children: [/*#__PURE__*/_jsxs("svg", {
      width: size,
      height: size / 2 + 4,
      className: "overflow-visible",
      children: [/*#__PURE__*/_jsx("path", {
        d: `M 6 ${size / 2} A ${radius} ${radius} 0 0 1 ${size - 6} ${size / 2}`,
        fill: "none",
        stroke: "rgba(255,255,255,0.08)",
        strokeWidth: 6,
        strokeLinecap: "round"
      }), /*#__PURE__*/_jsx("path", {
        d: `M 6 ${size / 2} A ${radius} ${radius} 0 0 1 ${size - 6} ${size / 2}`,
        fill: "none",
        stroke: color,
        strokeWidth: 6,
        strokeLinecap: "round",
        strokeDasharray: circumference,
        strokeDashoffset: offset,
        className: "transition-all duration-700 ease-out"
      })]
    }), /*#__PURE__*/_jsxs("div", {
      className: "absolute bottom-0 flex flex-col items-center",
      children: [/*#__PURE__*/_jsxs("span", {
        className: "text-base font-bold text-white tabular-nums",
        children: [value, "%"]
      }), label && /*#__PURE__*/_jsx("span", {
        className: "text-[9px] text-slate-400 uppercase",
        children: label
      })]
    })]
  });
}
export function ProgressBar({
  value,
  max,
  color = '#38bdf8',
  label,
  rightLabel
}) {
  const pct = value / max * 100;
  return /*#__PURE__*/_jsxs("div", {
    className: "space-y-1",
    children: [label && /*#__PURE__*/_jsxs("div", {
      className: "flex justify-between text-[11px]",
      children: [/*#__PURE__*/_jsx("span", {
        className: "text-slate-300",
        children: label
      }), rightLabel && /*#__PURE__*/_jsx("span", {
        className: "text-slate-400 tabular-nums",
        children: rightLabel
      })]
    }), /*#__PURE__*/_jsx("div", {
      className: "h-2 bg-white/5 rounded-full overflow-hidden",
      children: /*#__PURE__*/_jsx("div", {
        className: "h-full rounded-full transition-all duration-700 ease-out",
        style: {
          width: `${pct}%`,
          backgroundColor: color
        }
      })
    })]
  });
}