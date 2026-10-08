/** NG-SIEM v8 OpenSearch indices for ai-soc v2 only. Legacy *_INDEX_NAME vars are v1 (/ai-soc) — not read here. */

const { NG_SIEM_INDEX_ENV_KEYS, LEGACY_V1_INDEX_ENV_KEYS } = require("./indexEnvKeys");

function requireNgSiemIndex(envKey) {
  const v = process.env[envKey];
  if (v == null || !String(v).trim()) {
    throw new Error(
      `FATAL: ${envKey} is required for ai-soc v2. Set NG_SIEM_* in .env; legacy v1 *_INDEX_NAME vars are not used by v2.`
    );
  }
  return String(v).trim();
}

const INDICES = {
  detections: requireNgSiemIndex("NG_SIEM_DETECTIONS_INDEX"),
  incidents: requireNgSiemIndex("NG_SIEM_INCIDENTS_INDEX"),
  correlations: requireNgSiemIndex("NG_SIEM_CORRELATIONS_INDEX"),
  risk: requireNgSiemIndex("NG_SIEM_RISK_INDEX"),
  entityRisk: requireNgSiemIndex("NG_SIEM_ENTITY_RISK_INDEX"),
  baselines: requireNgSiemIndex("NG_SIEM_BASELINES_INDEX"),
  peerGroups: requireNgSiemIndex("NG_SIEM_PEER_GROUPS_INDEX"),
  features: requireNgSiemIndex("NG_SIEM_FEATURES_INDEX"),
  policies: requireNgSiemIndex("NG_SIEM_POLICIES_INDEX"),
  tiFeeds: requireNgSiemIndex("NG_SIEM_TI_FEEDS_INDEX"),
  adProviders: requireNgSiemIndex("NG_SIEM_AD_PROVIDERS_INDEX"),
  adUsers: requireNgSiemIndex("NG_SIEM_AD_USERS_INDEX"),
  reviews: requireNgSiemIndex("NG_SIEM_REVIEWS_INDEX"),
  suppressions: requireNgSiemIndex("NG_SIEM_SUPPRESSIONS_INDEX"),
  modelState: requireNgSiemIndex("NG_SIEM_MODEL_STATE_INDEX"),
};

module.exports = { INDICES, NG_SIEM_INDEX_ENV_KEYS, LEGACY_V1_INDEX_ENV_KEYS };
