/** Resolved OpenSearch index names for ai-soc v2 (dashboard, alerts, KPIs). */

function pick(...candidates) {
  for (const c of candidates) {
    const s = c == null ? "" : String(c).trim();
    if (s) return s;
  }
  return "";
}

/**
 * Detections index drives alerts, hero metrics, and dashboard “incident” KPIs/drill-downs.
 * Legacy `*_INDEX_NAME` vars (lines 9–27 in .env) vs v2:
 * - Used by v2: ENTITY_RISK, RISK, FEATURES (+ ACTIVITY fallback)
 * - v2 baselines index: NG_SIEM_BASELINES_INDEX only (default tbsiem-baselines-v8) — not BASELINE_INDEX_NAME
 * - Legacy /ai-soc only: BASELINE_INDEX_NAME, ANOMALIES, RARITY, HOST/IP/PROCESS_BASELINE, …
 * `NG_SIEM_*` overrides legacy when set.
 */
const detections = pick(process.env.NG_SIEM_DETECTIONS_INDEX) || "tbsiem-detections-v8";

const INDICES = {
  detections,
  risk: pick(process.env.NG_SIEM_RISK_INDEX, process.env.RISK_INDEX_NAME) || "tbsiem-risk-v8",
  entityRisk:
    pick(process.env.NG_SIEM_ENTITY_RISK_INDEX, process.env.ENTITY_RISK_INDEX_NAME) ||
    "tbsiem-entity-risk-v8",
  baselines: pick(process.env.NG_SIEM_BASELINES_INDEX) || "tbsiem-baselines-v8",
  peerGroups: pick(process.env.NG_SIEM_PEER_GROUPS_INDEX) || "tbsiem-peer-groups-v8",
  features:
    pick(
      process.env.NG_SIEM_FEATURES_INDEX,
      process.env.FEATURES_INDEX_NAME,
      process.env.ACTIVITY_INDEX_NAME
    ) || "tbsiem-features-v8",
  policies: pick(process.env.NG_SIEM_POLICIES_INDEX) || "tbsiem-policies-v8",
  tiFeeds: pick(process.env.NG_SIEM_TI_FEEDS_INDEX) || "tbsiem-ti-feeds-v8",
  adProviders: pick(process.env.NG_SIEM_AD_PROVIDERS_INDEX) || "tbsiem-ad-providers-v8",
  adUsers: pick(process.env.NG_SIEM_AD_USERS_INDEX) || "tbsiem-ad-users-v8",
  reviews: pick(process.env.NG_SIEM_REVIEWS_INDEX) || "tbsiem-analyst-reviews-v8",
  suppressions: pick(process.env.NG_SIEM_SUPPRESSIONS_INDEX) || "tbsiem-suppressions-v8",
  modelState: pick(process.env.NG_SIEM_MODEL_STATE_INDEX) || "tbsiem-model-state-v8",
};

module.exports = { INDICES, pick };
