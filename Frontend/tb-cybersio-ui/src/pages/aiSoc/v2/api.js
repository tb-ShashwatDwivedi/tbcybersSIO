function apiBase() {
  const backend = (typeof localStorage !== "undefined" ? localStorage.getItem("BACKEND_URL") : null) || "";
  if (backend) return `${backend.replace(/\/$/, "")}/ai-soc/v2`;
  return "/ai-soc/v2";
}
function apiToken() {
  if (typeof localStorage === "undefined") return "";
  return localStorage.getItem("AI_SOC2_API_TOKEN") || "";
}
async function json(path, init) {
  const sep = path.includes("?") ? "&" : "?";
  const token = apiToken();
  const res = await fetch(`${apiBase()}${path}${sep}_=${Date.now()}`, {
    cache: "no-store",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? {
        Authorization: `Bearer ${token}`
      } : {}),
      ...(init?.headers || {})
    }
  });
  const body = await res.json();
  if (!res.ok || body.success === false) {
    throw new Error(body.message || `Request failed ${res.status}`);
  }
  return body.data;
}
export const api = {
  ingestStatus: () => json("/api/ingest/status"),
  dashboard: (range, opts) => json(`/api/dashboard?range=${range}${opts?.fresh ? "&fresh=1" : ""}`),
  alerts: (range, limit = 80) => json(`/api/alerts?range=${range}&limit=${limit}&fresh=1`),
  alertsFiltered: (range, opts = {}) => {
    const q = new URLSearchParams({
      range,
      fresh: "1",
      limit: String(opts.limit ?? 80)
    });
    if (opts.mitre) q.set("mitre", opts.mitre);
    if (opts.module) q.set("module", opts.module);
    if (opts.entity) q.set("entity", opts.entity);
    if (opts.kpiKey) q.set("kpiKey", opts.kpiKey);
    return json(`/api/alerts?${q}`);
  },
  alert: (id, range) => json(`/api/alerts/${encodeURIComponent(id)}?range=${range}`),
  peerGroups: range => json(`/api/peer-groups?range=${range}`),
  peerGroup: (id, range) => json(`/api/peer-groups/${encodeURIComponent(id)}?range=${range}`)
};