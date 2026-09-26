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

function rangeToGte(range) {
  if (range === "7d") return "now-7d";
  if (range === "30d") return "now-30d";
  return "now-24h";
}

function intervalForRange(range) {
  // Chart + KPI sparklines: hourly in 24h, daily in multi-day windows.
  if (range === "7d" || range === "30d") return "1d";
  return "1h";
}

module.exports = { MODULES, MODULE_BY_ID, rangeToGte, intervalForRange };
