const os = require("./os");
const { rangeToGte, rangeToLte } = require("./modules");
const {
  isReviewableAlertEntity,
  reviewableDetectionMustNot,
  detectionWindowRange,
} = require("./alertFilters");
const { loadActiveEntitySets, hasFeatureActivity } = require("./activeEntities");

const DET_ALERT_SORT = [
  { event_time: { order: "desc", missing: "_last", unmapped_type: "date" } },
  { "@timestamp": "desc" },
  { _id: "desc" },
];

async function filterAlertsByFeatureActivity(alerts, rangeOrGte, activeCached) {
  const active = activeCached ?? (await loadActiveEntitySets(rangeOrGte || "24h"));
  return (alerts || []).filter((a) => {
    const t = String(a.entity_type || "").toLowerCase();
    const mod = String(a.module || "").toLowerCase();
    if (
      mod === "algo_generated_domain" ||
      t === "domain" ||
      t === "url" ||
      t === "hash" ||
      t === "file_hash" ||
      t.includes("domain")
    ) {
      return true;
    }
    return hasFeatureActivity(a.entity_value, a.entity_type || "user", active);
  });
}

function listableDetectionQuery(must) {
  return { bool: { must, must_not: reviewableDetectionMustNot() } };
}

/** Exact OS doc count for the alerts list query (not capped at 10k search hits.total). */
async function countReviewableDetectionDocs(must) {
  const resp = await os.count(os.INDICES.detections, { query: listableDetectionQuery(must) });
  return Number(resp?.count) || 0;
}

/** Unique alerts list API would return (entity + activity gates), not raw OS hits. */
async function countListableDetections({
  must,
  range,
  skipActivityFilter = false,
  maxOsRows = 0,
} = {}) {
  const query = listableDetectionQuery(must);
  const osDocTotal = await countReviewableDetectionDocs(must);
  if (!osDocTotal) return 0;

  // ponytail: full scan of reviewable OS rows; optional ALERT_LISTABLE_MAX_SCAN ceiling for huge windows
  const envCap = Number(process.env.ALERT_LISTABLE_MAX_SCAN);
  const scanCap =
    Number.isFinite(envCap) && envCap > 0
      ? envCap
      : maxOsRows > 0
        ? maxOsRows
        : osDocTotal;

  const seenIds = new Set();
  let osFrom = 0;
  let osScanned = 0;
  const batchSize = 500;
  const activeCached = skipActivityFilter ? null : await loadActiveEntitySets(range || "24h");

  while (osFrom < osDocTotal && osScanned < scanCap) {
    const size = Math.min(batchSize, scanCap - osScanned, osDocTotal - osFrom);
    if (size <= 0) break;

    const resp = await os.search(os.INDICES.detections, {
      from: osFrom,
      size,
      track_total_hits: false,
      query,
      sort: DET_ALERT_SORT,
      _source: ["entity_type", "entity_value", "module"],
    });
    const hits = os.sourceHits(resp).filter(isReviewableAlertEntity);
    const rows = hits.map((h) => ({
      id: h.id,
      entity_value: h.entity_value,
      entity_type: h.entity_type,
      module: h.module,
    }));
    const activity = skipActivityFilter
      ? rows
      : await filterAlertsByFeatureActivity(rows, range, activeCached);
    for (const row of activity) {
      if (row?.id) seenIds.add(row.id);
    }
    osFrom += size;
    osScanned += size;
    if (!hits.length && osFrom >= osDocTotal) break;
  }
  return seenIds.size;
}

/** All reviewable detections in window — same base query as dashboard KPI aggs (no activity gate). */
async function countDetectionsInWindow(range = "24h") {
  const gte = rangeToGte(range);
  const lte = rangeToLte(range);
  return countReviewableDetectionDocs([detectionWindowRange(gte, lte)]);
}

/** Alerts list total when activity + entity gates apply (list API only). */
async function countModelAlertsInWindow(range = "24h") {
  const gte = rangeToGte(range);
  const lte = rangeToLte(range);
  const must = [detectionWindowRange(gte, lte)];
  return countListableDetections({ must, range, skipActivityFilter: false });
}

module.exports = {
  countListableDetections,
  countDetectionsInWindow,
  countModelAlertsInWindow,
  countReviewableDetectionDocs,
};
