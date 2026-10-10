const { INDICES, getDoc, indexDoc } = require('./os');

const DOC_ID = 'aisoc-eps-peak';
let peak = { eps: 0, at: null };
let loaded = false;

async function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  try {
    const hit = await getDoc(INDICES.modelState, DOC_ID);
    if (hit?._source) {
      peak.eps = Number(hit._source.peak_eps) || 0;
      peak.at = hit._source.peak_at || null;
    }
  } catch (err) {
    console.error('[eps-peak] load', err.message);
  }
}

/** Persist all-time peak in model-state index when live EPS exceeds stored value. */
async function noteEpsSample(liveEps) {
  const eps = Number(liveEps) || 0;
  await ensureLoaded();
  if (eps <= peak.eps) {
    return { peakEps: peak.eps, peakAt: peak.at };
  }
  const at = new Date().toISOString();
  peak = { eps, at };
  try {
    await indexDoc(
      INDICES.modelState,
      DOC_ID,
      { peak_eps: eps, peak_at: at, '@timestamp': at, kind: 'aisoc_eps_peak' },
      false
    );
  } catch (err) {
    console.error('[eps-peak] save', err.message);
  }
  return { peakEps: peak.eps, peakAt: peak.at };
}

module.exports = { noteEpsSample };
