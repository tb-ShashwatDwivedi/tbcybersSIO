const os = require("./os");
const { rangeToGte } = require("./modules");
const { isReviewableAlertEntity, reviewableDetectionMustNot } = require("./alertFilters");
const { loadActiveEntitySets, hasFeatureActivity } = require("./activeEntities");

const DET_ALERT_SORT = [
  { event_time: { order: "desc", missing: "_last", unmapped_type: "date" } },
  { "@timestamp": "desc" },
  { _id: "desc" },
];

async function filterAlertsByFeatureActivity(alerts, rangeOrGte) {
  const active = await loadActiveEntitySets(rangeOrGte || "24h");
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

/** Unique alerts list API would return (entity + activity gates), not raw OS hits. */
async function countListableDetections({
  must,
  range,
  skipActivityFilter = false,
  maxOsRows = 5000,
} = {}) {
  const seenIds = new Set();
  let osFrom = 0;
  let osTotal = 0;
  let osScanned = 0;
  const batchSize = 200;

  while (osScanned < maxOsRows) {
    const resp = await os.search(os.INDICES.detections, {
      from: osFrom,
      size: batchSize,
      track_total_hits: true,
      query: { bool: { must, must_not: reviewableDetectionMustNot() } },
      sort: DET_ALERT_SORT,
      _source: ["entity_type", "entity_value", "module"],
    });
    osTotal = os.hitsTotal(resp) || osTotal;
    const hits = os.sourceHits(resp).filter(isReviewableAlertEntity);
    if (!hits.length && osFrom + batchSize >= osTotal) break;
    const rows = hits.map((h) => ({
      id: h.id,
      entity_value: h.entity_value,
      entity_type: h.entity_type,
      module: h.module,
    }));
    const activity = skipActivityFilter
      ? rows
      : await filterAlertsByFeatureActivity(rows, range);
    for (const row of activity) {
      if (row?.id) seenIds.add(row.id);
    }
    osFrom += batchSize;
    osScanned += batchSize;
    if (osFrom >= osTotal) break;
  }
  return seenIds.size;
}

/** Hero card + GET /api/alerts (no extra filters). */
async function countModelAlertsInWindow(range = "24h") {
  const gte = rangeToGte(range);
  const must = [{ range: { "@timestamp": { gte, lte: "now" } } }];
  return countListableDetections({ must, range, skipActivityFilter: false });
}

module.exports = {
  countListableDetections,
  countModelAlertsInWindow,
};
