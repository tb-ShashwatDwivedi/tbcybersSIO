import React from "react";
export function Sparkline({
  data,
  width = 80,
  height = 28,
  stroke = "#38bdf8",
  fill = "rgba(56, 189, 248, 0.12)",
  strokeWidth = 1.5,
}) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const stepX = width / (data.length - 1);
  const points = data.map((d, i) => {
    const x = i * stepX;
    const y = height - ((d - min) / range) * (height - 4) - 2;
    return `${x},${y}`;
  });
  const linePath = `M ${points.join(" L ")}`;
  const fillPath = `${linePath} L ${width},${height} L 0,${height} Z`;
  return (
    <svg width={width} height={height} className="overflow-visible">
      <path d={fillPath} fill={fill} stroke="none" />
      <path
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
export function Donut({
  percentage,
  size = 80,
  strokeWidth = 8,
  color = "#f59e0b",
  trackColor = "rgba(255,255,255,0.08)",
  label,
  sublabel,
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;
  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{
        width: size,
        height: size,
      }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {label && <span className="text-lg font-bold theme-text-primary">{label}</span>}
        {sublabel && (
          <span className="text-[10px] theme-text-secondary uppercase tracking-wide">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
}
export function SeverityBars({ data, onBarClick }) {
  const max = Math.max(...data.map((d) => d.count), 1);
  return (
    <div className="space-y-1.5">
      {data.map((d) => (
        <button
          key={d.label}
          type="button"
          disabled={!onBarClick || d.count === 0}
          onClick={() => d.severity && onBarClick?.(d.severity)}
          className={`w-full flex items-center gap-2 text-left rounded-md px-1 py-0.5 -mx-1 transition-colors ${onBarClick && d.count > 0 ? "hover:theme-bg-tertiary cursor-pointer" : "cursor-default"}`}
        >
          <span className="text-[10px] theme-text-secondary w-12 shrink-0">
            {d.label}
          </span>
          <div className="flex-1 h-3 v2-fill-subtle rounded-sm overflow-hidden">
            <div
              className="h-full rounded-sm transition-all duration-700 ease-out"
              style={{
                width: `${(d.count / max) * 100}%`,
                backgroundColor: d.color,
              }}
            />
          </div>
          <span className="text-[10px] theme-text-secondary w-6 text-right tabular-nums">
            {d.count}
          </span>
        </button>
      ))}
    </div>
  );
}
export function LineChart({
  data,
  height = 200,
  color = "#38bdf8",
  labels,
  onClick,
  yLabels,
}) {
  const width = 720;
  const padding = {
    top: 16,
    right: 16,
    bottom: 28,
    left: 40,
  };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;
  const min = 0;
  const max = Math.max(...data) * 1.15;
  const range = max - min || 1;
  const stepX = data.length > 1 ? chartW / (data.length - 1) : chartW;
  // Dense hourly: every 3rd; week: all days; month: ~10 ticks.
  const labelEvery =
    data.length <= 12 ? 1 : data.length <= 24 ? 3 : Math.ceil(data.length / 10);
  const yTicks = yLabels || [
    0,
    Math.floor(max * 0.25),
    Math.floor(max * 0.5),
    Math.floor(max * 0.75),
    Math.floor(max),
  ];
  const points = data.map((d, i) => {
    const x = padding.left + i * stepX;
    const y = padding.top + chartH - ((d - min) / range) * chartH;
    return {
      x,
      y,
      value: d,
    };
  });
  const linePath = `M ${points.map((p) => `${p.x},${p.y}`).join(" L ")}`;
  const areaPath = `${linePath} L ${points[points.length - 1].x},${padding.top + chartH} L ${points[0].x},${padding.top + chartH} Z`;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full"
      style={{
        height,
      }}
      preserveAspectRatio="none"
    >
      {yTicks.map((tick, i) => {
        const y = padding.top + chartH - (tick / range) * chartH;
        return (
          <g key={i}>
            <line
              x1={padding.left}
              y1={y}
              x2={width - padding.right}
              y2={y}
              stroke="rgba(255,255,255,0.05)"
              strokeWidth={1}
            />
            <text
              x={padding.left - 8}
              y={y + 3}
              textAnchor="end"
              fontSize={10}
              fill="#64748b"
              className="tabular-nums"
            >
              {tick}
            </text>
          </g>
        );
      })}
      <path d={areaPath} fill="rgba(56,189,248,0.08)" />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {points.map((p, i) => (
        <g key={i} className="cursor-pointer" onClick={() => onClick?.(i)}>
          <rect
            x={p.x - stepX / 2}
            y={padding.top}
            width={stepX}
            height={chartH}
            fill="transparent"
          />
          <circle
            cx={p.x}
            cy={p.y}
            r={3}
            fill={color}
            className="opacity-60 hover:opacity-100 transition-opacity"
          />
          {labels && i % labelEvery === 0 && (
            <text
              x={p.x}
              y={height - 8}
              textAnchor="middle"
              fontSize={10}
              fill="#64748b"
            >
              {labels[i]}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
export function Gauge({ value, max = 100, size = 80, label }) {
  const percentage = Math.min((value / max) * 100, 100);
  const radius = (size - 12) / 2;
  const circumference = Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;
  const color =
    percentage > 70 ? "#ef4444" : percentage > 40 ? "#f59e0b" : "#22c55e";
  return (
    <div
      className="relative inline-flex flex-col items-center justify-center"
      style={{
        width: size,
        height: size / 2 + 8,
      }}
    >
      <svg width={size} height={size / 2 + 4} className="overflow-visible">
        <path
          d={`M 6 ${size / 2} A ${radius} ${radius} 0 0 1 ${size - 6} ${size / 2}`}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={6}
          strokeLinecap="round"
        />
        <path
          d={`M 6 ${size / 2} A ${radius} ${radius} 0 0 1 ${size - 6} ${size / 2}`}
          fill="none"
          stroke={color}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute bottom-0 flex flex-col items-center">
        <span className="text-base font-bold theme-text-primary tabular-nums">
          {value}%
        </span>
        {label && (
          <span className="text-[9px] theme-text-secondary uppercase">{label}</span>
        )}
      </div>
    </div>
  );
}
export function ProgressBar({
  value,
  max,
  color = "#38bdf8",
  label,
  rightLabel,
}) {
  const pct = (value / max) * 100;
  return (
    <div className="space-y-1">
      {label && (
        <div className="flex justify-between text-[11px]">
          <span className="theme-text-secondary">{label}</span>
          {rightLabel && (
            <span className="theme-text-secondary tabular-nums">{rightLabel}</span>
          )}
        </div>
      )}
      <div className="h-2 v2-fill-subtle rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700 ease-out"
          style={{
            width: `${pct}%`,
            backgroundColor: color,
          }}
        />
      </div>
    </div>
  );
}
