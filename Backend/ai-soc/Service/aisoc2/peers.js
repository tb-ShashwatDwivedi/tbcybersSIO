const os = require("./os");
const { isFixtureEntity } = require("./dashboard");
const { loadActiveEntitySets, hasFeatureActivity } = require("./activeEntities");
const { rangeToGte, rangeToLte, rangeFields } = require("./modules");

const LIST_SOURCE = [
  "peer_group_id",
  "group_type",
  "group_label",
  "member_count",
  "outlier_count",
  "outlier_members",
  "member_peer_scores",
  "members",
  "peer_group_risk_score",
  "peer_group_risk_level",
  "risk_drift",
  "max_z",
  "@timestamp",
];

/** Peer benchmarks the drawer shows; ordered most useful first. */
const BENCHMARK_LABELS = [
  ["event_count", "Events"],
  ["login_count", "Logins"],
  ["unique_hosts", "Distinct hosts"],
  ["unique_ips", "Distinct IPs"],
  ["unique_apps", "Distinct apps"],
  ["unique_countries", "Distinct countries"],
  ["privilege_events", "Privilege events"],
  ["after_hours_count", "Outside office hours"],
  ["bytes_total", "Bytes total"],
  ["avg_hour", "Typical activity time"],
];

const PEER_SCORE_METRICS = [
  ["avg_hour", "peer_login_time_deviation"],
  ["login_count", "peer_login_volume_deviation"],
  ["event_count", "peer_access_pattern_deviation"],
  ["bytes_total", "peer_data_transfer_deviation"],
  ["privilege_events", "peer_privilege_usage_deviation"],
  ["after_hours_count", "peer_after_hours_deviation"],
  ["unique_hosts", "peer_resource_consumption_deviation"],
  ["unique_apps", "peer_application_usage_deviation"],
];

/** Match peer_group_engine COUNT_METRICS — compare heavy tails in log space. */
const COUNT_METRICS = new Set([
  "event_count",
  "login_count",
  "unique_hosts",
  "unique_ips",
  "unique_countries",
  "unique_apps",
  "bytes_total",
  "privilege_events",
  "after_hours_count",
]);

const PEER_MIN_OUTLIER_SCORE = 55;
const PEER_DISPLAY_OUTLIER_SCORE = 30;
const PEER_MAX_Z = 25;
const PEER_MIN_COMPARE_LOGINS = Math.max(1, Number(process.env.PEER_MIN_COMPARE_LOGINS || 10));
const PEER_MIN_COMPARE_EVENTS = Math.max(
  PEER_MIN_COMPARE_LOGINS,
  Number(process.env.PEER_MIN_COMPARE_EVENTS || process.env.ACTIVE_USER_MIN_EVENTS || 10)
);

function capPeerScore(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return round1(Math.min(100, Math.max(0, n)));
}

/** Match peer_group_engine — idle users (few logins/events) are not peer outliers. */
function peerMemberEligibleForCompare(metrics) {
  const m = metrics || {};
  const logins = num(m.login_count) ?? 0;
  const events = num(m.event_count) ?? 0;
  return events >= PEER_MIN_COMPARE_EVENTS || logins >= PEER_MIN_COMPARE_LOGINS;
}

function peerLevelFromScore(score) {
  const s = Number(score) || 0;
  if (s >= 85) return "critical";
  if (s >= 70) return "high";
  if (s >= 50) return "medium";
  if (s > 0) return "low";
  return "informational";
}

/**
 * Old peer cycles wrote outlier_members without member_peer_scores (or with empty scores)
 * while keeping a high group risk — UI then showed 6 outliers at score 0 each.
 */
function reconcilePeerGroupDoc(src) {
  const engineScores =
    src.member_peer_scores && typeof src.member_peer_scores === "object"
      ? src.member_peer_scores
      : {};
  const hasMemberScores = Object.prototype.hasOwnProperty.call(src, "member_peer_scores");
  const members = cleanMembers(src.members);
  const storedOutliers = cleanMembers(src.outlier_members).filter((n) => members.includes(n));

  const scored = Object.entries(engineScores)
    .filter(([n, s]) => members.includes(n) && Number(s) >= PEER_MIN_OUTLIER_SCORE)
    .map(([n]) => n)
    .sort();

  // Pre-v2 engine rows: outlier_members set but member_peer_scores field missing entirely.
  const legacyGhostOutliers = !hasMemberScores && storedOutliers.length > 0;
  let outlierMembers = storedOutliers;
  if (legacyGhostOutliers) {
    outlierMembers = [];
  } else if (hasMemberScores) {
    if (storedOutliers.length > 0 && scored.length === 0) {
      outlierMembers = [];
    } else if (scored.length > 0) {
      outlierMembers = scored;
    } else {
      outlierMembers = [];
    }
  }

  const outlierCount = outlierMembers.length;
  const priorScore = round1(src.peer_group_risk_score) || 0;
  let score = priorScore;
  let maxZ = round1(src.max_z) || 0;
  const clearedStale =
    (legacyGhostOutliers || (hasMemberScores && storedOutliers.length > 0)) && outlierCount === 0;

  if (outlierCount === 0) {
    score = 0;
    if (clearedStale) maxZ = Math.min(maxZ, 5);
  } else if (scored.length > 0) {
    const vals = outlierMembers.map((n) => capPeerScore(engineScores[n])).filter((s) => s > 0);
    if (vals.length) {
      const maxS = Math.max(...vals);
      const avgS = vals.reduce((a, b) => a + b, 0) / vals.length;
      const density = Math.min(25, (vals.length / Math.max(members.length, 1)) * 40);
      score = round1(Math.min(100, maxS * 0.55 + avgS * 0.25 + density + Math.min(15, maxZ * 2)));
    }
  }

  const level = outlierCount > 0 ? peerLevelFromScore(score) : "informational";

  return {
    ...src,
    peer_group_risk_score: score,
    peer_group_risk_level: level,
    outlier_count: outlierCount,
    outlier_members: outlierMembers,
    max_z: maxZ,
    member_peer_scores: engineScores,
    risk_drift: clearedStale ? round1(0 - priorScore) : round1(src.risk_drift),
  };
}

/** Activity + login metrics shown in the interactive compare panel. */
const COMPARE_ACTIVITY_FIELDS = [
  ["avg_hour", "Typical activity time (IST avg)"],
  ["login_count", "Logins"],
  ["after_hours_count", "Events outside office hours (before 9 AM / from 6 PM IST)"],
  ["event_count", "Events"],
  ["privilege_events", "Privilege events"],
  ["unique_apps", "Distinct apps"],
  ["unique_hosts", "Distinct hosts"],
];

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function peerMetricTransform(field, value) {
  const n = num(value);
  const raw = n == null ? (field === "avg_hour" ? 12 : 0) : n;
  if (COUNT_METRICS.has(field)) return Math.log1p(Math.max(raw, 0));
  return raw;
}

function hourHistogram24(hist) {
  const out = Array(24).fill(0);
  if (!hist || typeof hist !== "object") return out;
  for (const [k, v] of Object.entries(hist)) {
    const h = Number(k);
    if (h >= 0 && h < 24) out[h] = Number(v) || 0;
  }
  return out;
}

function avgHourHistograms(histograms) {
  const out = Array(24).fill(0);
  const list = Array.isArray(histograms) ? histograms.filter((h) => Array.isArray(h) && h.length === 24) : [];
  if (!list.length) return out;
  for (const hist of list) {
    for (let i = 0; i < 24; i++) out[i] += Number(hist[i]) || 0;
  }
  return out.map((v) => Math.round((v / list.length) * 10) / 10);
}

function normalizeBars(values) {
  const max = Math.max(...(values || []), 1);
  return (values || []).map((v) => Math.round(((Number(v) || 0) / max) * 100));
}

/** User vs peer-group login hours + activity metrics for the drawer charts. */
function buildMemberCompare(member, peerMembers, benchmarks) {
  const peers = (peerMembers || []).filter((peer) => peer?.entity_value !== member?.entity_value);
  const userHours = hourHistogram24(member?.hour_histogram);
  const peerHours = avgHourHistograms(peers.map((peer) => hourHistogram24(peer?.hour_histogram)));
  const hasHourShape = userHours.some((v) => v > 0) || peerHours.some((v) => v > 0);

  const activities = COMPARE_ACTIVITY_FIELDS.map(([field, label]) => {
    const benchmark = peerBenchmark(member, field, benchmarks, peerMembers);
    const rawValue = num(member?.[field]) ?? (field === "avg_hour" ? 12 : 0);
    const value = peerMetricTransform(field, rawValue);
    const peerMean = num(benchmark?.mean) ?? 0;
    const peerMedian = num(benchmark?.median) ?? 0;
    const std = Math.max(num(benchmark?.std) ?? 0, Math.abs(peerMean) * 0.05, 1e-6);
    const z = round1(Math.max(-PEER_MAX_Z, Math.min(PEER_MAX_Z, (value - peerMean) / std)));
    return {
      field,
      label,
      value: round1(rawValue),
      peerMean: round1(peerMedian),
      peerMedian: round1(peerMedian),
      z,
    };
  });

  return {
    avgHour: round1(num(member?.avg_hour) ?? 12),
    peerAvgHour: round1(num(peerBenchmark(member, "avg_hour", benchmarks, peerMembers)?.mean) ?? 12),
    afterHours: round1(num(member?.after_hours_count) ?? 0),
    peerAfterHours: round1(num(peerBenchmark(member, "after_hours_count", benchmarks, peerMembers)?.mean) ?? 0),
    loginHours: {
      labels: Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0")),
      user: userHours,
      peerAvg: peerHours,
      userNorm: normalizeBars(userHours),
      peerNorm: normalizeBars(peerHours),
      available: hasHourShape,
    },
    activities,
  };
}

function round1(value) {
  const n = num(value);
  return n == null ? 0 : Math.round(n * 10) / 10;
}

function groupTypeLabel(type) {
  const t = String(type || "").toLowerCase();
  if (t === "department") return "department peers";
  if (t === "others") return "no department (context only)";
  if (t === "ml_cluster") return "ML cluster";
  return t.replace(/_/g, " ") || "peer group";
}

function cleanMembers(list) {
  return (Array.isArray(list) ? list : [])
    .map((m) => String(m || "").trim())
    .filter((m) => m && !isFixtureEntity(m));
}

function peerBenchmark(member, field, benchmarks, peerMembers) {
  const peers = (peerMembers || []).filter((peer) => peer?.entity_value !== member?.entity_value);
  if (peers.length < 2) return benchmarks?.[field];
  const rawValues = peers.map((peer) => num(peer?.[field]) ?? (field === "avg_hour" ? 12 : 0));
  const values = rawValues.map((v) => peerMetricTransform(field, v));
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const sorted = [...rawValues].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  const variance =
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(values.length - 1, 1);
  return {
    mean,
    median,
    std: Math.max(Math.sqrt(variance), Math.abs(mean) * 0.05, 1e-6),
  };
}

function calculatePeerScore(member, benchmarks, peerMembers) {
  if (!peerMemberEligibleForCompare(member)) {
    return {
      score: 0,
      level: "informational",
      detectors: [],
      deviations: [],
    };
  }
  const scores = [];
  const detectors = [];
  const zVector = [];
  const deviations = [];
  const minZ = num(member?.adaptive_profile?.min_z) ?? 2.5;

  for (const [field, detector] of PEER_SCORE_METRICS) {
    const benchmark = peerBenchmark(member, field, benchmarks, peerMembers);
    if (!benchmark) continue;
    const rawValue = num(member?.[field]) ?? (field === "avg_hour" ? 12 : 0);
    if (field === "login_count" && rawValue < PEER_MIN_COMPARE_LOGINS) continue;
    if (field === "event_count" && rawValue < PEER_MIN_COMPARE_EVENTS) continue;
    const value = peerMetricTransform(field, rawValue);
    const mean = num(benchmark.mean) ?? 0;
    const median = num(benchmark.median) ?? 0;
    const std = Math.max(num(benchmark.std) ?? 0, Math.abs(mean) * 0.05, 1e-6);
    const signedZ = Math.max(-PEER_MAX_Z, Math.min(PEER_MAX_Z, (value - mean) / std));
    const z = Math.abs(signedZ);
    zVector.push([field, signedZ]);
    if (z >= 1) {
      deviations.push({
        field,
        detector,
        value: rawValue,
        peerMean: median,
        peerMedian: median,
        z: round1(signedZ),
      });
    }
    if (z >= minZ) {
      scores.push(Math.min(100, z * 22));
      detectors.push(detector);
    }
  }

  const centroidFields = [
    "avg_hour",
    "login_count",
    "event_count",
    "bytes_total",
    "privilege_events",
    "after_hours_count",
    "unique_hosts",
    "unique_apps",
  ];
  const distance = Math.sqrt(
    centroidFields.reduce((sum, field) => {
      const z = zVector.find(([name]) => name === field)?.[1] || 0;
      return sum + z * z;
    }, 0)
  );
  if (distance >= 4) {
    scores.push(Math.min(100, distance * 12));
    detectors.push("peer_centroid_distance");
  }

  const score = capPeerScore(Math.max(...scores, 0));
  return {
    score,
    level: score >= 85 ? "critical" : score >= 70 ? "high" : score >= 50 ? "medium" : score >= 25 ? "low" : "informational",
    detectors: [...new Set(detectors)],
    deviations: deviations.sort((a, b) => Math.abs(b.z) - Math.abs(a.z)).slice(0, 3),
  };
}

function summarize(src) {
  const outliers = num(src.outlier_count) || 0;
  const members = num(src.member_count) || 0;
  const bits = [`${members} member${members === 1 ? "" : "s"}`];
  if (outliers > 0) bits.push(`${outliers} outlier${outliers === 1 ? "" : "s"}`);
  else bits.push("no outliers");
  const drift = num(src.risk_drift);
  if (drift) bits.push(`${drift > 0 ? "+" : ""}${round1(drift)} vs last cycle`);
  return bits.join(" · ");
}

function activePeerMembers(members, _active) {
  // Peer membership comes from peer-groups index — do not re-gate on detection volume.
  return cleanMembers(members);
}

function mapListHit(src, active) {
  const activeMembers = activePeerMembers(src.members, active);
  const activeOutliers = activePeerMembers(src.outlier_members, active).filter((name) =>
    activeMembers.includes(name)
  );
  if (activeMembers.length === 0) return null;
  const score = activeOutliers.length > 0 ? round1(src.peer_group_risk_score) : 0;
  const level =
    activeOutliers.length > 0
      ? String(src.peer_group_risk_level || "informational")
      : "informational";
  return {
    id: src.peer_group_id || src.id,
    label: src.group_label || "",
    type: src.group_type || "",
    typeLabel: groupTypeLabel(src.group_type),
    score,
    level,
    memberCount: activeMembers.length,
    outlierCount: activeOutliers.length,
    drift: round1(src.risk_drift),
    maxZ: activeOutliers.length > 0 ? round1(src.max_z) : 0,
    updatedAt: src["@timestamp"] || null,
    why: summarize({
      ...src,
      member_count: activeMembers.length,
      outlier_count: activeOutliers.length,
      peer_group_risk_score: score,
    }),
  };
}

const { parsePagination } = require("../../Utils/pagination");

async function listPeerGroups({ limit = 50, page = 1, range = "24h" } = {}) {
  const { limit: size, from: skip } = parsePagination({ page, limit });
  const active = await loadActiveEntitySets(range);
  const resp = await os.search(os.INDICES.peerGroups, {
    from: skip,
    size,
    track_total_hits: true,
    query: { match_all: {} },
    sort: [{ peer_group_risk_score: "desc" }, { outlier_count: "desc" }],
    _source: LIST_SOURCE,
  });
  const groups = os
    .sourceHits(resp)
    .map((src) => mapListHit(reconcilePeerGroupDoc(src), active))
    .filter(Boolean);
  const totalGroups = os.hitsTotal(resp);
  return {
    total: totalGroups,
    scored: groups.filter((g) => g.score > 0).length,
    members: groups.reduce((s, g) => s + g.memberCount, 0),
    outliers: groups.reduce((s, g) => s + g.outlierCount, 0),
    ...rangeFields(range),
    groups,
  };
}

/** Max peer_module detection score per user in the dashboard window. */
async function peerDetectionScores(members, range = "24h") {
  if (!members.length) return new Map();
  const gte = rangeToGte(range);
  const lte = rangeToLte(range);
  try {
    const resp = await os.search(os.INDICES.detections, {
      size: Math.min(members.length * 8, 200),
      query: {
        bool: {
          must: [
            { range: { "@timestamp": { gte, lte } } },
            { term: { module: "peer_group_analysis" } },
            { terms: { entity_value: members } },
          ],
        },
      },
      sort: [{ risk_score: "desc" }],
      _source: ["entity_value", "score", "risk_score"],
    });
    const map = new Map();
    for (const hit of resp.hits?.hits || []) {
      const src = hit._source || {};
      const user = src.entity_value;
      if (!user || map.has(user)) continue;
      map.set(user, capPeerScore(src.risk_score ?? src.score));
    }
    return map;
  } catch {
    return new Map();
  }
}

function riskLevelFromScore(score) {
  const s = Number(score) || 0;
  if (s >= 85) return "critical";
  if (s >= 70) return "high";
  if (s >= 50) return "medium";
  if (s >= 25) return "low";
  return "informational";
}

/** Live risk per member so the drawer explains which people drive group risk. */
async function memberRiskMap(members, benchmarks, range = "24h") {
  if (!members.length) return new Map();
  try {
    const [riskResp, baselineResp, peerScores] = await Promise.all([
      os.search(os.INDICES.entityRisk, {
        size: members.length,
        query: {
          bool: {
            must: [
              { term: { entity_type: "user" } },
              { terms: { entity_value: members } },
            ],
          },
        },
        _source: ["entity_value", "risk_score", "risk_level", "detection_count", "detectors_triggered"],
      }),
      os.search(os.INDICES.baselines, {
        size: members.length,
        query: {
          bool: {
            must: [
              { term: { entity_type: "user" } },
              { term: { dimension: "behavior_profile" } },
              { terms: { entity_value: members } },
            ],
          },
        },
        _source: [
          "entity_value",
          "avg_hour",
          "login_count",
          "event_count",
          "bytes_total",
          "privilege_events",
          "after_hours_count",
          "unique_hosts",
          "unique_apps",
          "hour_histogram",
          "adaptive_profile",
        ],
      }),
      peerDetectionScores(members, range),
    ]);
    const result = new Map(os.sourceHits(riskResp).map((h) => [h.entity_value, h]));
    const baselines = os.sourceHits(baselineResp);
    for (const baseline of baselines) {
      const calculated = calculatePeerScore(baseline, benchmarks, baselines);
      const compare = buildMemberCompare(baseline, baselines, benchmarks);
      const detScore = round1(peerScores.get(baseline.entity_value) || 0);
      const baselineScore = round1(calculated.score);
      const level = calculated.level;
      const existing = result.get(baseline.entity_value);
      if (existing) {
        result.set(baseline.entity_value, {
          ...existing,
          peer_score: baselineScore,
          peer_level: level,
          peer_detectors: calculated.detectors,
          peer_deviations: calculated.deviations,
          peer_compare: compare,
          baseline_metrics: baseline,
          peer_detection_score: detScore,
        });
        continue;
      }
      result.set(baseline.entity_value, {
        entity_value: baseline.entity_value,
        risk_score: baselineScore,
        risk_level: level,
        detection_count: calculated.detectors.length,
        detectors_triggered: calculated.detectors,
        peer_deviations: calculated.deviations,
        peer_compare: compare,
        baseline_metrics: baseline,
        peer_detection_score: detScore,
        score_source: "peer_baseline",
      });
    }
    return result;
  } catch {
    return new Map();
  }
}

function buildBenchmarks(benchmarks) {
  const bench = benchmarks && typeof benchmarks === "object" ? benchmarks : {};
  return BENCHMARK_LABELS.filter(([key]) => bench[key]).map(([key, label]) => {
    const b = bench[key] || {};
    const median = num(b.median);
    const rawP95 = num(b.p95);
    const p95 =
      median != null && rawP95 != null && rawP95 > median * 10
        ? round1(median * 3)
        : rawP95;
    return {
      key,
      label,
      median,
      mean: num(b.mean_arith) ?? num(b.median),
      p95,
      std: num(b.std),
    };
  });
}

function buildTrend(history) {
  return (Array.isArray(history) ? history : [])
    .map((point) => ({
      time: point.timestamp || null,
      score: round1(point.risk_score),
      outliers: num(point.outlier_count) || 0,
      members: num(point.member_count) || 0,
      maxZ: round1(point.max_z),
    }))
    .filter((p) => p.time)
    .slice(-20);
}

function formatMetricValue(value) {
  const n = num(value);
  if (n == null) return "unknown";
  if (Math.abs(n) >= 1000) return Math.round(n).toLocaleString("en-IN");
  return String(Math.round(n * 100) / 100);
}

function metricLabel(field) {
  return BENCHMARK_LABELS.find(([key]) => key === field)?.[1] || String(field || "").replace(/_/g, " ");
}

/** Human lines: why this member differs from the peer group (login/events/etc.). */
function describePeerDeviations(member, { groupLabel = "their peer group", limit = 5 } = {}) {
  const name = String(member?.name || "This user");
  const deviations = Array.isArray(member?.deviations) ? member.deviations : [];
  const ranked = [...deviations].sort((a, b) => Math.abs(Number(b.z) || 0) - Math.abs(Number(a.z) || 0));
  const lines = [];
  for (const d of ranked.slice(0, limit)) {
    const label = metricLabel(d.field).toLowerCase();
    const z = Math.abs(Number(d.z) || 0);
    const direction = Number(d.z) >= 0 ? "higher" : "lower";
    lines.push(
      `${label}: ${formatMetricValue(d.value)} vs peer mean ${formatMetricValue(d.peerMean)}` +
        ` (median ${formatMetricValue(d.peerMedian)}) — ${z}σ ${direction} than ${groupLabel}`
    );
  }
  if (!lines.length && member?.isOutlier) {
    lines.push(`${name} is flagged as an outlier, but detailed peer metric deltas were not available in this window.`);
  }
  return lines;
}

function buildExplanation(src, outliers, trend, members = []) {
  const label = src.group_label || "this group";
  const type = groupTypeLabel(src.group_type);
  const score = round1(src.peer_group_risk_score);
  const level = String(src.peer_group_risk_level || "informational");
  const memberCount = members.length;
  const maxZ = round1(src.max_z);
  const lines = [
    `${label} is a ${type} cluster of ${memberCount} member${memberCount === 1 ? "" : "s"} built from AD department data.`,
  ];
  if (score > 0) {
    lines.push(
      `Group risk is ${score} (${level}) because ${outliers.length || "no"} member${outliers.length === 1 ? "" : "s"} drifted from what the rest of the group normally does.`
    );
    lines.push(
      "This is a group score, not a member average: it weights the strongest detector, average outlier-detector risk, outlier density, and a capped maximum-deviation bonus."
    );
  } else {
    lines.push(`Group risk is ${score} — no member scored high enough this cycle to raise a peer alert (threshold ≥55).`);
    const drifted = members.filter((m) => (Number(m.score) || 0) > 0);
    if (drifted.length) {
      lines.push(
        `${drifted.length} active member${drifted.length === 1 ? "" : "s"} show mild baseline drift in compare (scores below alert threshold).`
      );
    }
  }
  if (outliers.length) {
    lines.push(`Flagged as outliers: ${outliers.slice(0, 10).join(", ")}.`);
    const memberByName = new Map(members.map((member) => [member.name, member]));
    for (const name of outliers.slice(0, 5)) {
      const deviation = memberByName.get(name)?.deviations?.[0];
      if (!deviation) continue;
      const label = BENCHMARK_LABELS.find(([key]) => key === deviation.field)?.[1] || deviation.field;
      lines.push(
        `${name} is ${formatMetricValue(deviation.value)} ${label.toLowerCase()} vs peer mean ${formatMetricValue(
          deviation.peerMean
        )} (${Math.abs(deviation.z)} standard deviations from the peer mean).`
      );
    }
  }
  if (maxZ > 0) {
    lines.push(
      `The largest deviation measured was ${maxZ} standard deviations from the peer mean for one tracked metric.`
    );
  }
  if (String(src.group_type || "").toLowerCase() === "others") {
    lines.push("This bucket holds users with no AD department, so it is context only and does not raise peer alerts.");
  }
  const drift = round1(src.risk_drift);
  if (drift) {
    lines.push(`Risk moved ${drift > 0 ? "up" : "down"} ${Math.abs(drift)} points since the previous peer cycle.`);
  }
  if (trend.length >= 2) {
    const first = trend[0];
    const last = trend[trend.length - 1];
    lines.push(`Tracked across ${trend.length} cycles: ${first.score} → ${last.score}.`);
  }
  return lines;
}

async function getPeerGroup(groupId, { range = "24h" } = {}) {
  const id = String(groupId || "").trim();
  if (!id) {
    const err = new Error("peer group id required");
    err.statusCode = 400;
    throw err;
  }
  const active = await loadActiveEntitySets(range);
  const resp = await os.search(os.INDICES.peerGroups, {
    size: 1,
    query: {
      bool: {
        should: [{ term: { peer_group_id: id } }, { term: { _id: id } }],
        minimum_should_match: 1,
      },
    },
  });
  const raw = os.sourceHits(resp)[0];
  if (!raw) {
    const err = new Error("Peer group not found");
    err.statusCode = 404;
    throw err;
  }

  const src = reconcilePeerGroupDoc(raw);
  const memberNames = activePeerMembers(src.members, active);
  if (memberNames.length === 0) {
    const err = new Error("No members with feature logs in this time range");
    err.statusCode = 404;
    throw err;
  }
  const engineScores =
    src.member_peer_scores && typeof src.member_peer_scores === "object"
      ? src.member_peer_scores
      : {};
  const engineOutlierSet = new Set(
    cleanMembers(src.outlier_members).filter((name) => memberNames.includes(name))
  );
  const riskByMember = await memberRiskMap(memberNames, src.benchmarks, range);

  const members = memberNames
    .map((name) => {
      const risk = riskByMember.get(name);
      const activeInRange = hasFeatureActivity(name, "user", active);
      const eligible = peerMemberEligibleForCompare(risk?.baseline_metrics);
      if (!activeInRange || !eligible) return null;
      const compareMaxZ = Math.max(
        0,
        ...(risk?.peer_compare?.activities || []).map((a) => Math.abs(Number(a.z) || 0))
      );
      const deviationScore = capPeerScore(
        Math.max(
          Math.max(
            0,
            ...(risk?.peer_deviations || []).map((d) =>
              Math.min(100, Math.abs(Number(d.z) || 0) * 18)
            )
          ),
          compareMaxZ * 18
        )
      );
      let isOutlier = engineOutlierSet.has(name) && eligible;
      const detScore = isOutlier ? capPeerScore(risk?.peer_detection_score || 0) : 0;
      const engineScore = capPeerScore(engineScores[name]);
      const baselineScore = capPeerScore(risk?.peer_score ?? risk?.risk_score);
      const rawScore = Math.max(engineScore || 0, baselineScore || 0, deviationScore || 0, detScore || 0);
      const score = capPeerScore(rawScore);
      let scoreSource = "unavailable";
      if (engineScore > 0 && engineScore >= baselineScore && engineScore >= deviationScore) {
        scoreSource = "peer_engine";
      } else if (baselineScore > 0 && baselineScore >= deviationScore) {
        scoreSource = "peer_baseline";
      } else if (deviationScore > 0) {
        scoreSource = "peer_baseline";
      } else if (detScore > 0) {
        scoreSource = "peer_detection";
      }
      return {
        name,
        isOutlier,
        activeInRange: true,
        score,
        engineScore,
        calcScore: baselineScore,
        level: peerLevelFromScore(score) || risk?.peer_level || risk?.risk_level || "",
        detections: num(risk?.detection_count) || 0,
        detectors: (risk?.peer_detectors || risk?.detectors_triggered || []).slice(0, 4),
        scoreSource,
        deviations: risk?.peer_deviations || [],
        compare: risk?.peer_compare || null,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || Number(b.isOutlier) - Number(a.isOutlier) || a.name.localeCompare(b.name));

  const outlierNames = members.filter((m) => m.isOutlier).map((m) => m.name);
  const activeMemberCount = members.length;
  const trend = buildTrend(src.trend_history);
  const workflow = src.investigation_workflow || {};
  const listed = mapListHit(
    {
      ...src,
      members: memberNames,
      member_count: activeMemberCount,
      outlier_count: outlierNames.length,
      outlier_members: outlierNames,
      peer_group_risk_score: outlierNames.length > 0 ? num(src.peer_group_risk_score) : 0,
      peer_group_risk_level: outlierNames.length > 0 ? src.peer_group_risk_level : "informational",
      max_z: outlierNames.length > 0 ? src.max_z : 0,
    },
    active
  );
  if (!listed) {
    const err = new Error("No members with feature logs in this time range");
    err.statusCode = 404;
    throw err;
  }

  return {
    ...listed,
    memberCount: activeMemberCount,
    outlierCount: outlierNames.length,
    members,
    outliers: outlierNames,
    benchmarks: buildBenchmarks(src.benchmarks),
    trend,
    explanation: buildExplanation(src, outlierNames, trend, members),
    workflow: {
      steps: (workflow.steps || []).slice(0, 8),
      questions: (workflow.questions || []).slice(0, 8),
    },
    modelName: src.model_name || "",
    trainingWindowDays: num(src.training_window_days),
    index: os.INDICES.peerGroups,
    ...rangeFields(range),
    activityFilter: "feature_logs_in_range",
  };
}

module.exports = {
  calculatePeerScore,
  listPeerGroups,
  getPeerGroup,
  describePeerDeviations,
  buildMemberCompare,
  metricLabel,
  formatMetricValue,
  reconcilePeerGroupDoc,
};
