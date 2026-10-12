const { getDoc, indexDoc, osRequest } = require('./os');

const EPS_INDEX = 'eps';
const DOC_ID = 'peak';
const FLUSH_MS = 60_000;

const EPS_INDEX_BODY = {
  settings: {
    number_of_shards: 1,
    number_of_replicas: 0,
    'mapping.ignore_malformed': true,
  },
  mappings: {
    dynamic: false,
    properties: {
      '@timestamp': { type: 'date' },
      kind: { type: 'keyword' },
      peak_eps: { type: 'long' },
      peak_at: { type: 'date' },
    },
  },
};

let allTime = { eps: 0, at: null };
let windowMax = 0;
let windowMaxAt = null;
let flushTimer = null;
let booted = false;

async function ensureEpsIndex() {
  try {
    await osRequest('GET', `/${EPS_INDEX}`);
    return false;
  } catch (err) {
    if (err.statusCode !== 404) throw err;
  }
  await osRequest('PUT', `/${EPS_INDEX}`, EPS_INDEX_BODY);
  console.log(`[eps-peak] created index ${EPS_INDEX} (replicas=0)`);
  return true;
}

async function loadPeakFromIndex() {
  const hit = await getDoc(EPS_INDEX, DOC_ID);
  if (!hit?._source) return;
  allTime.eps = Number(hit._source.peak_eps) || 0;
  allTime.at = hit._source.peak_at || null;
}

async function flushWindowToIndex() {
  if (windowMax <= 0) return;
  const batchMax = windowMax;
  const batchAt = windowMaxAt;
  windowMax = 0;
  windowMaxAt = null;
  if (batchMax <= allTime.eps) return;
  allTime = { eps: batchMax, at: batchAt };
  const at = batchAt || new Date().toISOString();
  try {
    await indexDoc(
      EPS_INDEX,
      DOC_ID,
      { peak_eps: batchMax, peak_at: at, '@timestamp': at, kind: 'aisoc_eps_peak' },
      false
    );
  } catch (err) {
    console.error('[eps-peak] flush', err.message);
  }
}

/** Create `eps` index if missing, load peak, start 1m flush timer. Call once on app start. */
async function bootEpsPeak() {
  if (booted) return;
  await ensureEpsIndex();
  await loadPeakFromIndex();
  if (!flushTimer) {
    flushTimer = setInterval(() => {
      flushWindowToIndex().catch((err) => console.error('[eps-peak] flush', err.message));
    }, FLUSH_MS);
    flushTimer.unref?.();
  }
  booted = true;
}

/** Track 1m window max in memory; OpenSearch write at most once per minute. */
async function noteEpsSample(liveEps) {
  if (!booted) await bootEpsPeak();
  const eps = Math.round(Number(liveEps) || 0);
  const at = new Date().toISOString();
  if (eps > windowMax) {
    windowMax = eps;
    windowMaxAt = at;
  }
  const peakEps = Math.max(allTime.eps, windowMax);
  let peakAt = allTime.at;
  if (windowMax >= allTime.eps && windowMax > 0) peakAt = windowMaxAt;
  return { peakEps, peakAt };
}

module.exports = { bootEpsPeak, noteEpsSample, ensureEpsIndex };
