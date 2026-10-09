const MODULES = [
  {
    id: "behavior_analysis",
    category: "Behavior Analysis",
    statusColor: "green",
    kpis: [
      { key: "rate", name: "Behavioral Anomaly Rate", widget: "percentage", target: 5 },
      { key: "highRisk", name: "High Risk Entity Count", widget: "counter", target: 30 },
      { key: "conversion", name: "Alert to Incident Conversion", widget: "gauge", target: 60 },
    ],
  },
  {
    id: "string_comparators",
    category: "String Comparator",
    statusColor: "blue",
    kpis: [
      { key: "rate", name: "Threat String Match Rate", widget: "percentage", target: 10 },
      { key: "highRisk", name: "High Confidence Match Count", widget: "counter", target: 150 },
      { key: "conversion", name: "True Positive Match Rate", widget: "gauge", target: 75 },
    ],
  },
  {
    id: "peer_group_analysis",
    category: "Peer Group Analysis",
    statusColor: "orange",
    kpis: [
      { key: "rate", name: "Peer Group Outlier Rate", widget: "percentage", target: 4 },
      { key: "highRisk", name: "High Risk Peer Deviation", widget: "counter", target: 15 },
      { key: "conversion", name: "Validated Peer Anomaly Rate", widget: "gauge", target: 70 },
    ],
  },
  {
    id: "robotic_behavior",
    category: "Robotic Behavior",
    statusColor: "purple",
    kpis: [
      { key: "rate", name: "Robotic Activity Detection", widget: "percentage", target: 15 },
      { key: "highRisk", name: "High Risk Bot Activity", widget: "counter", target: 50 },
      { key: "conversion", name: "Robotic Alert to Response", widget: "gauge", target: 65 },
    ],
  },
  {
    id: "sequence_analysis",
    category: "Sequence Analysis",
    statusColor: "orange",
    kpis: [
      { key: "rate", name: "Suspicious Sequence Detection", widget: "percentage", target: 3 },
      { key: "highRisk", name: "High Risk Attack Sequence", widget: "counter", target: 20 },
      { key: "conversion", name: "Sequence Alert to Incident", widget: "gauge", target: 65 },
    ],
  },
  {
    id: "event_rarity",
    category: "Event Rarity",
    statusColor: "yellow",
    kpis: [
      { key: "rate", name: "Rare Event Detection Rate", widget: "percentage", target: 3 },
      { key: "highRisk", name: "High Risk Rare Event", widget: "counter", target: 40 },
      { key: "conversion", name: "Validated Rare Event Rate", widget: "gauge", target: 72 },
    ],
  },
  {
    id: "algo_generated_domain",
    category: "DGA Detection",
    statusColor: "blue",
    kpis: [
      { key: "rate", name: "Suspected DGA Detection", widget: "percentage", target: 2 },
      { key: "highRisk", name: "High Risk DGA Domain", widget: "counter", target: 100 },
      { key: "conversion", name: "Validated Malicious DGA", widget: "gauge", target: 80 },
    ],
  },
];

const MODULE_BY_ID = Object.fromEntries(MODULES.map((m) => [m.id, m]));

function presetHours(range) {
  if (range === "30d") return 30 * 24;
  if (range === "7d") return 7 * 24;
  return 24;
}

function parseIso(value) {
  if (value == null || value === "") return null;
  const t = Date.parse(String(value));
  return Number.isFinite(t) ? new Date(t) : null;
}

function isTimeWindow(range) {
  return Boolean(range && typeof range === "object" && (range.gte || range.from));
}

function labelForSpan(spanMs) {
  if (spanMs > 20 * 24 * 3600000) return "30d";
  if (spanMs > 36 * 3600000) return "7d";
  return "24h";
}

/**
 * Exact dashboard window. Query shape: `timeRange` plus `date_from` / `date_to`
 * (ISO 8601). Preset `timeRange` is used only when `date_from` is omitted.
 */
function resolveTimeWindow(input = {}) {
  if (isTimeWindow(input) && input.from && input.to && input.gte && input.key) return input;
  const q = typeof input === "string" ? { timeRange: input } : input || {};
  const presetToken = q.timeRange || q.range;
  const preset = ["24h", "7d", "30d"].includes(presetToken) ? presetToken : null;
  const fromDate = parseIso(q.date_from || q.from);
  const toDate = parseIso(q.date_to || q.to);
  let from;
  let to;
  if (fromDate) {
    from = fromDate;
    to = toDate && toDate.getTime() >= from.getTime() ? toDate : new Date();
  } else {
    to = new Date();
    from = new Date(to.getTime() - presetHours(preset || "24h") * 3600000);
  }
  const spanMs = Math.max(0, to.getTime() - from.getTime());
  const range = preset || labelForSpan(spanMs);
  const interval = spanMs > 36 * 3600000 ? "1d" : "1h";
  const fromIso = from.toISOString();
  const toIso = to.toISOString();
  const window = {
    range,
    from: fromIso,
    to: toIso,
    gte: fromIso,
    lte: toIso,
    spanMs,
    interval,
    key: `${fromIso}|${toIso}`,
  };
  window.toString = () => window.key;
  return window;
}

function rangeToGte(range) {
  if (isTimeWindow(range)) return range.gte;
  if (parseIso(range)) return new Date(range).toISOString();
  if (typeof range === "string" && range.startsWith("now-")) return range;
  if (range === "7d") return "now-7d";
  if (range === "30d") return "now-30d";
  return "now-24h";
}

function rangeToLte(range) {
  if (isTimeWindow(range)) return range.lte;
  return "now";
}

function intervalForRange(range) {
  if (isTimeWindow(range) && range.interval) return range.interval;
  if (range === "7d" || range === "30d") return "1d";
  return "1h";
}

/** API payload fields: preset label plus the exact bounds that were queried. */
function rangeFields(range) {
  const w = isTimeWindow(range) ? range : resolveTimeWindow(range || "24h");
  return {
    timeRange: w.range,
    range: w.range,
    date_from: w.from,
    date_to: w.to,
    from: w.from,
    to: w.to,
  };
}

module.exports = {
  MODULES,
  MODULE_BY_ID,
  rangeToGte,
  rangeToLte,
  intervalForRange,
  resolveTimeWindow,
  rangeFields,
  isTimeWindow,
};
