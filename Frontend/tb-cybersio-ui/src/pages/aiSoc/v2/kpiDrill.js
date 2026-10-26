/** Map API security KPI drill payloads to UI entity rows. */
export function mapDrillUsers(users) {
  return (users || []).map((u, i) => ({
    id: u.name || `u${i}`,
    name: u.name,
    score: Math.round((Number(u.score) || 0) * 10) / 10,
    riskLevel: u.level || undefined,
    department: "—",
    reason: u.ip
      ? `IP ${u.ip} · ${u.modules?.length ? `${u.level || "elevated"} · ${u.modules.join(", ")}` : "Elevated risk"}`
      : u.modules?.length
        ? `${u.level || "elevated"} · ${u.modules.join(", ")}`
        : "Elevated risk",
    status: u.level === "high" || u.level === "critical" || u.score >= 70 ? "outlier" : "normal",
  }));
}

export function mapDrillHosts(hosts) {
  return (hosts || []).map((h, i) => ({
    id: h.name || `h${i}`,
    name: h.name,
    hostname: h.name,
    score: Math.round((Number(h.score) || 0) * 10) / 10,
    riskLevel: h.level || undefined,
    reason: h.ip ? `IP ${h.ip} · ${h.reason || "Elevated risk"}` : h.reason || "Elevated risk",
    status: "outlier",
  }));
}

export function mapDrillIps(ips) {
  return (ips || []).map((row, i) => ({
    id: row.name || `ip${i}`,
    name: row.name,
    ip: row.name,
    score: Math.round((Number(row.score) || 0) * 100) / 100,
    reason: row.reason || "Elevated IP risk",
    status: "outlier",
  }));
}
