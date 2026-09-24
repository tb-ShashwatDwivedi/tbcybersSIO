const crypto = require("crypto");
const os = require("./os");
const { buildSummary, alertTitle, explainHowFired } = require("./summary");
const { buildEvidenceChips } = require("./evidence");

const MODULE = "string_comparators";
const POLICIES_INDEX = os.INDICES.policies;

const BUILTIN_POLICY_IDS = new Set([
  "ioc_exact_mimikatz",
  "ioc_partial_powershell_enc",
  "ioc_regex_base64_blob",
  "ioc_domain_typo_microsoft",
  "ioc_domain_typo_google",
  "ioc_exact_malware_c2_top",
  "ioc_partial_malware_c2",
  "ioc_exact_badsite_dga",
  "ioc_exact_cryptolocker_pay",
  "ioc_field_threat_ioc",
  "ioc_url_pastebin",
  "ioc_url_pattern_pastebin_raw",
  "ioc_url_pattern_discord_cdn",
  "ioc_path_temp_exe",
  "ioc_path_temp_mimikatz",
  "ioc_path_public_payload",
  "ioc_wildcard_cmd_download",
  "ioc_keyword_lsass",
]);

const MATCH_TYPES = [
  "exact",
  "partial",
  "regex",
  "wildcard",
  "fuzzy",
  "levenshtein",
  "fuzzy_domain",
  "token",
  "keyword",
  "url",
  "url_pattern",
  "path",
  "file_path",
];

const SCAN_FIELDS = [
  "process.command_line",
  "process.path",
  "process.name",
  "file.path",
  "dns.domain",
  "http.url",
  "threat.ioc_match",
];

const SEVERITIES = ["critical", "high", "medium", "low", "informational"];

const MANAGED_POLICY_TYPES = ["string_comparator", "analyst_feedback", "threat_intel"];

const POLICY_TYPE_LABELS = {
  string_comparator: "String comparator",
  analyst_feedback: "Analyst feedback",
  threat_intel: "MISP / TI",
};

const MATCH_TYPE_HELP = {
  exact: "Case-insensitive equality on the field value.",
  partial: "Substring match — pattern appears anywhere in the field.",
  regex: "Python-style regular expression against the field.",
  wildcard: "Glob pattern using * and ? wildcards.",
  fuzzy: "Fuzzy string match (rapidfuzz ratio ≥ 85 by default).",
  levenshtein: "Same as fuzzy — edit-distance based similarity.",
  fuzzy_domain: "Typo-squat / lookalike domain detection (80–99% similarity).",
  token: "Multi-keyword token hits — any keyword in the pattern list.",
  keyword: "Partial ratio fuzzy keyword match.",
  url: "URL structural similarity (host, path, query).",
  url_pattern: "URL host/path/query pattern match.",
  path: "Normalized file path similarity.",
  file_path: "Cross-platform path similarity with drive-letter normalization.",
  ua_substr: "User-agent substring match.",
  ua_regex: "User-agent regex match.",
};

function policyDocId(policyType, policyId) {
  return crypto.createHash("md5").update(`${policyType}|${policyId}`).digest("hex");
}

function stringComparatorDocId(policyId) {
  return policyDocId("string_comparator", policyId);
}

function describePolicy(src) {
  const type = String(src.policy_type || "unknown");
  const name = src.name || src.policy_id || "Policy";
  const lines = [];

  if (type === "string_comparator") {
    lines.push(
      `"${name}" scans ${src.field || "configured fields"} for ${src.match_type || "pattern"} matches against "${src.pattern || "—"}".`
    );
    if (MATCH_TYPE_HELP[src.match_type]) lines.push(MATCH_TYPE_HELP[src.match_type]);
    lines.push(`Severity when matched: ${src.severity || "medium"}.`);
    lines.push("Used by the string_comparator_engine on each feature scan cycle (~5 min).");
    if (Array.isArray(src.tags) && src.tags.includes("ti")) {
      lines.push("Tagged as threat intel — detections may be categorized as threat_intel.");
    }
  } else if (type === "threshold") {
    lines.push(
      `"${name}" sets minimum threshold ${src.threshold ?? "—"} for module ${src.module || "unknown"}.`
    );
    lines.push("Controls when that analytics module emits a detection vs drops it.");
  } else if (type === "dga_ti") {
    lines.push(`Threat intel domain indicator: ${src.pattern || src.domain || "—"}.`);
    lines.push("Promoted at runtime to an exact dns.domain string comparator match.");
  } else if (type === "tld_reputation") {
    lines.push(`TLD reputation entry for ${src.tld || src.pattern || "—"} — score ${src.reputation_score ?? "—"}.`);
    lines.push("Used by algo_generated_domain module for suspicious TLD scoring.");
  } else if (type === "bot_signature") {
    lines.push(`Bot user-agent signature (${src.match_type || "match"}): ${src.pattern || "—"}.`);
    lines.push("Used by robotic_behavior module to flag automated clients.");
  } else if (type === "analyst_feedback") {
    const who = [src.entity_type, src.entity_value].filter(Boolean).join(":");
    const verdict = String(src.verdict || src.analyst_verdict || "feedback").toLowerCase();
    lines.push(`Analyst marked ${who || "entity"} as ${verdict}.`);
    if (src.detector_name) lines.push(`Tied to detector ${src.detector_name}.`);
    if (src.suppress_entity) lines.push("Dampens / suppresses matching risk on the next cycle.");
  } else if (type === "threat_intel") {
    const feed = String(src.source || "TI feed");
    const kind = src.kind || src.misp_type || "IOC";
    lines.push(`${feed.toUpperCase()} ${kind} indicator: "${src.pattern || "—"}".`);
    lines.push(`Matches ${src.field || "configured field"} (${src.match_type || "exact"}).`);
    if (src.expires_at) lines.push(`Expires ${src.expires_at}.`);
    lines.push("Synced by ti_feed_sync.py; used by ti_cache and string_comparator_engine.");
  } else {
    lines.push(src.description || `Policy type ${type}.`);
  }

  if (type !== "analyst_feedback" && src.description && !lines.includes(src.description)) {
    lines.unshift(src.description);
  }

  return lines;
}

function policyListSource(src, ptype, isBuiltin) {
  if (isBuiltin) return "builtin_index";
  if (ptype === "string_comparator") return "custom";
  if (ptype === "threat_intel") return String(src.source || "ti").toLowerCase();
  if (ptype === "analyst_feedback" && String(src.source || "").includes("ng_exec")) return "ui_review";
  if (ptype === "analyst_feedback" && src.review_id) return "ui_review";
  return "seeded";
}

function reviewToPolicySource(src) {
  const rid = String(src.review_id || "").trim();
  const verdict = String(src.verdict || "feedback").toLowerCase();
  const who = [src.entity_type, src.entity_value].filter(Boolean).join(":") || "entity";
  const policyId = rid ? `ui_review_${rid}` : `ui_review_${crypto.createHash("sha256").update(JSON.stringify(src)).digest("hex").slice(0, 24)}`;
  return {
    "@timestamp": src["@timestamp"] || src.reviewed_at || new Date().toISOString(),
    policy_type: "analyst_feedback",
    policy_id: policyId,
    name: `${verdict.toUpperCase()} · ${who}`,
    enabled: true,
    module: src.module || "ngsiem_quality",
    entity_type: src.entity_type || "",
    entity_value: src.entity_value || "",
    usage_process_key: src.usage_process_key || "",
    process_basename: src.process_basename || "",
    user: src.user || "",
    detector_name: src.detector_name || "",
    verdict,
    analyst_verdict: verdict,
    suppress_entity: Boolean(src.suppress_entity),
    review_id: rid,
    detection_id: src.detection_id || "",
    reviewer: src.reviewer || "",
    source: src.source || "ng_exec_dashboard",
    tags: [],
    // Only the analyst's note — never the auto alert summary (that duplicated under "benign").
    description: cleanAnalystNote(src.note),
    severity: src.severity || "",
    score: src.score ?? null,
    confidence_score: src.confidence_score ?? null,
  };
}

function cleanAnalystNote(n) {
  const s = String(n || "").trim();
  if (!s || s === "false" || s === "true") return "";
  // Old rows stored buildSummary text as description — not a real analyst note.
  if (/This is a (informational|low|medium|high|critical) alert \(score/i.test(s)) return "";
  return s.slice(0, 2000);
}

async function loadUiReviewPolicies({ q, limit = 200 } = {}) {
  const size = Math.min(Number(limit) || 200, 500);
  const must = [];
  const term = String(q || "").trim();
  if (term) {
    const escaped = term.replace(/[?*\\]/g, "");
    must.push({
      bool: {
        should: [
          { wildcard: { entity_value: `*${escaped}*` } },
          { wildcard: { detector_name: `*${escaped}*` } },
          { wildcard: { module: `*${escaped}*` } },
          { wildcard: { verdict: `*${escaped}*` } },
          { wildcard: { note: `*${escaped}*` } },
          { wildcard: { reviewer: `*${escaped}*` } },
        ],
        minimum_should_match: 1,
      },
    });
  }
  try {
    const resp = await os.search(os.INDICES.reviews, {
      size,
      query: must.length ? { bool: { must } } : { match_all: {} },
      sort: [{ "@timestamp": "desc" }],
    });
    return (resp?.hits?.hits || []).map((h) => {
      const src = reviewToPolicySource({ review_id: h._id, ...(h._source || {}) });
      // Use policy_id (ui_review_<id>) so PolicyDrawer / getPolicy can resolve it.
      return normalizePolicy(src, {
        id: src.policy_id,
        source: "ui_review",
        indexed: true,
      });
    });
  } catch (err) {
    console.warn("loadUiReviewPolicies", err.message || err);
    return [];
  }
}

/** Persist UI review into policies index so Analyst feedback chip + risk dampening stay aligned. */
async function upsertAnalystFeedbackFromReview(reviewDoc) {
  const src = reviewToPolicySource(reviewDoc || {});
  const id = policyDocId("analyst_feedback", src.policy_id);
  await os.indexDoc(POLICIES_INDEX, id, src);
  return { id, policy_id: src.policy_id, ...src };
}

function normalizePolicy(src, { id, source, indexed = true }) {
  const policyId = String(src.policy_id || "").trim();
  const policyType = String(src.policy_type || "unknown");
  // Analyst feedback: no UI tags (feedback / ui_review / expected clutter the drawer).
  const tags = policyType === "analyst_feedback" ? [] : Array.isArray(src.tags) ? src.tags : [];
  const isBuiltinSc = policyType === "string_comparator" && BUILTIN_POLICY_IDS.has(policyId);
  const listSource = source || policyListSource(src, policyType, isBuiltinSc);
  return {
    id: id || policyDocId(policyType, policyId),
    policy_id: policyId,
    policy_type: policyType,
    policy_type_label: POLICY_TYPE_LABELS[policyType] || policyType.replace(/_/g, " "),
    name: src.name || policyId,
    enabled: src.enabled !== false,
    module: src.module || "",
    match_type: src.match_type || "",
    field: src.field || "",
    pattern: src.pattern || src.domain || src.tld || "",
    patterns: Array.isArray(src.patterns) ? src.patterns : undefined,
    severity: src.severity || "",
    threshold: src.threshold != null ? Number(src.threshold) : null,
    reputation_score: src.reputation_score != null ? Number(src.reputation_score) : null,
    entity_type: src.entity_type || "",
    entity_value: src.entity_value || "",
    detector_name: src.detector_name || "",
    verdict: src.verdict || src.analyst_verdict || "",
    reviewer: src.reviewer || "",
    review_id: src.review_id || "",
    suppress_entity: Boolean(src.suppress_entity),
    kind: src.kind || "",
    misp_type: src.misp_type || "",
    expires_at: src.expires_at || null,
    source_ref: src.source_ref || "",
    tags,
    description: policyType === "analyst_feedback"
      ? cleanAnalystNote(src.description || src.note)
      : src.description || src.name || "",
    source: listSource,
    builtin: isBuiltinSc,
    deletable: policyType === "string_comparator" && listSource === "custom" && !isBuiltinSc,
    editable: policyType === "string_comparator",
    indexed,
    updated_at: src["@timestamp"] || null,
    summary: describePolicy(src)[0] || "",
  };
}

function formatReference() {
  return {
    index: POLICIES_INDEX,
    policy_types: MANAGED_POLICY_TYPES.map((type) => ({
      type,
      label: POLICY_TYPE_LABELS[type] || type,
    })),
    policy_type: "string_comparator",
    module: MODULE,
    doc_id: "md5('<policy_type>|' + policy_id)",
    match_types: MATCH_TYPES.map((type) => ({
      type,
      description: MATCH_TYPE_HELP[type] || type,
    })),
    fields: SCAN_FIELDS,
    severities: SEVERITIES,
    examples: [
      {
        label: "Partial command-line IOC",
        doc: {
          policy_type: "string_comparator",
          policy_id: "custom_mimikatz_partial",
          name: "Mimikatz in command line",
          enabled: true,
          module: MODULE,
          match_type: "partial",
          field: "process.command_line",
          pattern: "mimikatz",
          severity: "critical",
          tags: ["custom", "ioc"],
          description: "Detects mimikatz references in process command lines",
        },
      },
      {
        label: "Analyst false-positive feedback",
        doc: {
          policy_type: "analyst_feedback",
          policy_id: "fp_user_svc_backup_example",
          name: "FP feedback user:svc_backup",
          enabled: true,
          module: "ngsiem_quality",
          entity_type: "user",
          entity_value: "svc_backup",
          detector_name: "behavior_login_after_hours",
          verdict: "fp",
          tags: ["feedback", "fp"],
          description: "Expected overnight backup job",
        },
      },
      {
        label: "MISP threat intel IOC",
        doc: {
          policy_type: "threat_intel",
          policy_id: "misp_<attribute-uuid>",
          name: "CS beacon",
          enabled: true,
          module: "string_comparators",
          kind: "url",
          field: "http.url",
          pattern: "http://example.com/beacon",
          match_type: "partial",
          severity: "medium",
          source: "misp",
          source_ref: "attribute:<uuid>",
          misp_type: "url",
          tags: ["ti", "ioc", "misp"],
        },
      },
    ],
    notes: [
      "This card shows string comparator, analyst feedback, and MISP/TI policies.",
      "String comparator policies can be added, edited, and deleted here (built-in ones cannot be deleted).",
      "MISP IOCs sync via ti_feed_sync.py (source: misp, policy_type: threat_intel) — read-only in this UI.",
      "Analyst feedback from the Review drawer is stored in tbsiem-analyst-reviews-v8 and shown under Analyst feedback; FP/benign/expected dampen risk on the next risk-engine cycle.",
      "The string comparator engine reloads policies about every 5 minutes.",
      "Use lowercase policy_id with letters, digits, underscores, and hyphens only.",
    ],
  };
}

async function listPolicies({ type, q, limit = 100 } = {}) {
  const size = Math.min(Number(limit) || 100, 500);
  const selectedType = type && type !== "all" ? String(type) : null;
  if (selectedType && !MANAGED_POLICY_TYPES.includes(selectedType)) {
    const err = new Error("Only string_comparator, analyst_feedback, and threat_intel are available");
    err.statusCode = 400;
    throw err;
  }

  const must = [
    {
      terms: {
        policy_type: selectedType ? [selectedType] : MANAGED_POLICY_TYPES,
      },
    },
  ];
  const term = String(q || "").trim();
  if (term) {
    const escaped = term.replace(/[?*\\]/g, "");
    must.push({
      bool: {
        should: [
          { wildcard: { policy_id: `*${escaped}*` } },
          { wildcard: { name: `*${escaped}*` } },
          { wildcard: { pattern: `*${escaped}*` } },
          { wildcard: { field: `*${escaped}*` } },
          { wildcard: { module: `*${escaped}*` } },
          { wildcard: { description: `*${escaped}*` } },
          { wildcard: { entity_value: `*${escaped}*` } },
        ],
        minimum_should_match: 1,
      },
    });
  }

  const query = { bool: { must } };
  const typeFilter = { terms: { policy_type: MANAGED_POLICY_TYPES } };

  const [listResp, typesAgg, uiReviews] = await Promise.all([
    os.search(POLICIES_INDEX, {
      size,
      query,
      sort: [{ policy_type: "asc" }, { "@timestamp": "desc" }, { policy_id: "asc" }],
    }),
    os.search(POLICIES_INDEX, {
      size: 0,
      query: { bool: { must: [typeFilter] } },
      aggs: { types: { terms: { field: "policy_type", size: 10 } } },
    }),
    !selectedType || selectedType === "analyst_feedback"
      ? loadUiReviewPolicies({ q: term, limit: size })
      : Promise.resolve([]),
  ]);

  const rows = (listResp?.hits?.hits || []).map((h) => {
    const src = h._source || {};
    return normalizePolicy(src, { id: h._id, indexed: true });
  });

  // Merge UI reviews into Analyst feedback (dedupe by policy_id / review_id).
  if (uiReviews.length) {
    const seen = new Set(rows.map((r) => r.policy_id));
    for (const r of rows) {
      if (r.review_id) seen.add(`ui_review_${r.review_id}`);
    }
    for (const rev of uiReviews) {
      if (seen.has(rev.policy_id)) continue;
      seen.add(rev.policy_id);
      rows.push(rev);
    }
  }

  // Prefer newest feedback first within analyst_feedback / all views.
  rows.sort((a, b) => {
    if (a.policy_type !== b.policy_type) return String(a.policy_type).localeCompare(String(b.policy_type));
    return String(b.updated_at || "").localeCompare(String(a.updated_at || ""));
  });

  const countByType = Object.fromEntries(
    (typesAgg.aggregations?.types?.buckets || []).map((b) => [b.key, b.doc_count])
  );
  const seededOnlyAf = rows.filter(
    (r) => r.policy_type === "analyst_feedback" && r.source !== "ui_review"
  ).length;
  const uiOnlyAf = rows.filter((r) => r.policy_type === "analyst_feedback" && r.source === "ui_review").length;
  countByType.analyst_feedback = seededOnlyAf + uiOnlyAf;

  const byType = MANAGED_POLICY_TYPES.map((t) => ({
    type: t,
    label: POLICY_TYPE_LABELS[t] || t.replace(/_/g, " "),
    count: countByType[t] || 0,
  }));

  const totalInIndex = byType.reduce((s, b) => s + b.count, 0);
  const sliced = rows.slice(0, size);

  return {
    index: POLICIES_INDEX,
    totalInIndex,
    total: sliced.length,
    enabled: sliced.filter((p) => p.enabled).length,
    custom: sliced.filter((p) => p.source === "custom").length,
    builtin: sliced.filter((p) => p.builtin).length,
    byType,
    rows: sliced,
    reference: formatReference(),
  };
}

async function findReviewForPolicyKey(key) {
  const k = String(key || "").trim();
  if (!k) return null;

  if (k.startsWith("ui_review_")) {
    const reviewId = k.slice("ui_review_".length);
    const rev = await os.getDoc(os.INDICES.reviews, reviewId);
    if (rev?._source) return { id: rev._id || reviewId, ...(rev._source || {}) };
  }

  // Legacy: list used MD5(policy_type|policy_id) as row.id — reverse-map via recent reviews.
  if (/^[a-f0-9]{32}$/i.test(k)) {
    try {
      const resp = await os.search(os.INDICES.reviews, {
        size: 200,
        sort: [{ "@timestamp": "desc" }],
        _source: true,
      });
      for (const h of resp?.hits?.hits || []) {
        const rid = h._id;
        const policyId = `ui_review_${rid}`;
        if (policyDocId("analyst_feedback", policyId) === k.toLowerCase()) {
          return { id: rid, review_id: rid, ...(h._source || {}) };
        }
      }
    } catch (err) {
      console.warn("findReviewForPolicyKey md5 scan", err.message || err);
    }
  }

  // Direct review _id
  if (/^[a-f0-9]{24,64}$/i.test(k)) {
    const rev = await os.getDoc(os.INDICES.reviews, k);
    if (rev?._source) return { id: rev._id || k, ...(rev._source || {}) };
  }
  return null;
}

async function buildAnalystFeedbackExtras(src) {
  const verdict = String(src.verdict || src.analyst_verdict || "").toLowerCase();
  const fpVerdicts = new Set(["fp", "false_positive", "benign", "expected"]);
  const dampensRisk = fpVerdicts.has(verdict);
  const dampenFactor = dampensRisk ? 0.35 : null;

  let det = null;
  const detectionId = String(src.detection_id || "").trim();
  if (detectionId) {
    try {
      const detHit = await os.getDoc(os.INDICES.detections, detectionId);
      if (detHit?._source) det = { id: detectionId, ...detHit._source };
    } catch {
      /* detection may have aged out */
    }
  }

  if (!det) {
    det = {
      id: detectionId || null,
      module: src.module || "",
      detector_name: src.detector_name || "",
      entity_type: src.entity_type || "",
      entity_value: src.entity_value || "",
      severity: src.severity || "",
      score: src.score ?? null,
      confidence_score: src.confidence_score ?? null,
      reason: "",
      explanation: src.description || "",
      evidence: {},
      event_time: src["@timestamp"] || null,
      "@timestamp": src["@timestamp"] || null,
    };
  }

  const evidence = det.evidence && typeof det.evidence === "object" ? det.evidence : {};
  const how = explainHowFired(det);
  const title = alertTitle(det);
  const summary = buildSummary(det);

  const evidenceChips = buildEvidenceChips(evidence);

  const alert = {
    detection_id: detectionId || det.id || null,
    time: det.event_time || det["@timestamp"] || null,
    module: det.module || src.module || "",
    detector_name: det.detector_name || src.detector_name || "",
    entity_type: det.entity_type || src.entity_type || "",
    entity_value: det.entity_value || src.entity_value || "",
    severity: det.severity || src.severity || "",
    score: det.score ?? src.score ?? null,
    confidence_score: det.confidence_score ?? src.confidence_score ?? null,
    reason: det.reason || "",
    title,
    summary,
    howFired: (() => {
      const fromExplain = Array.isArray(how?.lines) ? how.lines.filter(Boolean) : [];
      if (fromExplain.length) return fromExplain.slice(0, 6);
      // Fallback when detector isn't covered by explainHowFired patterns.
      return [det.reason, det.explanation].filter((s) => String(s || "").trim()).slice(0, 3);
    })(),
    nextSteps: Array.isArray(how?.nextSteps) ? how.nextSteps.filter(Boolean).slice(0, 4) : [],
    evidenceChips,
    mitre: {
      technique: evidence.mitre_technique || null,
      tactic: evidence.mitre_tactic || null,
    },
  };

  const impactLines = [];
  if (dampensRisk) {
    impactLines.push(
      `Risk engine multiplies matching scores by ~${dampenFactor} on the next risk cycle (FP / benign / expected learning).`
    );
    impactLines.push(
      `Dampens key: ${src.entity_type || "*"}|${src.entity_value || "*"}|${src.detector_name || "*"}` +
        (src.suppress_entity ? ` and ${src.entity_type}|${src.entity_value}|*` : "")
    );
  } else if (verdict === "tp" || verdict === "suspicious") {
    impactLines.push(
      "True-positive / suspicious marks do not dampen risk — they stay on the record for validated KPIs and audit."
    );
  } else {
    impactLines.push("This verdict is stored for audit; only fp / benign / expected dampen future risk scores.");
  }
  if (src.suppress_entity) {
    impactLines.push("Suppress/mute was requested for this entity+detector (TTL apply via suppressions index).");
  }

  return {
    feedback: {
      alert,
      verdict: {
        value: verdict || "—",
        note: cleanAnalystNote(src.note || src.description),
        reviewer: src.reviewer || "",
        reviewed_at: src["@timestamp"] || src.reviewed_at || null,
        suppress_entity: Boolean(src.suppress_entity),
      },
      impact: {
        dampensRisk,
        dampenFactor,
        suppressEntity: Boolean(src.suppress_entity),
        lines: impactLines,
      },
    },
  };
}

async function getPolicy(idOrPolicyId) {
  const key = String(idOrPolicyId || "").trim();
  if (!key) {
    const err = new Error("policy id required");
    err.statusCode = 400;
    throw err;
  }

  let hit = await os.getDoc(POLICIES_INDEX, key);
  if (!hit?._source) {
    const resp = await os.search(POLICIES_INDEX, {
      size: 1,
      query: {
        bool: {
          should: [{ term: { policy_id: key } }, { term: { policy_id: decodeURIComponent(key) } }],
          minimum_should_match: 1,
        },
      },
    });
    const h = resp?.hits?.hits?.[0];
    if (h) hit = h;
  }

  // UI analyst feedback (reviews index) — including legacy MD5 list ids
  if (!hit?._source) {
    const rev = await findReviewForPolicyKey(key);
    if (rev) {
      const src = reviewToPolicySource({ review_id: rev.id || rev.review_id, ...rev });
      const row = normalizePolicy(src, {
        id: src.policy_id,
        source: "ui_review",
        indexed: true,
      });
      const extras = await buildAnalystFeedbackExtras(src);
      return {
        ...row,
        insights: describePolicy(src),
        match_help: null,
        raw: src,
        reference: formatReference(),
        ...extras,
      };
    }
    const err = new Error("Policy not found");
    err.statusCode = 404;
    throw err;
  }

  const src = hit._source || {};
  const ptype = String(src.policy_type || "");
  if (!MANAGED_POLICY_TYPES.includes(ptype)) {
    const err = new Error("Only string_comparator, analyst_feedback, and threat_intel policies are available here");
    err.statusCode = 404;
    throw err;
  }
  const row = normalizePolicy(src, { id: hit._id, indexed: true });
  const extras =
    ptype === "analyst_feedback" ? await buildAnalystFeedbackExtras(src) : {};

  return {
    ...row,
    insights: describePolicy(src),
    match_help: MATCH_TYPE_HELP[src.match_type] || null,
    raw: src,
    reference: formatReference(),
    ...extras,
  };
}

/** @deprecated use listPolicies */
async function listStringComparatorPolicies(opts) {
  return listPolicies({ ...opts, type: "string_comparator" });
}

function validatePolicyInput(body, { isUpdate = false } = {}) {
  const errors = [];
  const policyId = String(body.policy_id || "").trim();
  const name = String(body.name || "").trim();
  const matchType = String(body.match_type || "").trim().toLowerCase();
  const field = String(body.field || "").trim();
  const pattern = String(body.pattern || "").trim();
  const severity = String(body.severity || "medium").trim().toLowerCase();

  if (!isUpdate) {
    if (!policyId) errors.push("policy_id is required");
    else if (!/^[a-z0-9][a-z0-9_-]{1,127}$/i.test(policyId)) {
      errors.push("policy_id must be 2–128 chars: letters, digits, underscore, hyphen");
    }
    if (BUILTIN_POLICY_IDS.has(policyId)) {
      errors.push("policy_id conflicts with a built-in policy — choose a different id");
    }
  }

  if (!name) errors.push("name is required");
  if (!matchType) errors.push("match_type is required");
  else if (!MATCH_TYPES.includes(matchType)) errors.push(`match_type must be one of: ${MATCH_TYPES.join(", ")}`);
  if (!field) errors.push("field is required");
  else if (!SCAN_FIELDS.includes(field)) errors.push(`field must be one of: ${SCAN_FIELDS.join(", ")}`);
  if (!pattern) errors.push("pattern is required");
  if (!SEVERITIES.includes(severity)) errors.push(`severity must be one of: ${SEVERITIES.join(", ")}`);

  if (matchType === "regex") {
    try {
      // eslint-disable-next-line no-new
      new RegExp(pattern);
    } catch (err) {
      errors.push(`pattern is not a valid regex: ${err.message}`);
    }
  }

  const tags = body.tags == null ? ["custom"] : body.tags;
  if (!Array.isArray(tags)) errors.push("tags must be an array of strings");

  return {
    errors,
    doc: {
      "@timestamp": new Date().toISOString(),
      policy_type: "string_comparator",
      policy_id: policyId,
      name,
      enabled: body.enabled !== false,
      module: MODULE,
      match_type: matchType,
      field,
      pattern,
      severity,
      tags: tags.map(String),
      description: String(body.description || name).trim(),
    },
  };
}

async function createStringComparatorPolicy(body) {
  const { errors, doc } = validatePolicyInput(body);
  if (errors.length) {
    const err = new Error(errors.join("; "));
    err.statusCode = 400;
    err.errors = errors;
    throw err;
  }

  const id = stringComparatorDocId(doc.policy_id);
  const existing = await os.getDoc(POLICIES_INDEX, id);
  if (existing?._source) {
    const err = new Error(`Policy already exists: ${doc.policy_id}`);
    err.statusCode = 409;
    throw err;
  }

  await os.indexDoc(POLICIES_INDEX, id, doc);
  return getPolicy(id);
}

async function updateStringComparatorPolicy(policyId, body) {
  const pid = String(policyId || "").trim();
  if (!pid) {
    const err = new Error("policy_id required");
    err.statusCode = 400;
    throw err;
  }

  const id = stringComparatorDocId(pid);
  const existing = await os.getDoc(POLICIES_INDEX, id);
  if (!existing?._source) {
    const err = new Error("Policy not found");
    err.statusCode = 404;
    throw err;
  }
  const prev = existing._source || {};
  if (String(prev.policy_type || "") !== "string_comparator") {
    const err = new Error("Only string_comparator policies can be edited here");
    err.statusCode = 400;
    throw err;
  }

  const { errors, doc } = validatePolicyInput(
    {
      ...body,
      policy_id: pid,
      tags: body.tags != null ? body.tags : prev.tags || ["custom"],
      enabled: body.enabled != null ? body.enabled : prev.enabled !== false,
    },
    { isUpdate: true }
  );
  if (errors.length) {
    const err = new Error(errors.join("; "));
    err.statusCode = 400;
    err.errors = errors;
    throw err;
  }

  await os.indexDoc(POLICIES_INDEX, id, {
    ...prev,
    ...doc,
    policy_id: pid,
    policy_type: "string_comparator",
    module: prev.module || MODULE,
  });
  return getPolicy(id);
}

async function deleteStringComparatorPolicy(policyId) {
  const pid = String(policyId || "").trim();
  if (!pid) {
    const err = new Error("policy_id required");
    err.statusCode = 400;
    throw err;
  }
  if (BUILTIN_POLICY_IDS.has(pid)) {
    const err = new Error("Built-in policies cannot be deleted — they are defined in the analytics engine");
    err.statusCode = 403;
    throw err;
  }

  const id = stringComparatorDocId(pid);
  const existing = await os.getDoc(POLICIES_INDEX, id);
  if (!existing?._source) {
    const err = new Error("Policy not found");
    err.statusCode = 404;
    throw err;
  }

  await os.deleteDoc(POLICIES_INDEX, id);
  return { policy_id: pid, deleted: true };
}

module.exports = {
  listPolicies,
  getPolicy,
  listStringComparatorPolicies,
  createStringComparatorPolicy,
  updateStringComparatorPolicy,
  deleteStringComparatorPolicy,
  upsertAnalystFeedbackFromReview,
  formatReference,
  MATCH_TYPES,
  SCAN_FIELDS,
  SEVERITIES,
};
