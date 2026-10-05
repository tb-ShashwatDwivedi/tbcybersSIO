/** NG-SIEM v8 OpenSearch indices for ai-soc v2 (pre-provisioned on cluster). */

function envIndex(envKey, fallback) {
  const v = process.env[envKey];
  if (v != null && String(v).trim()) return String(v).trim();
  return fallback;
}

const INDICES = {
  detections: envIndex("NG_SIEM_DETECTIONS_INDEX", "tbsiem-detections-v8"),
  incidents: envIndex("NG_SIEM_INCIDENTS_INDEX", "tbsiem-incidents-v8"),
  correlations: envIndex("NG_SIEM_CORRELATIONS_INDEX", "tbsiem-correlations-v8"),
  risk: envIndex("NG_SIEM_RISK_INDEX", "tbsiem-risk-v8"),
  entityRisk: envIndex("NG_SIEM_ENTITY_RISK_INDEX", "tbsiem-entity-risk-v8"),
  baselines: envIndex("NG_SIEM_BASELINES_INDEX", "tbsiem-baselines-v8"),
  peerGroups: envIndex("NG_SIEM_PEER_GROUPS_INDEX", "tbsiem-peer-groups-v8"),
  features: envIndex("NG_SIEM_FEATURES_INDEX", "tbsiem-features-v8"),
  policies: envIndex("NG_SIEM_POLICIES_INDEX", "tbsiem-policies-v8"),
  tiFeeds: envIndex("NG_SIEM_TI_FEEDS_INDEX", "tbsiem-ti-feeds-v8"),
  adProviders: envIndex("NG_SIEM_AD_PROVIDERS_INDEX", "tbsiem-ad-providers-v8"),
  adUsers: envIndex("NG_SIEM_AD_USERS_INDEX", "tbsiem-ad-users-v8"),
  reviews: envIndex("NG_SIEM_REVIEWS_INDEX", "tbsiem-analyst-reviews-v8"),
  suppressions: envIndex("NG_SIEM_SUPPRESSIONS_INDEX", "tbsiem-suppressions-v8"),
  modelState: envIndex("NG_SIEM_MODEL_STATE_INDEX", "tbsiem-model-state-v8"),
};

module.exports = { INDICES };
