import React, { useCallback, useMemo, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts";

const compactFmt = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
export const compactNumber = (n) => compactFmt.format(Number(n) || 0);

/** Spike = ≥5× the median non-zero bucket (and ≥10); log scale auto-on when peak ≥20× median. */
export function trendStats(data) {
  const vals = (data || []).map((v) => Number(v) || 0);
  const total = vals.reduce((s, v) => s + v, 0);
  const max = vals.length ? Math.max(...vals) : 0;
  const peakIdx = vals.indexOf(max);
  const nonZero = vals.filter((v) => v > 0).sort((a, b) => a - b);
  const median = nonZero.length ? nonZero[Math.floor(nonZero.length / 2)] : 0;
  const spikeThreshold = Math.max(10, median * 5);
  return {
    total,
    max,
    peakIdx,
    avg: vals.length ? total / vals.length : 0,
    median,
    zeroCount: vals.length - nonZero.length,
    spikeThreshold,
    skewed: median > 0 && max >= median * 20,
  };
}

function TrendTooltip({ active, payload, stats, data }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  const idx = Number(p.idx ?? payload[0].payload?.idx);
  // Recharts overwrites `value` with the plotted dataKey (`y`); use `count` for alert totals.
  const count = Number(p.count) || Number(data?.[idx]) || 0;
  const pct = stats.total > 0 ? ((count / stats.total) * 100).toFixed(1) : "0";
  return (
    <div className="rounded-lg border theme-border-primary theme-bg-secondary px-3 py-2 text-xs shadow-lg">
      <div className="theme-text-secondary mb-0.5">{p.label}</div>
      <div className="theme-text-primary font-semibold tabular-nums">
        {count === 0 ? "No alerts" : `${count.toLocaleString("en-IN")} alerts`}
      </div>
      {count > 0 && <div className="theme-text-tertiary tabular-nums">{pct}% of window</div>}
      {p.spike && (
        <div className="text-red-400 font-medium mt-0.5">
          Spike · {stats.median > 0 ? `${Math.round(count / stats.median)}× typical` : "unusually high"}
        </div>
      )}
    </div>
  );
}

export function AlertTrendChart({
  data,
  labels,
  height = 220,
  color = "#38bdf8",
  bucketLabel = "bucket",
  onBucketClick,
}) {
  const stats = useMemo(() => trendStats(data), [data]);
  const [scaleChoice, setScaleChoice] = useState(null);
  const useLog = (scaleChoice ?? (stats.skewed ? "log" : "linear")) === "log";
  const toY = (v) => (useLog ? Math.log10(v + 1) : v);
  const rows = (data || []).map((raw, i) => {
    const count = Number(raw) || 0;
    return {
      idx: String(i),
      label: labels?.[i] ?? String(i),
      count,
      y: toY(count),
      spike: count >= stats.spikeThreshold,
    };
  });
  const logTicks = [0];
  for (let t = 10; ; t *= 10) {
    logTicks.push(Math.log10(t + 1));
    if (t >= stats.max) break;
  }
  const fromY = (y) => (useLog ? Math.round(10 ** y - 1) : y);

  const fireBucketClick = useCallback(
    (payload, source) => {
      console.log("[AlertTrendChart] fireBucketClick", { source, payload, hasHandler: Boolean(onBucketClick) });
      if (!onBucketClick || payload?.idx == null) return;
      onBucketClick(payload, Number(payload.idx));
    },
    [onBucketClick],
  );
 

  const renderDot = ({ cx, cy, payload, index }) => {
    if (cx == null || cy == null) return null;
    const hitTarget = onBucketClick ? (
      <circle
        cx={cx}
        cy={cy}
        r={12}
        fill="transparent"
        style={{ cursor: "pointer" }}
        onClick={(e) => {
          e.stopPropagation();
          console.log("[AlertTrendChart] dot hit", { index, payload, cx, cy, event: e.type });
          fireBucketClick(payload, "dot");
        }}
      />
    ) : null;
    if (payload.count === 0) {
      return (
        <g key={index}>
          {hitTarget}
          <circle cx={cx} cy={cy} r={2.5} fill="none" stroke="#64748b" strokeWidth={1.5} pointerEvents="none" />
        </g>
      );
    }
    if (payload.spike) {
      return (
        <g key={index}>
          {hitTarget}
          <circle cx={cx} cy={cy} r={8} fill="rgba(239,68,68,0.2)" pointerEvents="none" />
          <circle cx={cx} cy={cy} r={4} fill="#ef4444" stroke="#fff" strokeWidth={1.5} pointerEvents="none" />
        </g>
      );
    }
    return (
      <g key={index}>
        {hitTarget}
        <circle cx={cx} cy={cy} r={3} fill={color} stroke="rgba(15,23,42,0.8)" strokeWidth={1.5} pointerEvents="none" />
      </g>
    );
  };

  const peakLabel = rows[stats.peakIdx]?.label;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-[11px] theme-text-secondary">
        <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
          <span>
            Total <strong className="theme-text-primary">{stats.total.toLocaleString("en-IN")}</strong>
          </span>
          {/* {stats.max > 0 && (
            <span>
              Peak <strong className="theme-text-primary">{compactNumber(stats.max)}</strong> on {peakLabel}
            </span>
          )}
          <span>
            Avg/{bucketLabel} <strong className="theme-text-primary">{compactNumber(Math.round(stats.avg))}</strong>
          </span>
          {stats.zeroCount > 0 && (
            <span>
              {stats.zeroCount} empty {bucketLabel}
              {stats.zeroCount === 1 ? "" : "s"}
            </span>
          )} */}
        </div>
        <div className="inline-flex rounded-md border theme-border-primary overflow-hidden" role="group" aria-label="Y-axis scale">
          {["linear", "log"].map((s) => {
            const on = (s === "log") === useLog;
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={(e) => {
                  e.stopPropagation();
                  setScaleChoice(s);
                }}
                className={`px-2 py-0.5 text-[10px] font-medium capitalize transition-colors ${
                  on ? "bg-sky-500/20 text-sky-400" : "theme-text-secondary hover:theme-bg-tertiary"
                }`}
              >
                {s}
              </button>
            );
          })}
        </div>
      </div>
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart
          data={rows}
          margin={{ top: 12, right: 12, bottom: 0, left: 0 }}
          className={onBucketClick ? "cursor-pointer" : undefined}
          onClick={(state, event) => {
            const idx = state?.activeIndex ?? state?.activeTooltipIndex;
            console.log("[AlertTrendChart] chart click", {
              state,
              activeIndex: state?.activeIndex,
              activeTooltipIndex: state?.activeTooltipIndex,
              activeLabel: state?.activeLabel,
              activePayload: state?.activePayload,
              resolvedIdx: idx,
              eventType: event?.type,
            });
            if (idx == null) return;
            const row = rows[Number(idx)];
            if (row) fireBucketClick(row, "chart");
          }}
        >
          <defs>
            <linearGradient id="alertTrendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="rgba(148,163,184,0.15)" />
          <XAxis
            dataKey="idx"
            type="category"
            tick={{ fontSize: 10, fill: "#64748b" }}
            tickFormatter={(idx) => rows[Number(idx)]?.label ?? ""}
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
            minTickGap={16}
          />
          <YAxis
            width={44}
            tick={{ fontSize: 10, fill: "#64748b" }}
            tickLine={false}
            axisLine={false}
            ticks={useLog ? logTicks : undefined}
            domain={useLog ? [0, logTicks[logTicks.length - 1]] : [0, "auto"]}
            tickFormatter={(y) => compactNumber(fromY(y))}
            allowDecimals={false}
          />
          <Tooltip
            content={<TrendTooltip stats={stats} data={data} />}
            cursor={{ stroke: "rgba(148,163,184,0.4)", strokeDasharray: "3 3" }}
          />
          {stats.avg > 0 && (
            <ReferenceLine
              y={toY(stats.avg)}
              stroke="#94a3b8"
              strokeDasharray="4 4"
              label={{ value: `avg ${compactNumber(Math.round(stats.avg))}`, position: "insideTopRight", fontSize: 10, fill: "#94a3b8" }}
            />
          )}
          <Area
            type="monotone"
            dataKey="y"
            stroke={color}
            strokeWidth={2}
            fill="url(#alertTrendFill)"
            dot={renderDot}
            activeDot={{ r: 6, stroke: "#fff", strokeWidth: 2, fill: color }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
      {useLog && (
        <p className="text-[10px] theme-text-tertiary mt-1">
          Log scale: low-volume {bucketLabel}s stay visible next to spikes. Hover a point for the exact count.
        </p>
      )}
    </div>
  );
}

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
          onClick={(e) => {
            e.stopPropagation();
            if (d.severity) onBarClick?.(d.severity);
          }}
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
