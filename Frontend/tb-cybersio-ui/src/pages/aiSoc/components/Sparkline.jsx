import React from 'react';
import { Line, LineChart, ResponsiveContainer } from 'recharts';

export default function Sparkline({ data, color = '#38bdf8', height = 48 }) {
  const chartData = (data || []).map((value, index) => ({ index, value }));

  return (
    <div className="w-full min-w-0" style={{ height }}>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={chartData} margin={{ top: 4, right: 0, left: 0, bottom: 4 }}>
          <Line
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={1.5}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
