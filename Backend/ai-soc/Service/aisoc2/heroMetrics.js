const os = require("./os");
const { rangeToGte, rangeToLte, intervalForRange, rangeFields } = require("./modules");
const { countReviewableDetectionDocs } = require("./alertCounts");
const {
  reviewableDetectionMustNot,
  detectionWindowRange,
  highOnlyDetectionFilter,
} = require("./alertFilters");

function bucketCount(b) {
  return Number(b?.doc_count) || 0;
}

function sparkFromHistogram(hist) {
  return (hist?.buckets || []).map((b) => bucketCount(b));
}

function changePercent(trend) {
  if (!trend || trend.length < 2) return 0;
  let start = 0;
  while (start < trend.length - 1 && trend[start] === 0) start++;
  const sliced = trend.slice(start);
  if (sliced.length < 2) return 0;
  const mid = Math.floor(sliced.length / 2);
  if (mid < 1) return 0;
  const prev = sliced.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
  const next = sliced.slice(mid).reduce((a, b) => a + b, 0) / (sliced.length - mid);
  if (prev === 0 || next === 0) return 0;
  return Math.round(((next - prev) / prev) * 1000) / 10;
}

function clampChange(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.round(Math.max(-100, Math.min(100, v)) * 10) / 10;
}

function dateHist(interval, gte, lte = "now") {
  return {
    date_histogram: {
      field: "@timestamp",
      fixed_interval: interval,
      min_doc_count: 0,
      extended_bounds: { min: gte, max: lte },
    },
  };
}

/** Hero high-severity card (`/api/dashboard/hero/critical-alerts`). */
async function getHighAlertsHero(range = "24h") {
  const gte = rangeToGte(range);
  const lte = rangeToLte(range);
  const interval = intervalForRange(range);
  const timeQuery = detectionWindowRange(gte, lte);

  const resp = await os.search(os.INDICES.detections, {
    size: 0,
    query: {
      bool: {
        must: [timeQuery, highOnlyDetectionFilter()],
        must_not: reviewableDetectionMustNot(),
      },
    },
    aggs: {
      timeline: dateHist(interval, gte, lte),
    },
  });

  const highAlerts = await countReviewableDetectionDocs([timeQuery, highOnlyDetectionFilter()]);
  const highAlertsTrendPercent = clampChange(
    changePercent(sparkFromHistogram(resp.aggregations?.timeline))
  );

  return {
    ...rangeFields(range),
    generatedAt: new Date().toISOString(),
    highAlerts,
    highAlertsTrendPercent,
    subtitle: "High severity only",
    drillDown: {
      type: "alerts",
      title: "High Alerts",
      subtitle: "High severity only",
      filter: { severity: "high" },
    },
  };
}

module.exports = { getHighAlertsHero };
