const fs = require("fs");
const path = require("path");

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 0) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[k] === undefined) process.env[k] = v;
  }
}

loadEnvFile(path.join(__dirname, "..", "..", ".env"));
loadEnvFile(path.join(__dirname, ".env"));

const { parseOpenSearchNodes } = require("../../Utils/opensearch");

function primaryOpenSearchEndpoint() {
  const raw = String(process.env.OPENSEARCH_URL || "").trim();
  const nodes = parseOpenSearchNodes(raw);
  const u = new URL(nodes[0]);
  const port = u.port ? Number(u.port) : u.protocol === "https:" ? 443 : 80;
  return {
    host: u.hostname,
    port,
    user: process.env.OPENSEARCH_USERNAME,
    pass: process.env.OPENSEARCH_PASSWORD,
  };
}

const osEp = primaryOpenSearchEndpoint();

module.exports = {
  PORT: Number(process.env.PORT || 4177),
  OS_HOST: osEp.host,
  OS_PORT: osEp.port,
  OS_USER: osEp.user,
  OS_PASS: osEp.pass,
  REVIEWER: process.env.DASHBOARD_REVIEWER || "bearer-analyst",
  SUPPRESS_TTL_SEC: Number(process.env.SUPPRESS_TTL_SEC || 3600),
  SIEM_DISCOVER_URL: String(process.env.SIEM_DISCOVER_URL || "").trim(),
};
