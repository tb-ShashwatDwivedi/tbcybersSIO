const os = require("./os");
const { MODULES, rangeToGte, intervalForRange } = require("./modules");
const { isJunkEntity, explainHowFired, incidentScore } = require("./summary");
const { det: df, er: ef, inc: inf, term, terms } = require("./fields");
const { loadActiveEntitySets, hasFeatureActivity } = require("./activeEntities");
const { reviewableDetectionMustNot } = require("./alertFilters");

function bucketCount(b) {
  return Number(b?.doc_count) || 0;
}

function termsMap(agg) {
  const out = {};
  for (const b of agg?.buckets || []) out[b.key] = b;
  return out;
}

function sparkFromHistogram(hist) {
  const buckets = hist?.buckets || [];
  return buckets.map((b) => bucketCount(b));
}

function dateHist(interval, gte, calendar, field = "@timestamp") {
  const body = {
    field,
    min_doc_count: 0,
    extended_bounds: { min: gte, max: "now" },
  };
  if (calendar) body.calendar_interval = calendar;
  else body.fixed_interval = interval;
  return { date_histogram: body };
}

function changePercent(trend) {
  if (!trend || trend.length < 2) return 0;
  // Drop leading empty buckets (batch ingest / quiet start of window).
  let start = 0;
  while (start < trend.length - 1 && trend[start] === 0) start++;
  const sliced = trend.slice(start);
  if (sliced.length < 2) return 0;
  const mid = Math.floor(sliced.length / 2);
  if (mid < 1) return 0;
  const prev = sliced.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
  const next = sliced.slice(mid).reduce((a, b) => a + b, 0) / (sliced.length - mid);
  // One half empty ⇒ no meaningful trend (avoids fake +100% / -100% on sparse modules).
  if (prev === 0 || next === 0) return 0;
  return Math.round(((next - prev) / prev) * 1000) / 10;
}

/** Prefer the richer timeline (risk usually has multi-day history; detections are short-lived). */
function pickTrend(detTrend, riskTrend) {
  const d = detTrend || [];
  const r = riskTrend || [];
  if (changePercent(r) !== 0) return r;
  if (changePercent(d) !== 0) return d;
  if (r.some((v) => v > 0)) return r;
  return d;
}

function kpiStatus(widget, value, target) {
  if (widget === "counter") {
    if (value >= target * 1.4) return "critical";
    if (value >= target) return "warning";
    return "normal";
  }
  if (widget === "percentage") {
    if (value > target * 1.5) return "critical";
    if (value > target) return "warning";
    return "normal";
  }
  if (value + 5 < target) return "warning";
  return "normal";
}

function trendDirection(change, widget) {
  if (widget === "gauge") return change >= 0 ? "up" : "down";
  if (widget === "percentage") return change >= 0 ? "up" : "down";
  return change >= 0 ? "up" : "down";
}

function isFixtureEntity(value) {
  const s = String(value || "").toLowerCase();
  return (
    s.startsWith("smoke.") ||
    s.startsWith("dummy.") ||
    s.startsWith("dummy-") ||
    s.startsWith("raritytest_") ||
    s.endsWith(".corp.local")
  );
}

function isMachineHost(value) {
  const s = String(value || "").trim();
  return /\$\s*$/.test(s) || /^T-LT-/i.test(s) || /^T-SRV-/i.test(s);
}

function isIpLike(value) {
  const s = String(value || "").trim();
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(s) || s.includes(":");
}

function incidentBucket(row) {
  const t = String(row.entityType || row.entity_type || "").toLowerCase();
  const ent = row.entity || row.entity_value || "";
  if (["source_ip", "destination_ip", "ip"].includes(t) || /^\d{1,3}(\.\d{1,3}){3}$/.test(ent)) return "ip";
  if (t === "host" || t === "host_ip" || isMachineHost(ent)) return "host";
  if (t === "process" || t === "process_pair" || t === "process_name" || /\.(exe|dll|bin)(\b|$)/i.test(ent)) {
    return "process";
  }
  return "user";
}

function fixtureMustNot() {
  // entity-risk / detections store entity_value as text+.keyword
  const f = ef("entity_value");
  return [
    { prefix: { [f]: "smoke." } },
    { prefix: { [f]: "dummy." } },
    { prefix: { [f]: "DUMMY-" } },
    { prefix: { [f]: "dummy-" } },
    { prefix: { [f]: "raritytest_" } },
    { wildcard: { [f]: "*.corp.local" } },
  ];
}

const HOST_RISK_SOURCE = [
  "entity_value",
  "risk_score",
  "risk_level",
  "detection_count",
  "detector_count",
  "modules",
  "detectors_triggered",
  "entity_class",
  "explanation",
  "first_seen",
  "last_seen",
];

function filterHostRiskHits(hits) {
  return hits
    .filter(
      (h) =>
        h.entity_value &&
        !isFixtureEntity(h.entity_value) &&
        !isJunkEntity(h.entity_value)
    )
    .slice(0, 10);
}

/** Risk score shown when detections are volume-capped (score=0 but still fired). */
function effectiveDetectionScore(src) {
  const score = Number(src?.score);
  if (score > 0) return score;
  const conf = Number(src?.confidence_score);
  const boost = Number(src?.evidence?.priority_boost || 0);
  if (src?.volume_score_capped && conf > 0) return Math.round((conf + boost) * 10) / 10;
  const raw = Number(src?.raw_score ?? src?.detector_score);
  const dampen = Number(src?.adaptive_profile?.score_dampen || 0);
  if (raw > 0 && dampen > 0 && dampen < 1) return Math.round(raw * dampen * 10) / 10;
  if (raw > 0) return Math.round(raw * 10) / 10;
  return 0;
}

function riskLevelFromScore(score) {
  if (score >= 70) return "high";
  if (score >= 40) return "medium";
  if (score > 0) return "low";
  return "informational";
}

/** Entity-risk level lags score after dampening / rescoring — rank from displayed score. */
function displayRiskLevel(score, storedLevel) {
  const fromScore = riskLevelFromScore(score);
  const stored = String(storedLevel || "").toLowerCase();
  const rank = { critical: 4, high: 3, medium: 2, low: 1, informational: 0, info: 0 };
  if ((rank[fromScore] || 0) >= (rank[stored] || 0)) return fromScore;
  return stored || fromScore;
}

/** Prefer entity-risk aggregate for ranking/display. Live detection max is often
 * pinned at the weak-signal cap (68) for every busy user — Math.max made the
 * Top Risky list look identical. Live scores only fill in when entity-risk is missing. */
function preferEntityRiskScore(entityScore, liveScore) {
  const er = Number(entityScore) || 0;
  const live = Number(liveScore) || 0;
  if (er > 0) return er;
  return live;
}

/** Per-host max score + top detector names from detections in the dashboard window. */
async function hostDetectionSummary(timeQuery, hostNames) {
  if (!hostNames.length) return new Map();
  const resp = await os.search(os.INDICES.detections, {
    size: Math.min(hostNames.length * 20, 250),
    query: {
      bool: {
        must: [timeQuery, terms(df, "entity_value", hostNames)],
        must_not: fixtureMustNot(),
      },
    },
    sort: [{ "@timestamp": "desc" }],
    _source: [
      "entity_value",
      "detector_name",
      "score",
      "raw_score",
      "detector_score",
      "confidence_score",
      "volume_score_capped",
      "adaptive_profile",
      "evidence",
      "risk_level",
      "severity",
    ],
  });
  const byHost = new Map();
  for (const d of os.sourceHits(resp)) {
    const host = String(d.entity_value || "").trim();
    if (!host) continue;
    const eff = effectiveDetectionScore(d);
    const det = String(d.detector_name || "").trim();
    const row = byHost.get(host) || { score: 0, signals: new Map() };
    row.score = Math.max(row.score, eff);
    if (det) {
      const prev = row.signals.get(det) || 0;
      if (eff >= prev) row.signals.set(det, eff);
    }
    byHost.set(host, row);
  }
  const out = new Map();
  for (const [host, row] of byHost) {
    const signals = [...row.signals.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)
      .slice(0, 5);
    out.set(host, {
      score: row.score,
      level: riskLevelFromScore(row.score),
      signals,
    });
  }
  return out;
}

/** When entity-risk last_seen has no hostname hosts, rank hosts seen in feature logs for the window. */
async function fallbackActiveHosts(timeQuery) {
  const resp = await os.search(os.INDICES.features, {
    size: 0,
    query: { bool: { must: [timeQuery], must_not: fixtureMustNot() } },
    aggs: {
      hosts: {
        terms: { field: "host.name", size: 20 },
        aggs: {
          ip: { terms: { field: "host.ip", size: 1 } },
        },
      },
    },
  });
  const buckets = (resp.aggregations?.hosts?.buckets || []).filter(
    (b) => b.key && !isFixtureEntity(b.key) && !isJunkEntity(b.key) && !/^\s*$/.test(String(b.key))
  );
  if (!buckets.length) return [];

  const names = buckets.map((b) => b.key);
  const ipByName = Object.fromEntries(
    buckets.map((b) => [b.key, b.ip?.buckets?.[0]?.key || ""]).filter(([, ip]) => ip)
  );
  const [erResp, detSummary] = await Promise.all([
    os.search(os.INDICES.entityRisk, {
      size: names.length,
      query: {
        bool: {
          must: [term(ef, "entity_type", "host"), terms(ef, "entity_value", names)],
          must_not: fixtureMustNot(),
        },
      },
      _source: HOST_RISK_SOURCE,
    }),
    hostDetectionSummary(timeQuery, names),
  ]);

  const erMap = new Map(os.sourceHits(erResp).map((h) => [h.entity_value, h]));

  return buckets
    .map((b) => {
      const er = erMap.get(b.key);
      const sum = detSummary.get(b.key);
      const score = preferEntityRiskScore(er?.risk_score, sum?.score);
      if (er) {
        return {
          ...er,
          risk_score: score || er.risk_score,
          risk_level: er.risk_level || sum?.level || riskLevelFromScore(score),
          detectors_triggered: sum?.signals || er.detectors_triggered || [],
          _host_ip: ipByName[b.key] || "",
        };
      }
      return {
        entity_value: b.key,
        risk_score: score,
        risk_level: sum?.level || riskLevelFromScore(score),
        detection_count: b.doc_count,
        modules: [],
        detectors_triggered: sum?.signals || [],
        entity_class: "active_in_window",
        _host_ip: ipByName[b.key] || "",
      };
    })
    .filter((h) => (Number(h.risk_score) || 0) > 0)
    .sort((a, b) => (Number(b.risk_score) || 0) - (Number(a.risk_score) || 0))
    .slice(0, 10);
}

function liveIncidentQuery(...must) {
  return { bool: { must: must.filter(Boolean), must_not: fixtureMustNot() } };
}

/** Open/active incidents: match create time OR last activity in the selected range. */
function incidentInWindowQuery(gte) {
  return {
    bool: {
      should: [
        { range: { "@timestamp": { gte, lte: "now" } } },
        { range: { last_seen: { gte, lte: "now" } } },
        { range: { first_seen: { gte, lte: "now" } } },
      ],
      minimum_should_match: 1,
    },
  };
}

const MITRE_NAMES = {
  T1003: "OS Credential Dumping",
  T1021: "Remote Services",
  T1087: "Account Discovery",
  T1110: "Brute Force",
  T1204: "User Execution",
  T1543: "Create or Modify System Process",
  "T1543.003": "Windows Service",
};

function rollupMitreFromAgg(agg) {
  const rank = { critical: 4, high: 3, medium: 2, low: 1, informational: 0, info: 0 };
  const out = [];
  for (const b of agg?.buckets || []) {
    const id = String(b.key || "").trim();
    if (!id) continue;
    let severity = "medium";
    let best = -1;
    for (const s of b.severity?.buckets || []) {
      const r = rank[String(s.key).toLowerCase()] ?? 0;
      if (r > best) {
        best = r;
        severity = String(s.key).toLowerCase();
      }
    }
    const tactic = b.tactic?.buckets?.[0]?.key || "unknown";
    out.push({
      id,
      name: MITRE_NAMES[id] || id,
      tactic,
      count: bucketCount(b),
      severity,
    });
  }
  return out.sort((a, b) => b.count - a.count).slice(0, 8);
}

function rollupMitre(hits) {
  const byId = new Map();
  const rank = { critical: 4, high: 3, medium: 2, low: 1, informational: 0, info: 0 };
  for (const h of hits) {
    const ev = h.evidence || {};
    const id = String(ev.mitre_technique || "").trim() || String(ev.mitre_tactic || "unknown");
    if (!id) continue;
    const prev = byId.get(id) || {
      id,
      name: MITRE_NAMES[id] || id,
      tactic: ev.mitre_tactic || "unknown",
      count: 0,
      severity: h.severity || "medium",
    };
    prev.count += 1;
    if ((rank[h.severity] || 0) > (rank[prev.severity] || 0)) prev.severity = h.severity;
    if (ev.mitre_tactic) prev.tactic = ev.mitre_tactic;
    byId.set(id, prev);
  }
  return [...byId.values()].sort((a, b) => b.count - a.count).slice(0, 8);
}

function whyFromDetectors(modules, detectors, reason) {
  const mods = (modules || []).filter(Boolean).join(" + ");
  const dets = (detectors || []).slice(0, 3).filter(Boolean).join(", ");
  const bits = [mods, dets, reason].filter(Boolean);
  return bits.join(" — ") || "";
}

function clampPct(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return 0;
  return Math.round(Math.min(100, v) * 10) / 10;
}

/** Trend Δ% only — counters must not use this. */
function clampChange(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.round(Math.max(-100, Math.min(100, v)) * 10) / 10;
}

function threatLevelFrom(openCritical, openHigh, openIncidents) {
  if (openCritical >= 3) return 4;
  if (openCritical >= 1 || openHigh >= 15) return 3;
  if (openHigh >= 3 || openIncidents >= 10) return 2;
  if (openIncidents >= 1) return 1;
  return 0;
}

async function safe(label, fn, fallback) {
  try {
    return await fn();
  } catch (err) {
    console.error(`[dashboard:${label}]`, err.message);
    return fallback;
  }
}

async function getDashboard(range = "24h") {
  const gte = rangeToGte(range);
  const interval = intervalForRange(range);
  const timeQuery = { range: { "@timestamp": { gte, lte: "now" } } };
  const lastSeenQuery = { range: { last_seen: { gte, lte: "now" } } };
  const incidentWindowQuery = incidentInWindowQuery(gte);
  const emptySearch = { hits: { total: 0, hits: [] }, aggregations: {} };
  const emptyCount = { count: 0 };

  const [
    detAgg,
    entityRisk,
    topUsers,
    topHosts,
    topIps,
    incidents,
    incidentTrend,
    baselines,
    peerGroups,
    featuresWin,
    featuresMinute,
    hostsCard,
    reviewsAgg,
    heatmap,
    timeline,
    lastFeature,
    mitre,
    riskWin,
    featureTrend,
    highIncTrend,
    topIncidents,
  ] = await Promise.all([
    os.search(os.INDICES.detections, {
      size: 0,
      query: timeQuery,
      aggs: {
        modules: {
          terms: { field: df("module"), size: 20 },
          aggs: {
            entities: { cardinality: { field: df("entity_value") } },
            high_sev: { filter: terms(df, "severity", ["high", "critical"]) },
            high_conf: { filter: { range: { confidence_score: { gte: 80 } } } },
            timeline: dateHist(interval, gte),
          },
        },
      },
    }),
    os.search(os.INDICES.entityRisk, {
      size: 0,
      query: lastSeenQuery,
      aggs: {
        levels: { terms: { field: ef("risk_level"), size: 10 } },
        high: { filter: terms(ef, "risk_level", ["high", "critical"]) },
        by_module: {
          terms: { field: ef("modules"), size: 20 },
          aggs: {
            high: { filter: terms(ef, "risk_level", ["high", "critical"]) },
          },
        },
      },
    }),
    os.search(os.INDICES.entityRisk, {
      size: 40,
      query: {
        bool: {
          must: [term(ef, "entity_type", "user"), lastSeenQuery],
          must_not: fixtureMustNot(),
        },
      },
      sort: [{ risk_score: "desc" }],
      _source: [
        "entity_value",
        "risk_score",
        "risk_level",
        "detection_count",
        "detector_count",
        "modules",
        "detectors_triggered",
        "entity_class",
        "explanation",
        "first_seen",
        "last_seen",
      ],
    }),
    os.search(os.INDICES.entityRisk, {
      size: 40,
      query: {
        bool: {
          must: [term(ef, "entity_type", "host"), lastSeenQuery],
          must_not: fixtureMustNot(),
        },
      },
      sort: [{ risk_score: "desc" }],
      _source: HOST_RISK_SOURCE,
    }),
    os.search(os.INDICES.entityRisk, {
      size: 40,
      query: {
        bool: {
          must: [
            terms(ef, "entity_type", ["source_ip", "destination_ip", "ip", "host_ip"]),
            lastSeenQuery,
          ],
          must_not: fixtureMustNot(),
        },
      },
      sort: [{ risk_score: "desc" }],
      _source: [
        "entity_value",
        "entity_type",
        ...HOST_RISK_SOURCE.filter((f) => f !== "entity_value"),
      ],
    }),
    os.search(os.INDICES.incidents, {
      size: 0,
      query: liveIncidentQuery(incidentWindowQuery),
      aggs: {
        status: { terms: { field: inf("status"), size: 10 } },
        severity: { terms: { field: inf("severity"), size: 10 } },
        modules: { terms: { field: inf("modules"), size: 20 } },
        open: { filter: term(inf, "status", "open") },
        open_critical: {
          filter: {
            bool: {
              must: [term(inf, "status", "open"), term(inf, "severity", "critical")],
            },
          },
        },
        open_high: {
          filter: {
            bool: {
              must: [term(inf, "status", "open"), term(inf, "severity", "high")],
            },
          },
        },
        open_medium: {
          filter: {
            bool: {
              must: [term(inf, "status", "open"), term(inf, "severity", "medium")],
            },
          },
        },
        entity_types: { terms: { field: inf("entity_type"), size: 10 } },
      },
    }),
    os.search(os.INDICES.incidents, {
      size: 0,
      query: liveIncidentQuery({ range: { "@timestamp": { gte: "now-30d", lte: "now" } } }),
      aggs: {
        daily: dateHist(null, "now-30d", "1d"),
      },
    }),
    os.search(os.INDICES.baselines, {
      size: 0,
      aggs: {
        types: { terms: { field: "entity_type", size: 30 } },
      },
    }),
    os.search(os.INDICES.peerGroups, {
      size: 50,
      _source: [
        "group_label",
        "group_type",
        "member_count",
        "outlier_count",
        "outlier_members",
        "members",
        "peer_group_risk_score",
        "peer_group_risk_level",
      ],
    }),
    os.count(os.INDICES.features, { query: timeQuery }),
    os.count(os.INDICES.features, {
      query: { range: { "@timestamp": { gte: "now-60s", lte: "now" } } },
    }),
    os.search(os.INDICES.features, {
      size: 0,
      query: timeQuery,
      aggs: { hosts: { cardinality: { field: "host.name" } } },
    }),
    safe(
      "reviews",
      () =>
        os.search(os.INDICES.reviews, {
          size: 0,
          query: timeQuery,
          aggs: {
            modules: {
              terms: { field: "module", size: 20 },
              aggs: {
                verdicts: { terms: { field: "verdict", size: 10 } },
              },
            },
          },
        }),
      emptySearch
    ),
    os.search(os.INDICES.detections, {
      size: 0,
      query: {
        bool: {
          must: [timeQuery],
          must_not: reviewableDetectionMustNot(),
        },
      },
      aggs: {
        hours: {
          date_histogram: {
            field: "@timestamp",
            calendar_interval: "1h",
            min_doc_count: 0,
          },
        },
      },
    }),
    os.search(os.INDICES.incidents, {
      size: 20,
      query: liveIncidentQuery(incidentWindowQuery, term(inf, "status", "open")),
      sort: [{ last_seen: "desc" }, { first_seen: "desc" }, { "@timestamp": "desc" }],
      _source: [
        "@timestamp",
        "last_seen",
        "first_seen",
        "entity_value",
        "entity_type",
        "severity",
        "calculated_score",
        "incident_score",
        "title",
        "status",
        "modules",
      ],
    }),
    os.search(os.INDICES.features, {
      size: 1,
      sort: [{ "@timestamp": "desc" }],
      _source: ["@timestamp"],
    }),
    safe(
      "mitre",
      () =>
        os.search(os.INDICES.detections, {
          size: 0,
          query: {
            bool: {
              must: [timeQuery, { exists: { field: "evidence.mitre_technique" } }],
            },
          },
          aggs: {
            techniques: {
              terms: { field: "evidence.mitre_technique.keyword", size: 20 },
              aggs: {
                severity: { terms: { field: df("severity"), size: 5 } },
                tactic: { terms: { field: "evidence.mitre_tactic.keyword", size: 1 } },
              },
            },
          },
        }),
      emptySearch
    ),
    safe(
      "risk",
      () =>
        os.search(os.INDICES.risk, {
          size: 0,
          query: timeQuery,
          aggs: {
            modules: {
              terms: { field: "module", size: 20 },
              aggs: {
                // Unique signals — raw risk docs inflate high-risk KPI cards (e.g. 114 docs → 5 signals).
                high: {
                  filter: { terms: { risk_level: ["high", "critical"] } },
                  aggs: {
                    unique: { cardinality: { field: "source_detection_id", precision_threshold: 400 } },
                  },
                },
                high_conf: {
                  filter: { range: { confidence_score: { gte: 80 } } },
                  aggs: {
                    unique: { cardinality: { field: "source_detection_id", precision_threshold: 400 } },
                  },
                },
                unique_signals: { cardinality: { field: "source_detection_id", precision_threshold: 400 } },
                entities: { cardinality: { field: "entity_value", precision_threshold: 400 } },
                timeline: dateHist(interval, gte),
              },
            },
            critical: {
              filter: { term: { risk_level: "critical" } },
              aggs: { timeline: dateHist(interval, gte) },
            },
          },
        }),
      emptySearch
    ),
    os.search(os.INDICES.features, {
      size: 0,
      query: timeQuery,
      aggs: { timeline: dateHist(interval, gte) },
    }),
    os.search(os.INDICES.incidents, {
      size: 0,
      query: liveIncidentQuery(incidentWindowQuery),
      aggs: {
        timeline: {
          ...dateHist(interval, gte, null, "last_seen"),
          aggs: {
            high: { filter: term(inf, "severity", "high") },
            medium: { filter: term(inf, "severity", "medium") },
            critical: { filter: term(inf, "severity", "critical") },
          },
        },
      },
    }),
    safe(
      "topIncidents",
      () =>
        os.search(os.INDICES.incidents, {
          size: 40,
          query: liveIncidentQuery(incidentWindowQuery, term(inf, "status", "open")),
          sort: [{ calculated_score: "desc" }, { incident_score: "desc" }],
          _source: [
            "entity_value",
            "entity_type",
            "severity",
            "calculated_score",
            "incident_score",
            "title",
            "status",
            "modules",
          ],
        }),
      emptySearch
    ),
  ]);

  let timelineHits = timeline;
  let topIncidentHits = topIncidents;
  if (os.hitsTotal(timeline) === 0 || os.hitsTotal(topIncidents) === 0) {
    // When nothing is open, show recent closed — but skip engine-marked volume/productivity
    // noise so the board does not look like those FPs are still the story.
    const closedRecent = await os.search(os.INDICES.incidents, {
      size: 20,
      query: liveIncidentQuery(incidentWindowQuery, {
        bool: {
          must_not: [
            term(inf, "status", "open"),
            { terms: { [inf("close_reason")]: ["volume_stack_noise", "common_productivity_fp"] } },
          ],
        },
      }),
      sort: [{ last_seen: "desc" }, { first_seen: "desc" }, { "@timestamp": "desc" }],
      _source: [
        "@timestamp",
        "last_seen",
        "first_seen",
        "entity_value",
        "entity_type",
        "severity",
        "calculated_score",
        "incident_score",
        "title",
        "status",
        "modules",
        "incident_id",
        "close_reason",
      ],
    });
    if (os.hitsTotal(timeline) === 0) timelineHits = closedRecent;
    if (os.hitsTotal(topIncidents) === 0) topIncidentHits = closedRecent;
  }

  const detByModule = termsMap(detAgg.aggregations?.modules);
  const reviewByModule = termsMap(reviewsAgg.aggregations?.modules);
  const incidentByModule = termsMap(incidents.aggregations?.modules);
  const riskByModule = termsMap(riskWin.aggregations?.modules);
  const baselineTypes = termsMap(baselines.aggregations?.types);
  const coreBaselined =
    bucketCount(baselineTypes.user) +
    bucketCount(baselineTypes.host) +
    bucketCount(baselineTypes.application);
  const featureCount = Number(featuresWin.count) || 0;
  const peersRaw = os.sourceHits(peerGroups);
  const active = await loadActiveEntitySets(range);
  const peers = peersRaw
    .map((src) => {
      const members = (Array.isArray(src.members) ? src.members : [])
        .map((m) => String(m || "").trim())
        .filter((m) => m && !isFixtureEntity(m) && hasFeatureActivity(m, "user", active));
      const outliers = (Array.isArray(src.outlier_members) ? src.outlier_members : [])
        .map((m) => String(m || "").trim())
        .filter((m) => m && !isFixtureEntity(m) && hasFeatureActivity(m, "user", active));
      if (!members.length) return null;
      return {
        ...src,
        member_count: members.length,
        outlier_count: outliers.length,
        members,
        outlier_members: outliers,
      };
    })
    .filter(Boolean);

  // Detections index is short-lived (~24h); risk retains 7d/30d history. Prefer the richer count.
  const modStats = MODULES.map((mod) => {
    const b = detByModule[mod.id];
    const rb = riskByModule[mod.id];
    const dets = bucketCount(b);
    const riskUnique = Number(rb?.unique_signals?.value) || 0;
    const preferRisk = riskUnique > dets;
    const activeDets = Math.max(dets, riskUnique);
    return {
      mod,
      b,
      rb,
      dets,
      riskUnique,
      preferRisk,
      activeDets,
      entities: preferRisk
        ? Number(rb?.entities?.value) || Number(b?.entities?.value) || 0
        : Number(b?.entities?.value) || Number(rb?.entities?.value) || 0,
      highSev: bucketCount(b?.high_sev),
      highConf: bucketCount(b?.high_conf),
      riskHigh: Number(rb?.high?.unique?.value) || bucketCount(rb?.high),
      riskHighConf: Number(rb?.high_conf?.unique?.value) || bucketCount(rb?.high_conf),
      trend: pickTrend(sparkFromHistogram(b?.timeline), sparkFromHistogram(rb?.timeline)),
    };
  });
  const totalActive = modStats.reduce((s, m) => s + m.activeDets, 0);

  const kpis = [];
  let kpiId = 1;
  for (const st of modStats) {
    const { mod, dets, preferRisk, activeDets, entities, highSev, highConf, riskHigh, riskHighConf, trend } =
      st;
    const change = changePercent(trend);
    const incidentsN = bucketCount(incidentByModule[mod.id]);
    const reviewsB = reviewByModule[mod.id];
    const reviewTotal = bucketCount(reviewsB);
    const verdicts = termsMap(reviewsB?.verdicts);
    const tpN = bucketCount(verdicts.tp) + bucketCount(verdicts.true_positive);
    const unreviewed = Math.max(0, activeDets - reviewTotal);

    // Rate: behavior vs baselines when we have entities; else module share of window signals.
    let rate;
    if (mod.id === "peer_group_analysis") {
      rate = peerOutlierRate(peers);
    } else if (mod.id === "behavior_analysis" && coreBaselined > 0 && entities > 0) {
      rate = Math.round((entities / coreBaselined) * 1000) / 10;
    } else if (totalActive > 0) {
      rate = Math.round((activeDets / totalActive) * 1000) / 10;
    } else if (activeDets > 0) {
      rate = clampPct(activeDets);
    } else {
      rate = 0;
    }

    let highRiskCount;
    if (mod.id === "string_comparators") {
      const fromRisk = preferRisk ? riskHighConf : dets > 0 ? highConf : riskHighConf;
      // Risk may lag or lack high-conf rows while detections still have them in-window.
      highRiskCount = Math.max(Number(fromRisk) || 0, Number(highConf) || 0, Number(riskHighConf) || 0);
    } else if (mod.id === "peer_group_analysis") {
      highRiskCount = peerHighRiskCount(peers, riskHigh);
    } else {
      const fromRisk = preferRisk ? riskHigh : dets > 0 ? highSev : riskHigh;
      // Same lag: rarity etc. often land high/critical in detections before risk_level catches up.
      highRiskCount = Math.max(Number(fromRisk) || 0, Number(highSev) || 0, Number(riskHigh) || 0);
    }

    let conversion;
    if (["string_comparators", "peer_group_analysis", "event_rarity", "algo_generated_domain"].includes(mod.id)) {
      conversion = reviewTotal > 0 ? Math.round((tpN / reviewTotal) * 1000) / 10 : 0;
    } else {
      conversion = activeDets
        ? Math.min(100, Math.round((incidentsN / activeDets) * 1000) / 10)
        : 0;
    }

    const values = {
      rate: clampPct(rate),
      highRisk: Math.max(0, Math.round(Number(highRiskCount) || 0)),
      conversion: clampPct(conversion),
    };
    for (const spec of mod.kpis) {
      const isCounter = spec.widget === "counter";
      const value = isCounter ? values[spec.key] || 0 : values[spec.key] || 0;
      const unit = isCounter ? "" : "%";
      const target = isCounter ? spec.target : Math.min(spec.target, 100);
      kpis.push({
        id: kpiId++,
        name: spec.name,
        category: mod.category,
        module: mod.id,
        widget: spec.widget,
        statusColor: mod.statusColor,
        value,
        unit,
        target,
        trend,
        trendDirection: trendDirection(change, spec.widget),
        changePercent: clampChange(change),
        status: kpiStatus(spec.widget, value, target),
        unreviewed,
        detectionCount: activeDets,
        kpiKey: spec.key,
      });
    }
  }

  const highRiskEntities = bucketCount(entityRisk.aggregations?.high);
  const openIncidents = bucketCount(incidents.aggregations?.open);
  const openCritical = bucketCount(incidents.aggregations?.open_critical);
  const openHigh = bucketCount(incidents.aggregations?.open_high);
  const openMedium = bucketCount(incidents.aggregations?.open_medium);
  const incByType = {};
  for (const b of incidents.aggregations?.entity_types?.buckets || []) incByType[b.key] = bucketCount(b);
  const mapIncident = (i) => ({
    id: i.incident_id || i.id,
    entity: i.entity_value,
    entityType: i.entity_type,
    severity: i.severity,
    score: incidentScore(i.calculated_score ?? i.incident_score),
    title: i.title || "",
    status: i.status || "",
    modules: i.modules || [],
    kind: whyFromDetectors(i.modules, [], ""),
  });
  const allIncidents = os
    .sourceHits(topIncidentHits)
    .map(mapIncident)
    .filter((i) => i.entity && !isJunkEntity(i.entity) && !isFixtureEntity(i.entity));
  const userIncidentsList = allIncidents.filter((i) => incidentBucket(i) === "user");
  const ipIncidentsList = allIncidents.filter((i) => incidentBucket(i) === "ip");
  const hostIncidentsList = allIncidents.filter((i) => incidentBucket(i) === "host");
  const processIncidentsList = allIncidents.filter((i) => incidentBucket(i) === "process");
  const openAlerts = os.hitsTotal(detAgg);
  const monitoredEntities = os.hitsTotal(entityRisk) || Object.values(baselineTypes).reduce(
    (s, b) => s + bucketCount(b),
    0
  );
  const eps = Number(featuresMinute.count) || 0;
  const sensors = Number(hostsCard.aggregations?.hosts?.value) || 0;
  const lastTs = lastFeature?.hits?.hits?.[0]?._source?.["@timestamp"];
  const ageSec = lastTs ? Math.max(0, (Date.now() - Date.parse(lastTs)) / 1000) : null;
  let systemHealth = 0;
  if (ageSec != null && Number.isFinite(ageSec)) {
    if (ageSec <= 30) systemHealth = 100;
    else if (ageSec >= 900) systemHealth = 0;
    else systemHealth = Math.round(100 * (1 - (ageSec - 30) / 870));
  }

  const activeForCards = active;

  let userHits = os
    .sourceHits(topUsers)
    .filter((u) => u.entity_value && !isFixtureEntity(u.entity_value) && !isMachineHost(u.entity_value))
    .filter((u) => hasFeatureActivity(u.entity_value, "user", activeForCards))
    .slice(0, 10);
  let hostHits = filterHostRiskHits(os.sourceHits(topHosts)).filter((h) =>
    hasFeatureActivity(h.entity_value, "host", activeForCards)
  );
  const onlyIps = hostHits.length > 0 && hostHits.every((h) => isIpLike(h.entity_value));
  if (hostHits.length === 0 || onlyIps) {
    const fromFeatures = await fallbackActiveHosts(timeQuery);
    const seen = new Set(hostHits.map((h) => h.entity_value));
    for (const h of fromFeatures) {
      if (!seen.has(h.entity_value) && (Number(h.risk_score) || 0) > 0 && hasFeatureActivity(h.entity_value, "host", activeForCards)) {
        hostHits.push(h);
        seen.add(h.entity_value);
      }
    }
    hostHits = hostHits
      .filter((h) => (Number(h.risk_score) || 0) > 0)
      .sort((a, b) => (Number(b.risk_score) || 0) - (Number(a.risk_score) || 0))
      .slice(0, 10);
  }
  const ipByAddr = new Map();
  for (const row of os.sourceHits(topIps)) {
    const ip = String(row.entity_value || "").trim();
    if (!ip || !isIpLike(ip) || isJunkEntity(ip) || isFixtureEntity(ip)) continue;
    if (!hasFeatureActivity(ip, "source_ip", activeForCards)) continue;
    const score = Number(row.risk_score) || 0;
    const prev = ipByAddr.get(ip);
    if (!prev || score > (Number(prev.risk_score) || 0)) ipByAddr.set(ip, row);
  }
  const ipHits = [...ipByAddr.values()]
    .sort((a, b) => (Number(b.risk_score) || 0) - (Number(a.risk_score) || 0))
    .slice(0, 10);
  const userNames = userHits.map((u) => u.entity_value).filter(Boolean);
  const hostNames = hostHits.map((h) => h.entity_value).filter(Boolean);
  const [userSignalMap, hostSignalMap] = await Promise.all([
    hostDetectionSummary(timeQuery, userNames),
    hostDetectionSummary(timeQuery, hostNames),
  ]);
  // Prefer entity-risk for score (live max is often the flat weak-signal cap).
  userHits = userHits
    .map((u) => {
      const live = userSignalMap.get(u.entity_value);
      if (!live?.signals?.length) return null;
      const score = preferEntityRiskScore(u.risk_score, live.score);
      return {
        ...u,
        risk_score: score,
        risk_level: displayRiskLevel(score, u.risk_level || live.level),
        detection_count: Math.max(Number(u.detection_count) || 0, live.signals.length),
        detectors_triggered: live.signals,
      };
    })
    .filter(Boolean)
    .sort((a, b) => (Number(b.risk_score) || 0) - (Number(a.risk_score) || 0))
    .slice(0, 10);
  // Rank/display score = entity-risk, but only keep hosts with live detections in-window.
  hostHits = hostHits
    .map((h) => {
      const sig = hostSignalMap.get(h.entity_value);
      if (!sig?.signals?.length) return null;
      const erScore = preferEntityRiskScore(h.risk_score, sig.score);
      return {
        ...h,
        risk_score: erScore,
        risk_level: displayRiskLevel(erScore, h.risk_level || sig.level),
        detection_count: Math.max(Number(h.detection_count) || 0, sig.signals.length),
        detectors_triggered: sig.signals,
        _erScore: erScore,
        _signals: sig.signals,
      };
    })
    .filter(Boolean)
    .sort((a, b) => (b._erScore || 0) - (a._erScore || 0))
    .slice(0, 10);
  const ipNames = ipHits.map((i) => i.entity_value).filter(Boolean);
  const ipSignalMap = ipNames.length ? await hostDetectionSummary(timeQuery, ipNames) : new Map();
  // Same stale-risk guard as users/hosts.
  const liveIpHits = ipHits
    .map((row) => {
      const live = ipSignalMap.get(row.entity_value);
      if (!live?.signals?.length) return null;
      const score = preferEntityRiskScore(row.risk_score, live.score);
      return {
        ...row,
        risk_score: score,
        risk_level: displayRiskLevel(score, row.risk_level || live.level),
        detection_count: Math.max(Number(row.detection_count) || 0, live.signals.length),
        detectors_triggered: live.signals,
      };
    })
    .filter(Boolean)
    .sort((a, b) => (Number(b.risk_score) || 0) - (Number(a.risk_score) || 0))
    .slice(0, 10);
  ipHits.length = 0;
  ipHits.push(...liveIpHits);
  const [userMeta, userWhy, hostMeta, userIncidents, hostIncidents, ipIncidents] = await Promise.all([
    userNames.length
      ? safe(
          "userDept",
          () =>
            os.search(os.INDICES.features, {
              size: 0,
              query: { bool: { must: [timeQuery, { terms: { "user.name": userNames } }] } },
              aggs: {
                users: {
                  terms: { field: "user.name", size: userNames.length },
                  aggs: { dept: { terms: { field: "user.department", size: 1 } } },
                },
              },
            }),
          emptySearch
        )
      : emptySearch,
    userNames.length
      ? safe(
          "userWhy",
          () =>
            os.search(os.INDICES.detections, {
              size: 0,
              query: { bool: { must: [timeQuery, terms(df, "entity_value", userNames)] } },
              aggs: {
                users: {
                  terms: { field: df("entity_value"), size: userNames.length },
                  aggs: {
                    top: {
                      top_hits: {
                        size: 1,
                        sort: [{ score: "desc" }],
                        _source: ["reason", "detector_name", "module"],
                      },
                    },
                  },
                },
              },
            }),
          emptySearch
        )
      : emptySearch,
    hostNames.length
      ? safe(
          "hostIp",
          () =>
            os.search(os.INDICES.features, {
              size: 0,
              query: { bool: { must: [timeQuery, { terms: { "host.name": hostNames } }] } },
              aggs: {
                hosts: {
                  terms: { field: "host.name", size: hostNames.length },
                  aggs: {
                    ip: { terms: { field: "host.ip", size: 1 } },
                    src: { terms: { field: "source.ip", size: 1 } },
                  },
                },
              },
            }),
          emptySearch
        )
      : emptySearch,
    userNames.length
      ? safe(
          "userIncidents",
          () =>
            os.search(os.INDICES.incidents, {
              size: 20,
              query: {
                bool: {
                  must: [timeQuery, term(inf, "entity_type", "user"), terms(inf, "entity_value", userNames)],
                },
              },
              sort: [{ calculated_score: "desc" }, { incident_score: "desc" }],
              _source: ["entity_value", "title", "severity", "status", "calculated_score", "incident_score"],
            }),
          emptySearch
        )
      : emptySearch,
    hostNames.length
      ? safe(
          "hostIncidents",
          () =>
            os.search(os.INDICES.incidents, {
              size: 20,
              query: {
                bool: {
                  must: [timeQuery, terms(inf, "entity_value", hostNames)],
                },
              },
              sort: [{ incident_score: "desc" }],
              _source: ["entity_value", "title", "severity", "status", "modules"],
            }),
          emptySearch
        )
      : emptySearch,
    ipNames.length
      ? safe(
          "ipIncidents",
          () =>
            os.search(os.INDICES.incidents, {
              size: 20,
              query: {
                bool: {
                  must: [timeQuery, terms(inf, "entity_value", ipNames)],
                },
              },
              sort: [{ calculated_score: "desc" }, { incident_score: "desc" }],
              _source: ["entity_value", "title", "severity", "status", "modules"],
            }),
          emptySearch
        )
      : emptySearch,
  ]);
  const deptMap = {};
  for (const b of userMeta?.aggregations?.users?.buckets || []) {
    const dept = b.dept?.buckets?.[0]?.key;
    if (dept) deptMap[b.key] = dept;
  }
  const reasonMap = {};
  for (const b of userWhy?.aggregations?.users?.buckets || []) {
    const hit = b.top?.hits?.hits?.[0]?._source;
    if (hit) reasonMap[b.key] = explainHowFired(hit).lines[0] || hit.reason;
  }
  const ipMap = {};
  for (const b of hostMeta?.aggregations?.hosts?.buckets || []) {
    const ip = b.ip?.buckets?.[0]?.key || b.src?.buckets?.[0]?.key;
    if (ip) ipMap[b.key] = ip;
  }
  for (const h of hostHits) {
    if (h._host_ip && !ipMap[h.entity_value]) ipMap[h.entity_value] = h._host_ip;
  }
  const userIncMap = {};
  for (const inc of os.sourceHits(userIncidents)) {
    if (inc.entity_value && !userIncMap[inc.entity_value]) userIncMap[inc.entity_value] = inc;
  }
  const hostIncMap = {};
  for (const inc of os.sourceHits(hostIncidents)) {
    if (inc.entity_value && !hostIncMap[inc.entity_value]) hostIncMap[inc.entity_value] = inc;
  }
  const ipIncMap = {};
  for (const inc of os.sourceHits(ipIncidents)) {
    if (inc.entity_value && !ipIncMap[inc.entity_value]) ipIncMap[inc.entity_value] = inc;
  }

  const incidentDaily = (incidentTrend.aggregations?.daily?.buckets || []).map((b) => ({
    date: b.key_as_string || b.key,
    count: bucketCount(b),
  }));

  const heatBuckets = heatmap.aggregations?.hours?.buckets || [];
  const heat = Array.from({ length: 7 }, () => Array(24).fill(0));
  const istDayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const istFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "2-digit",
    hourCycle: "h23",
    hour12: false,
  });
  for (const b of heatBuckets) {
    const parts = Object.fromEntries(
      istFmt
        .formatToParts(new Date(b.key))
        .filter((p) => p.type !== "literal")
        .map((p) => [p.type, p.value])
    );
    const day = istDayMap[parts.weekday];
    let hour = Number(parts.hour);
    if (hour === 24) hour = 0;
    if (day == null || !Number.isFinite(hour) || hour < 0 || hour > 23) continue;
    heat[day][hour] += bucketCount(b);
  }

  return {
    range,
    generatedAt: new Date().toISOString(),
    header: {
      threatLevel: threatLevelFrom(openCritical, openHigh, openIncidents),
      threatLabels: ["Low", "Guarded", "Elevated", "High", "Severe"],
      activeIncidents: openIncidents,
      openHighIncidents: openHigh,
      openMediumIncidents: openMedium,
      openCriticalIncidents: openCritical,
      openAlerts,
      monitoredEntities,
      systemHealth,
      ingestLagSec: ageSec == null ? null : Math.round(ageSec),
      eps,
      sensors,
      lastSync: lastTs || null,
    },
    kpis,
    panels: {
      threatTrend: {
        critical: sparkFromHistogram(riskWin.aggregations?.critical?.timeline),
        incidents: (highIncTrend.aggregations?.timeline?.buckets || []).map((b) => bucketCount(b)),
        incidentChart: (highIncTrend.aggregations?.timeline?.buckets || []).map((b) => ({
          t: b.key,
          high: bucketCount(b.high),
          medium: bucketCount(b.medium),
          critical: bucketCount(b.critical),
          total: bucketCount(b),
        })),
        events: sparkFromHistogram(featureTrend.aggregations?.timeline),
        totalEvents: featureCount,
        criticalAlerts: bucketCount(riskWin.aggregations?.critical),
        criticalIncidents: openCritical,
        highIncidents: openHigh,
        mediumIncidents: openMedium,
        byType: {
          user: userIncidentsList.length,
          source_ip: ipIncidentsList.length,
          host: hostIncidentsList.length,
          process: processIncidentsList.length,
        },
        userIncidents: userIncidentsList,
        ipIncidents: ipIncidentsList.slice(0, 40),
        hostIncidents: hostIncidentsList,
        processIncidents: processIncidentsList,
        topIncidents: allIncidents.slice(0, 5),
      },
      topRiskyUsers: userHits.map((u) => {
        const inc = userIncMap[u.entity_value];
        const incScore = inc ? incidentScore(inc.calculated_score ?? inc.incident_score) : null;
        const score = Math.round((Number(u.risk_score) || 0) * 10) / 10;
        return {
          name: u.entity_value,
          score,
          level: displayRiskLevel(score, u.risk_level),
          department: deptMap[u.entity_value] || "",
          anomalies: Number(u.detection_count) || 0,
          why: whyFromDetectors(u.modules, u.detectors_triggered, reasonMap[u.entity_value] || u.entity_class),
          incident: inc ? `${inc.severity || ""} ${incScore ?? ""}`.trim() : "",
          trend: null,
          modules: u.modules || [],
        };
      }),
      topHosts: hostHits
        .map((h) => {
        const inc = hostIncMap[h.entity_value];
        const signals = h._signals?.length ? h._signals : (h.detectors_triggered || []).slice(0, 5);
        const score = Math.round((Number(h._erScore ?? h.risk_score) || 0) * 10) / 10;
        const level = displayRiskLevel(score, h.risk_level);
        return {
          hostname: h.entity_value,
          ip: ipMap[h.entity_value] || h._host_ip || "",
          threats: Number(h.detection_count) || 0,
          detMax: null,
          entityRisk: score,
          level,
          signals,
          why: signals.length ? signals.join(", ") : whyFromDetectors(h.modules, h.detectors_triggered, h.entity_class),
          incident: inc ? `${inc.severity || ""} ${inc.title || ""}`.trim() : "",
          category: h.entity_class || "",
          score,
          modules: h.modules || [],
        };
      })
        .filter((h) => h.score > 0)
        .slice(0, 10),
      topRiskyIps: ipHits.map((row) => {
        const inc = ipIncMap[row.entity_value];
        const score = Math.round((Number(row.risk_score) || 0) * 10) / 10;
        const kind = String(row.entity_type || "").replace(/_/g, " ");
        return {
          ip: row.entity_value,
          score,
          level: displayRiskLevel(score, row.risk_level),
          threats: Number(row.detection_count) || 0,
          detMax: null,
          why: whyFromDetectors(row.modules, row.detectors_triggered, kind || row.entity_class),
          incident: inc ? `${inc.severity || ""} ${inc.title || ""}`.trim() : "",
          modules: row.modules || [],
        };
      }),
      mitre: rollupMitreFromAgg(mitre.aggregations?.techniques),
      timeline: os
        .sourceHits(timelineHits)
        .filter((e) => e.entity_value && !isJunkEntity(e.entity_value) && !isFixtureEntity(e.entity_value))
        .map((e) => {
          const score = incidentScore(e.calculated_score ?? e.incident_score);
          const mods = (e.modules || []).filter(Boolean).join(" + ");
          const status = String(e.status || "").toLowerCase() || "unknown";
          return {
            id: e.id,
            time: e.first_seen || e["@timestamp"] || e.last_seen,
            event: e.title || `${e.severity || ""} ${e.entity_type || ""}:${e.entity_value}`.trim(),
            severity: e.severity || "info",
            source: [e.entity_type, mods, score ? `score ${score}` : "", status].filter(Boolean).join(" · "),
            module: mods,
            entity_value: e.entity_value,
            reviewed: status !== "open",
            verdict: status,
            status,
          };
        }),
      incidentTrend: {
        daily: incidentDaily.map((d) => d.count),
        points: incidentDaily,
        total: incidentDaily.reduce((s, d) => s + d.count, 0),
        avg: incidentDaily.length
          ? Math.round(incidentDaily.reduce((s, d) => s + d.count, 0) / incidentDaily.length)
          : 0,
        peak: incidentDaily.reduce((m, d) => Math.max(m, d.count), 0),
      },
      alertHeatmap: heat,
    },
  };
}

function peerHighRiskCount(peers, _riskHigh) {
  return (Array.isArray(peers) ? peers : []).reduce(
    (sum, group) => sum + Math.max(0, Number(group.outlier_count) || 0),
    0
  );
}

function peerOutlierRate(peers) {
  const rows = Array.isArray(peers) ? peers : [];
  const members = rows.reduce((sum, group) => sum + Math.max(0, Number(group.member_count) || 0), 0);
  const outliers = rows.reduce((sum, group) => sum + Math.max(0, Number(group.outlier_count) || 0), 0);
  return members > 0 ? Math.round(Math.min(100, (outliers / members) * 100) * 10) / 10 : 0;
}

module.exports = {
  getDashboard,
  isFixtureEntity,
  liveIncidentQuery,
  clampPct,
  hostDetectionSummary,
  riskLevelFromScore,
  effectiveDetectionScore,
  peerHighRiskCount,
  peerOutlierRate,
};
