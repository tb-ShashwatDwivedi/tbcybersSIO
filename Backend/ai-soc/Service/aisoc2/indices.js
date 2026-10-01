/** Resolved OpenSearch index names for ai-soc v2 (dashboard, alerts, KPIs). */

function pick(...candidates) {
  for (const c of candidates) {
    const s = c == null ? "" : String(c).trim();
    if (s) return s;
  }
  return "";
}

/**
 * NG-SIEM v8 index map (see OpenSearch schema §6).
 * Detections = alerts/signals; incidents = correlated board; features = raw log drill-down.
 * Legacy `*_INDEX_NAME` vars: only RISK, ENTITY_RISK, FEATURES shared with v2.
 */
const detections =
  pick(process.env.NG_SIEM_DETECTIONS_INDEX, process.env.DETECTIONS_INDEX) ||
  "tbsiem-detections-v8";

const INDICES = {
  detections,
  incidents:
    pick(process.env.NG_SIEM_INCIDENTS_INDEX, process.env.INCIDENTS_INDEX) ||
    "tbsiem-incidents-v8",
  correlations:
    pick(process.env.NG_SIEM_CORRELATIONS_INDEX, process.env.CORRELATIONS_INDEX) ||
    "tbsiem-correlations-v8",
  risk:
    pick(process.env.NG_SIEM_RISK_INDEX, process.env.RISK_INDEX_NAME, process.env.RISK_INDEX) ||
    "tbsiem-risk-v8",
  entityRisk:
    pick(
      process.env.NG_SIEM_ENTITY_RISK_INDEX,
      process.env.ENTITY_RISK_INDEX_NAME,
      process.env.ENTITY_RISK_INDEX
    ) || "tbsiem-entity-risk-v8",
  baselines:
    pick(process.env.NG_SIEM_BASELINES_INDEX, process.env.BASELINES_INDEX) ||
    "tbsiem-baselines-v8",
  peerGroups:
    pick(process.env.NG_SIEM_PEER_GROUPS_INDEX, process.env.PEER_GROUPS_INDEX) ||
    "tbsiem-peer-groups-v8",
  features:
    pick(
      process.env.NG_SIEM_FEATURES_INDEX,
      process.env.FEATURES_INDEX_NAME,
      process.env.FEATURES_INDEX,
      process.env.ACTIVITY_INDEX_NAME
    ) || "tbsiem-features-v8",
  policies:
    pick(process.env.NG_SIEM_POLICIES_INDEX, process.env.POLICIES_INDEX) ||
    "tbsiem-policies-v8",
  tiFeeds:
    pick(process.env.NG_SIEM_TI_FEEDS_INDEX, process.env.TI_FEEDS_INDEX) ||
    "tbsiem-ti-feeds-v8",
  adProviders:
    pick(process.env.NG_SIEM_AD_PROVIDERS_INDEX, process.env.AD_PROVIDERS_INDEX) ||
    "tbsiem-ad-providers-v8",
  adUsers:
    pick(process.env.NG_SIEM_AD_USERS_INDEX, process.env.AD_USERS_INDEX) ||
    "tbsiem-ad-users-v8",
  reviews:
    pick(process.env.NG_SIEM_REVIEWS_INDEX, process.env.REVIEWS_INDEX) ||
    "tbsiem-analyst-reviews-v8",
  suppressions:
    pick(process.env.NG_SIEM_SUPPRESSIONS_INDEX, process.env.SUPPRESSIONS_INDEX) ||
    "tbsiem-suppressions-v8",
  modelState:
    pick(process.env.NG_SIEM_MODEL_STATE_INDEX, process.env.MODEL_STATE_INDEX) ||
    "tbsiem-model-state-v8",
};

module.exports = { INDICES, pick };
