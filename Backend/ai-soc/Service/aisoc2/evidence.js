/** Evidence helpers aligned with ngsiem_common.sanitize_evidence() / tbsiem-detections-v8. */

/** Fields stored as comma-separated text after engine sanitization. */
const TEXT_LIST_KEYS = new Set([
  "pattern",
  "sequence_preview",
  "window",
  "indicators",
  "matched_signatures",
  "behavior_signatures",
  "corroborating_detectors",
  "corroborating_categories",
  "investigation_steps",
  "countries",
]);

const CHIP_SKIP = new Set([
  "distribution",
  "vector",
  "z_vector",
  "deviations",
  "context",
  "explanation",
  "description",
]);

const CHIP_FIRST = [
  ["mitre_technique", (v) => `MITRE ${v}`],
  ["mitre_tactic", (v) => String(v)],
  ["peer_group_id", (v, ev) => `peer ${ev.group_label || v}`],
  ["group_label", (v) => `peer ${v}`],
  ["z_score", (v) => `z=${fmtNum(v, 2)}`],
  ["centroid_distance", (v) => `centroid=${fmtNum(v, 2)}`],
  ["count", (v) => `count=${v}`],
  ["host", (v) => `host ${v}`],
  ["host_name", (v) => `host ${v}`],
  ["user", (v) => `user ${v}`],
  ["user_name", (v) => `user ${v}`],
  ["corroborated", (v) => (v === true || v === "true" ? "corroborated" : null)],
  ["ti_match", (v) => (v === true || v === "true" ? "TI match" : v === false || v === "false" ? "no TI match" : null)],
  ["volume_only_stack", (v) => (v === true || v === "true" ? "volume-only" : null)],
];

function fmtNum(v, digits = 2) {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(digits) : String(v);
}

function labelKey(key) {
  return String(key || "").replace(/_/g, " ");
}

function asStringList(value) {
  if (value == null) return [];
  if (Array.isArray(value)) return value.map((x) => String(x).trim()).filter(Boolean);
  if (typeof value === "number" && Number.isFinite(value)) return [String(value)];
  const s = String(value).trim();
  if (!s) return [];
  if (s.startsWith("[") || s.startsWith("{")) {
    try {
      const parsed = JSON.parse(s);
      if (Array.isArray(parsed)) return parsed.map((x) => String(x).trim()).filter(Boolean);
    } catch {
      /* ponytail: malformed JSON stays as one string */
    }
  }
  return s.split(/,\s*/).map((x) => x.trim()).filter(Boolean);
}

function formatEvidenceChip(key, value) {
  if (value == null || value === "") return null;
  if (CHIP_SKIP.has(key)) return null;
  if (typeof value === "boolean") return `${labelKey(key)}=${value ? "yes" : "no"}`;
  if (typeof value === "number" && Number.isFinite(value)) {
    if (key === "z_score" || key === "centroid_distance") return `${labelKey(key)}=${fmtNum(value, 2)}`;
    return `${labelKey(key)}=${value}`;
  }
  if (typeof value === "object") {
    if (key === "distribution" && value.p95 != null) {
      return `P95=${Math.round(Number(value.p95))}`;
    }
    return null;
  }
  const s = String(value).trim();
  if (!s) return null;
  if (TEXT_LIST_KEYS.has(key)) {
    const items = asStringList(s);
    if (!items.length) return null;
    if (items.length <= 3) return `${labelKey(key)}=${items.join(", ")}`;
    return `${labelKey(key)}=${items.slice(0, 2).join(", ")}+${items.length - 2}`;
  }
  if (s.length > 64) return null;
  return `${labelKey(key)}=${s}`;
}

function buildEvidenceChips(evidence, max = 8) {
  const ev = evidence && typeof evidence === "object" ? evidence : {};
  const chips = [];
  const seen = new Set();
  const add = (chip) => {
    if (!chip || chips.length >= max) return;
    const k = chip.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    chips.push(chip);
  };

  for (const [key, fmt] of CHIP_FIRST) {
    if (ev[key] == null || ev[key] === "") continue;
    if (key === "group_label" && ev.peer_group_id) continue;
    add(fmt(ev[key], ev));
  }

  for (const [k, v] of Object.entries(ev)) {
    if (chips.length >= max) break;
    if (CHIP_FIRST.some(([pk]) => pk === k)) continue;
    add(formatEvidenceChip(k, v));
  }
  return chips;
}

function appendEvidenceDetailLines(ev, lines) {
  if (!ev || typeof ev !== "object") return;
  if (ev.template) lines.push(`Playbook: ${ev.template}`);

  const pattern = asStringList(ev.pattern);
  if (pattern.length) lines.push(`What matched: ${pattern.join(" → ")}`);

  if (ev.kill_chain_phase) lines.push(`Attack stage: ${ev.kill_chain_phase}`);

  if (ev.matched_tokens != null && !TEXT_LIST_KEYS.has("matched_tokens")) {
    lines.push(`Pieces that matched: ${ev.matched_tokens}`);
  }

  const seq = asStringList(ev.sequence_preview);
  if (seq.length) lines.push(`Events in order: ${seq.slice(0, 20).join(" → ")}`);

  const corroborators = asStringList(ev.corroborating_detectors);
  if (corroborators.length) lines.push(`Corroborated by: ${corroborators.join(", ")}.`);

  const indicators = asStringList(ev.indicators);
  if (indicators.length) lines.push(`Indicators: ${indicators.join(", ")}.`);

  if (ev.corroborated === true || ev.corroborated === "true") {
    if (!corroborators.length) lines.push("Multiple independent checks agreed on this detection.");
  }

  if (ev.volume_only_stack === true || ev.volume_only_stack === "true") {
    lines.push("Only volume-based checks contributed — weaker evidence until corroborated.");
  }

  const dist = Number(ev.centroid_distance);
  if (Number.isFinite(dist) && dist > 0 && !lines.some((l) => /centroid/i.test(l))) {
    lines.push(`Peer centroid distance: ${dist.toFixed(2)}.`);
  }
}

module.exports = {
  TEXT_LIST_KEYS,
  asStringList,
  buildEvidenceChips,
  appendEvidenceDetailLines,
  formatEvidenceChip,
};
