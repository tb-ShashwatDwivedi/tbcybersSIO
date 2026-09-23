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


module.exports = {
  PORT: Number(process.env.PORT || 4177),
  BIND: process.env.BIND || "127.0.0.1",
  OS_HOST: process.env.OS_HOST,
  OS_PORT: Number(process.env.OS_PORT || 9200),
  OS_USER: process.env.OS_USER,
  OS_PASS: process.env.OS_PASS,
  API_TOKEN: process.env.DASHBOARD_API_TOKEN,
  REVIEWER: process.env.DASHBOARD_REVIEWER || "bearer-analyst",
  SUPPRESS_TTL_SEC: Number(process.env.SUPPRESS_TTL_SEC || 3600),
  SIEM_DISCOVER_URL: String(process.env.SIEM_DISCOVER_URL || "").trim(),
};
