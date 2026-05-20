import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  KpiTile,
  KpiRow,
  ChartCard,
  ChartGrid,
  ChartBox,
  chartMargins,
  axisTickStyle,
} from '../shared/DashboardPrimitives';

const sevDist = [
  { name: 'Critical', value: 88, fill: '#7f1d1d' },
  { name: 'High', value: 420, fill: '#ea580c' },
  { name: 'Medium', value: 1210, fill: '#ca8a04' },
  { name: 'Low', value: 640, fill: '#16a34a' },
];

const topAssets = [
  { asset: 'web-01', c: 142 },
  { asset: 'db-03', c: 118 },
  { asset: 'api-gw', c: 96 },
  { asset: 'win-ad', c: 84 },
  { asset: 'k8s-n1', c: 71 },
];

const remedTrend = [
  { t: 'Jan', n: 420 },
  { t: 'Feb', n: 512 },
  { t: 'Mar', n: 488 },
  { t: 'Apr', n: 601 },
];

function TbVaDashboard() {
  return (
    <div className="space-y-2 theme-text-primary">
      <KpiRow>
        <KpiTile label="Total vulnerabilities" value="2,358" accent="rose" />
        <KpiTile label="Remediation rate %" value="68.40" accent="emerald" />
        <KpiTile label="Vulnerability MTTR (d)" value="18.60" accent="sky" />
        <KpiTile label="Patch compliance %" value="87.10" accent="violet" />
      </KpiRow>

      <ChartGrid>
        <ChartCard title="Severity distribution">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={sevDist} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={54}>
                  {sevDist.map((e) => (
                    <Cell key={e.name} fill={e.fill} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
        <ChartCard title="Top vulnerable assets">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topAssets} layout="vertical" margin={{ top: 4, right: 8, left: 32, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" horizontal={false} />
                <XAxis type="number" tick={axisTickStyle} />
                <YAxis type="category" dataKey="asset" width={52} tick={axisTickStyle} />
                <Tooltip formatter={(v) => [v, 'CVE count']} />
                <Bar dataKey="c" fill="#f97316" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
        <ChartCard title="Remediation trend">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={remedTrend} margin={chartMargins}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis dataKey="t" tick={axisTickStyle} />
                <YAxis tick={axisTickStyle} width={28} />
                <Tooltip formatter={(v) => [v, 'Remediated']} />
                <Line type="monotone" dataKey="n" stroke="#22c55e" strokeWidth={2} dot={{ r: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
      </ChartGrid>
    </div>
  );
}

export default TbVaDashboard;
