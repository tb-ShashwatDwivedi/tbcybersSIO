/** Standalone dev entry — read-only OpenSearch dashboard API. */
const express = require("express");
const cors = require("cors");
const { PORT, BIND } = require("./config");
const router = require("./router");

function requireEnv(keys) {
  const missing = keys.filter((k) => !String(process.env[k] || "").trim());
  if (missing.length) {
    console.error(
      `FATAL: ${missing.join(", ")} not set. Refusing to start (no hardcoded secrets / open API).`
    );
    process.exit(1);
  }
}

requireEnv(["OS_HOST", "OS_USER", "OS_PASS", "DASHBOARD_API_TOKEN"]);

const app = express();

app.use(express.json({ limit: "1mb" }));
app.use("/ai-soc/v2", router);

app.listen(PORT, BIND, () => {
  console.log(`AI SOC dashboard API (read-only) http://${BIND}:${PORT}`);
});
