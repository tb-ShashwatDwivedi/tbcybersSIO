import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import Card from "../Common/Card";
import InfoPopover from "../reusables/InfoPopover";

const COLORS = [
    '#2563EB', // Blue
    '#059669', // Emerald
    '#F59E0B', // Amber
    '#EF4444', // Red
    '#6B7280', // Gray
    '#7C3AED', // Violet
    '#DB2777', // Pink
    '#0891B2', // Cyan
    '#65A30D', // Lime
    '#EA580C', // Orange
];


function ChartLegend({ items = [], colors = COLORS, dataKey = 'value', nameKey = 'name', compact = false }) {
    if (!items.length) return null;
    return (
        <ul
            className="hide-scrollbar w-full min-w-0"
            style={{
                listStyle: 'none',
                margin: 0,
                padding: 0,
                maxHeight: 250,
                overflowY: 'auto',
                scrollbarWidth: 'none',
                msOverflowStyle: 'none',
            }}
        >
            {items.map((entry, index) => {
                const fullText = entry[nameKey] || entry.key || entry.label || '';
                const value = entry[dataKey] ?? entry.doc_count ?? 0;
                return (
                    <li key={`legend-${index}`} className="flex items-center gap-1.5 mb-2 min-w-0 w-full">
                        <span
                            className="shrink-0"
                            style={{
                                width: 12,
                                height: 12,
                                borderRadius: '50%',
                                backgroundColor: colors[index % colors.length],
                            }}
                        />
                        <span className="inline-flex items-center min-w-0 max-w-[calc(100%-18px)] overflow-hidden">
                            <span
                                className={`truncate min-w-0 ${compact ? 'text-[10px]' : 'text-xs'}`}
                                title={fullText}
                            >
                                {fullText}
                            </span>
                            <span className="shrink-0 text-xs text-theme-text-secondary">: {value}</span>
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}

const PieChartCard = ({
    title,
    data = [],
    dataKey = "value",
    nameKey = "name",
    colors = COLORS,
    height = 300,
    outerRadius = 100,
    onPieClick = () => { },
    showPopover = false,
    popoverContent = '',
    showPercentLabel = true,
    compact = false
}) => {

    const isDataEmpty = !data || data.length === 0;
    const titleClassName = compact ? "text-base font-semibold theme-text-primary mb-4" : "text-lg font-semibold theme-text-primary mb-4";
    const titleInlineClassName = compact ? "text-base font-semibold theme-text-primary" : "text-lg font-semibold theme-text-primary";
    const minHeightClassName = compact ? "flex flex-col min-h-[220px]" : "flex flex-col min-h-[300px]";

    if (isDataEmpty) {
        return (
            <Card fullHeight fullWidth className={minHeightClassName}>
                <h3 className={titleClassName}>
                    {title}
                </h3>
                <div className="flex justify-center items-center h-full">
                    <p className="text-gray-500">No data available </p>
                </div>
            </Card>
        );
    }

    return (
        <Card fullHeight fullWidth className={minHeightClassName}>
            <div className="flex items-center justify-between mb-4">
                <h3 className={titleInlineClassName}>
                    {title}
                </h3>

                {showPopover && (
                    <InfoPopover
                        tooltipText="Click to view info"
                        title=""
                        position="right"
                        width="w-44"
                    >
                        {popoverContent}
                    </InfoPopover>
                )}
            </div>

            <div
                className="flex-grow w-full flex items-center gap-3"
                style={{ minHeight: `${height}px`, height: `${height}px` }}
            >
                <div className="shrink-0 w-[42%] min-w-[120px] max-w-[200px] h-full">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                        <Pie
                            data={data}
                            dataKey={dataKey}
                            nameKey={nameKey}
                            cx="50%"
                            cy="50%"
                            outerRadius="80%"
                            labelLine={false}
                            label={showPercentLabel
                                ? ({ percent }) =>
                                    percent > 0.08 ? `${(percent * 100).toFixed(0)}%` : ""
                                : false
                            }
                            onClick={onPieClick}
                        >

                            {data.map((entry, index) => (
                                <Cell
                                    key={`cell-${index}`}
                                    fill={colors[index % colors.length]}
                                    cursor="pointer"
                                />
                            ))}
                        </Pie>

                        <Tooltip
                            content={({ active, payload }) => {
                                if (active && payload && payload.length > 0) {
                                    const { [nameKey]: label, [dataKey]: value } =
                                        payload[0].payload;

                                    return (
                                        <div
                                            style={{
                                                background: '#1a2a3a',
                                                padding: '8px 12px',
                                                borderRadius: 8,
                                                color: '#fff',
                                                fontSize: 14
                                            }}
                                        >
                                            <strong>{label}: {value}</strong>
                                        </div>
                                    );
                                }
                                return null;
                            }}
                        />

                    </PieChart>
                </ResponsiveContainer>
                </div>
                <div className="flex-1 min-w-0 self-center">
                    <ChartLegend
                        items={data}
                        colors={colors}
                        dataKey={dataKey}
                        nameKey={nameKey}
                        compact={compact}
                    />
                </div>
            </div>
        </Card>
    );
};

export default PieChartCard;
