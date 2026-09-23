const { isJunkEntity } = require("./summary");
const { det: df } = require("./fields");

function isDimensionStub(d) {
  const et = String(d.entity_type || "").toLowerCase();
  const ev = String(d.entity_value || "").toLowerCase();
  const mod = String(d.module || "");
  if (mod === "peer_group_analysis") return false;
  if (ev.startsWith("catalogqa_")) return false;
  if (et === "distribution") return true;
  return ["process", "user", "host", "source_ip", "destination_ip"].includes(ev);
}

function isReviewableAlertEntity(d) {
  return !isJunkEntity(d.entity_value) && !isDimensionStub(d);
}

/** ES filter aligned with isReviewableAlertEntity for heatmap / window drill-down parity. */
function reviewableDetectionMustNot() {
  return [
    { terms: { [df("entity_value")]: ["0.0.0.0", "127.0.0.1", "::1", "255.255.255.255", "unknown", "-"] } },
    { term: { [df("entity_type")]: "distribution" } },
    { terms: { [df("entity_value")]: ["process", "user", "host", "source_ip", "destination_ip"] } },
  ];
}

module.exports = { isDimensionStub, isReviewableAlertEntity, reviewableDetectionMustNot };
