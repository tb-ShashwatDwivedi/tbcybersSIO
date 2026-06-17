import React from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import Sparkline from './Sparkline';
import StatusBadge, { StatusDot } from './StatusBadge';
import { innerCard, trendNegative, trendPositive } from './themeClasses';

export default function KpiCard({ kpi, sparkColor, onClick }) {
  const trendColor = kpi.trendPositive ? trendPositive : trendNegative;
  const TrendIcon = kpi.trendDirection === 'up' ? TrendingUp : TrendingDown;

  return (
    <button
      type="button"
      onClick={() => onClick?.(kpi)}
      className={`text-left w-full p-3 cursor-pointer ${innerCard}`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {/* <StatusDot status={kpi.status} /> */}
          <span className="text-[11px] theme-text-secondary truncate">{kpi.title}</span>
        </div>
        {/* <StatusBadge status={kpi.status} /> */}
      </div>

      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xl font-bold theme-text-primary tabular-nums leading-none">{kpi.value}</p>
          <div className={`flex items-center gap-0.5 mt-1.5 text-[10px] ${trendColor}`}>
            <TrendIcon className="h-3 w-3 shrink-0" />
            <span>{kpi.trend}% vs prev</span>
          </div>
        </div>
        {/* <div className="w-[45%] shrink-0">
          <Sparkline data={kpi.sparklineData} color={sparkColor} height={40} />
        </div> */}
      </div>

      {/* <p className="text-[10px] theme-text-secondary mt-2 truncate">{kpi.source}</p> */}
    </button>
  );
}
