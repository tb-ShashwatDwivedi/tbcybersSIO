/**
 * OpenSearch multi-field helpers.
 * Some indices store analyzed `text` with a `.keyword` subfield; terms/aggs must use that.
 * Pure `keyword` fields must NOT use `.keyword` (no such subfield).
 */

/** tbsiem-detections-v8: filter fields are plain `keyword`; only `risk_level` is text+.keyword */
const DET_TEXT = new Set(["risk_level"]);
/** tbsiem-entity-risk-v8: aggs/filters use plain keyword field names */
const ER_TEXT = new Set([]);
const INC_TEXT = new Set([]);
const BASE_TEXT = new Set([]);
const POL_TEXT = new Set(["entity_value", "entity_type", "detector_name"]);

function kw(set, field) {
  return set.has(field) ? `${field}.keyword` : field;
}

function det(f) {
  return kw(DET_TEXT, f);
}
function er(f) {
  return kw(ER_TEXT, f);
}
function inc(f) {
  return kw(INC_TEXT, f);
}
function base(f) {
  return kw(BASE_TEXT, f);
}
function pol(f) {
  return kw(POL_TEXT, f);
}

function term(map, field, value) {
  return { term: { [map(field)]: value } };
}
function terms(map, field, values) {
  return { terms: { [map(field)]: values } };
}

module.exports = { det, er, inc, base, pol, term, terms };
