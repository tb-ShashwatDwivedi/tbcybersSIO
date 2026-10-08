/** Standalone dev entry — read-only OpenSearch dashboard API. */
const express = require("express");
const cors = require("cors");
const { PORT } = require("./config");
const BIND = "127.0.0.1";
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

const { NG_SIEM_INDEX_ENV_KEYS } = require("./indices");

requireEnv(["OPENSEARCH_URL", "OPENSEARCH_USERNAME", "OPENSEARCH_PASSWORD", ...NG_SIEM_INDEX_ENV_KEYS]);

const app = express();

app.use(express.json({ limit: "1mb" }));
app.use("/ai-soc/v2", router);

app.listen(PORT, BIND, () => {
  console.log(`AI SOC dashboard API (read-only) http://${BIND}:${PORT}`);
});
