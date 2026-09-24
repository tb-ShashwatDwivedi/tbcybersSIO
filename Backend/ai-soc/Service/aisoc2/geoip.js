const fs = require("fs");

const GEOIP_DB =
  process.env.AISOC_GEOIP_DB ||
  process.env.NGSIEM_GEOIP_DB ||
  process.env.NG_SIEM_GEOIP_DB ||
  "/usr/share/opensearch/modules/ingest-geoip/GeoLite2-City.mmdb";

let reader = null;

function skipLookup(ip) {
  const v = String(ip || "").replace(/^sip:/, "").trim();
  if (!v) return true;
  const m = v.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return true;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (a === 10 || a === 127 || a === 0 || a === 255) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 169 && b === 254) return true;
  return false;
}

async function initGeoip() {
  if (!fs.existsSync(GEOIP_DB)) {
    console.warn(`[geoip] db missing ${GEOIP_DB}`);
    return { ok: false, path: GEOIP_DB };
  }
  try {
    const maxmind = require("maxmind");
    reader = await maxmind.open(GEOIP_DB);
    console.log(`[geoip] opened ${GEOIP_DB}`);
    return { ok: true, path: GEOIP_DB };
  } catch (err) {
    console.warn(`[geoip] init failed: ${err.message}`);
    reader = null;
    return { ok: false, path: GEOIP_DB, error: err.message };
  }
}

function lookupPublicIp(ip) {
  const key = String(ip || "").replace(/^sip:/, "").trim();
  if (!reader || skipLookup(key)) return null;
  const rec = reader.get(key);
  const loc = rec?.location;
  if (loc?.latitude == null || loc?.longitude == null) return null;
  return {
    city: rec.city?.names?.en || "",
    country: rec.country?.names?.en || rec.country?.iso_code || "",
    lat: loc.latitude,
    lon: loc.longitude,
  };
}

module.exports = { initGeoip, lookupPublicIp, GEOIP_DB };
