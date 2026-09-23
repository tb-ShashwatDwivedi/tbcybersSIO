const https = require("https");
const { OS_HOST, OS_PORT, OS_USER, OS_PASS } = require("./config");

const agent = new https.Agent({
  keepAlive: true,
  maxSockets: 32,
  rejectUnauthorized: false,
});

const INDICES = {
  detections: "tbsiem-detections-v8",
  risk: "tbsiem-risk-v8",
  entityRisk: "tbsiem-entity-risk-v8",
  incidents: "tbsiem-incidents-v8",
  baselines: "tbsiem-baselines-v8",
  peerGroups: "tbsiem-peer-groups-v8",
  features: "tbsiem-features-v8",
  policies: "tbsiem-policies-v8",
  tiFeeds: "tbsiem-ti-feeds-v8",
  adProviders: "tbsiem-ad-providers-v8",
  adUsers: "tbsiem-ad-users-v8",
  reviews: "tbsiem-analyst-reviews-v8",
  suppressions: "tbsiem-suppressions-v8",
  modelState: "tbsiem-model-state-v8",
};

const REVIEWS_MAPPING = {
  settings: {
    number_of_shards: 1,
    number_of_replicas: 0,
    "mapping.ignore_malformed": true,
  },
  mappings: {
    properties: {
      "@timestamp": { type: "date" },
      review_id: { type: "keyword" },
      detection_id: { type: "keyword" },
      incident_id: { type: "keyword" },
      module: { type: "keyword" },
      detector_name: { type: "keyword" },
      entity_type: { type: "keyword" },
      entity_value: { type: "keyword" },
      severity: { type: "keyword" },
      score: { type: "double" },
      confidence_score: { type: "double" },
      summary: { type: "text" },
      verdict: { type: "keyword" },
      note: { type: "text" },
      suppress_entity: { type: "boolean" },
      reviewer: { type: "keyword" },
      source: { type: "keyword" },
      reviewed_at: { type: "date" },
    },
  },
};

function osRequest(method, path, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body);
    const req = https.request(
      {
        hostname: OS_HOST,
        port: OS_PORT,
        path,
        method,
        agent,
        auth: `${OS_USER}:${OS_PASS}`,
        headers: {
          "Content-Type": "application/json",
          ...(payload ? { "Content-Length": Buffer.byteLength(payload) } : {}),
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const raw = Buffer.concat(chunks).toString("utf8");
          let parsed = {};
          if (raw) {
            try {
              parsed = JSON.parse(raw);
            } catch {
              return reject(new Error(`OpenSearch non-JSON ${res.statusCode}: ${raw.slice(0, 200)}`));
            }
          }
          if (res.statusCode >= 400) {
            const msg = parsed.error?.reason || parsed.error?.type || raw.slice(0, 300);
            const err = new Error(`OpenSearch ${res.statusCode} ${method} ${path}: ${msg}`);
            err.statusCode = res.statusCode;
            err.body = parsed;
            return reject(err);
          }
          resolve(parsed);
        });
      }
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function search(index, body) {
  return osRequest("POST", `/${index}/_search`, body);
}

async function count(index, body) {
  return osRequest("POST", `/${index}/_count`, body || { query: { match_all: {} } });
}

async function getDoc(index, id) {
  try {
    return await osRequest("GET", `/${index}/_doc/${encodeURIComponent(id)}`);
  } catch (err) {
    if (err.statusCode === 404) return null;
    throw err;
  }
}

function refreshQuery(refresh) {
  if (refresh === false || refresh === "") return "";
  if (refresh === true) return "?refresh=wait_for";
  return `?refresh=${refresh}`;
}

async function indexDoc(index, id, doc, refresh = "wait_for") {
  return osRequest("PUT", `/${index}/_doc/${encodeURIComponent(id)}${refreshQuery(refresh)}`, doc);
}

async function updateDoc(index, id, doc, refresh = "wait_for") {
  return osRequest("POST", `/${index}/_update/${encodeURIComponent(id)}${refreshQuery(refresh)}`, { doc });
}

/** Remove fields so engines re-process stale scored rows (e.g. after analyst dampen feedback). */
async function removeDocFields(index, id, fields, refresh = "wait_for") {
  const names = (fields || []).filter(Boolean);
  if (!names.length) return null;
  const stmts = names.map((f) => `ctx._source.remove('${String(f).replace(/'/g, "\\'")}')`);
  return osRequest("POST", `/${index}/_update/${encodeURIComponent(id)}${refreshQuery(refresh)}`, {
    script: { source: stmts.join("; "), lang: "painless" },
  });
}

async function deleteDoc(index, id, refresh = "wait_for") {
  return osRequest("DELETE", `/${index}/_doc/${encodeURIComponent(id)}${refreshQuery(refresh)}`);
}

async function clusterHealth() {
  return osRequest("GET", "/_cluster/health");
}

async function indexExists(name) {
  try {
    await osRequest("GET", `/${name}`);
    return true;
  } catch (err) {
    if (err.statusCode === 404) return false;
    throw err;
  }
}

async function healthSnapshot() {
  const cluster = await clusterHealth();
  const indices = {};
  let missing = 0;
  for (const [key, name] of Object.entries(INDICES)) {
    try {
      indices[key] = (await indexExists(name)) ? "ok" : "missing";
    } catch (err) {
      indices[key] = `error:${err.statusCode || err.message}`;
    }
    if (indices[key] !== "ok") missing += 1;
  }
  return {
    cluster: cluster.status || "unknown",
    clusterName: cluster.cluster_name || "",
    indices,
    missing,
  };
}

async function ensureReviewsIndex() {
  try {
    await osRequest("GET", `/${INDICES.reviews}`);
    return { created: false };
  } catch (err) {
    if (err.statusCode !== 404) throw err;
  }
  await osRequest("PUT", `/${INDICES.reviews}`, REVIEWS_MAPPING);
  return { created: true };
}

const TI_FEEDS_MAPPING = {
  settings: {
    number_of_shards: 1,
    number_of_replicas: 0,
    "mapping.ignore_malformed": true,
  },
  mappings: {
    properties: {
      "@timestamp": { type: "date" },
      feed_id: { type: "keyword" },
      name: { type: "keyword" },
      platform: { type: "keyword" },
      url: { type: "keyword" },
      api_key: { type: "keyword" },
      enabled: { type: "boolean" },
      verify_ssl: { type: "boolean" },
      sync_state: { type: "keyword" },
      sync_progress: { type: "integer" },
      last_sync_at: { type: "date" },
      last_sync_status: { type: "keyword" },
      last_sync_message: { type: "text" },
      last_sync_fetched: { type: "integer" },
      last_sync_synced: { type: "integer" },
      last_sync_skipped: { type: "integer" },
      created_at: { type: "date" },
      updated_at: { type: "date" },
    },
  },
};

async function ensureTiFeedsIndex() {
  try {
    await osRequest("GET", `/${INDICES.tiFeeds}`);
    return { created: false };
  } catch (err) {
    if (err.statusCode !== 404) throw err;
  }
  await osRequest("PUT", `/${INDICES.tiFeeds}`, TI_FEEDS_MAPPING);
  return { created: true };
}

const AD_PROVIDERS_MAPPING = {
  settings: {
    number_of_shards: 1,
    number_of_replicas: 0,
    "mapping.ignore_malformed": true,
  },
  mappings: {
    properties: {
      "@timestamp": { type: "date" },
      provider_id: { type: "keyword" },
      name: { type: "keyword" },
      url: { type: "keyword" },
      bind_dn: { type: "keyword" },
      bind_password: { type: "keyword" },
      search_base: { type: "keyword" },
      user_filter: { type: "keyword" },
      email_domain: { type: "keyword" },
      tls_validate: { type: "boolean" },
      enabled: { type: "boolean" },
      sync_interval_sec: { type: "integer" },
      sync_state: { type: "keyword" },
      sync_progress: { type: "integer" },
      last_sync_at: { type: "date" },
      last_sync_status: { type: "keyword" },
      last_sync_message: { type: "text" },
      last_sync_searched: { type: "integer" },
      last_sync_indexed: { type: "integer" },
      last_sync_disabled: { type: "integer" },
      last_sync_deleted: { type: "integer" },
      created_at: { type: "date" },
      updated_at: { type: "date" },
    },
  },
};

async function ensureAdProvidersIndex() {
  try {
    await osRequest("GET", `/${INDICES.adProviders}`);
    return { created: false };
  } catch (err) {
    if (err.statusCode !== 404) throw err;
  }
  await osRequest("PUT", `/${INDICES.adProviders}`, AD_PROVIDERS_MAPPING);
  return { created: true };
}

function hitsTotal(resp) {
  const t = resp?.hits?.total;
  if (typeof t === "object" && t !== null) return Number(t.value) || 0;
  return Number(t) || 0;
}

function sourceHits(resp) {
  return (resp?.hits?.hits || []).map((h) => ({
    id: h._id,
    ...(h._source || {}),
  }));
}

module.exports = {
  INDICES,
  osRequest,
  search,
  count,
  getDoc,
  indexDoc,
  updateDoc,
  removeDocFields,
  deleteDoc,
  ensureReviewsIndex,
  ensureTiFeedsIndex,
  ensureAdProvidersIndex,
  healthSnapshot,
  hitsTotal,
  sourceHits,
};
