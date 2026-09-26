const { lookupPublicIp } = require("./geoip");

function isPrivateIp(ip) {
  const v = String(ip || "").replace(/^sip:/, "").trim();
  if (!v) return true;
  if (v === "0.0.0.0" || v === "127.0.0.1" || v === "::1" || v === "255.255.255.255") return true;
  const m = v.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return true;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (a === 10 || a === 127) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 169 && b === 254) return true;
  return false;
}

function worstSeverity(a, b) {
  const rank = { critical: 4, high: 3, medium: 2, low: 1, info: 0, informational: 0, unknown: -1 };
  const left = a || "unknown";
  const right = b || "unknown";
  return (rank[left] ?? -1) >= (rank[right] ?? -1) ? left : right;
}

function buildGeoThreats(ipStats, countryStats = [], cityStats = []) {
  const internal = {
    city: "Internal network",
    country: "from OpenSearch private IPs",
    lat: null,
    lng: null,
    count: 0,
    severity: "unknown",
    internal: true,
  };
  const externals = [];

  for (const row of ipStats) {
    const ip = String(row.ip || "").replace(/^sip:/, "");
    if (!ip || ip === "0.0.0.0" || ip === "127.0.0.1") continue;
    if (isPrivateIp(ip)) {
      internal.count += Number(row.count) || 0;
      internal.severity = worstSeverity(internal.severity, row.severity);
    } else {
      const hit = lookupPublicIp(ip);
      externals.push({
        city: hit?.city || hit?.country || ip,
        country: hit?.country || "public IP in OpenSearch",
        lat: hit ? hit.lat : null,
        lng: hit ? hit.lon : null,
        count: Number(row.count) || 0,
        severity: row.severity || "unknown",
        internal: false,
      });
    }
  }

  const mergedExt = [];
  const byCoord = new Map();
  for (const row of externals) {
    if (row.lat == null || row.lng == null) {
      mergedExt.push(row);
      continue;
    }
    const key = `${Number(row.lat).toFixed(2)},${Number(row.lng).toFixed(2)}`;
    const prev = byCoord.get(key);
    if (!prev) {
      byCoord.set(key, { ...row });
    } else {
      prev.count += row.count;
      prev.severity = worstSeverity(prev.severity, row.severity);
      if (row.city && prev.city === prev.country) prev.city = row.city;
    }
  }
  mergedExt.unshift(...byCoord.values());
  externals.length = 0;
  externals.push(...mergedExt);

  const mapped = (cityStats || [])
    .filter((c) => Number.isFinite(Number(c.lat)) && Number.isFinite(Number(c.lon)))
    .map((c) => ({
      city: c.key && c.key !== "unknown" ? c.key : c.country || "unknown",
      country: c.country || "",
      lat: Number(c.lat),
      lng: Number(c.lon),
      count: Number(c.doc_count) || 0,
      severity: "high",
      internal: false,
    }))
    .sort((a, b) => b.count - a.count);

  const countries = (countryStats || [])
    .filter((c) => c.key && c.doc_count)
    .map((c) => ({
      city: c.key,
      country: "geo.country",
      lat: null,
      lng: null,
      count: c.doc_count,
      severity: "unknown",
      internal: false,
    }));

  const threats = [];
  if (internal.count > 0) threats.push(internal);
  threats.push(...mapped);
  if (!mapped.length) threats.push(...countries.sort((a, b) => b.count - a.count));
  threats.push(...externals.sort((a, b) => b.count - a.count).slice(0, 12));
  return threats;
}

module.exports = { isPrivateIp, buildGeoThreats, worstSeverity };
