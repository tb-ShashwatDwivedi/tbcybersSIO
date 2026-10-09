// Run: node src/pages/aiSoc/v2/aisocError.check.mjs
import assert from "node:assert/strict";
import { build } from "esbuild";

const out = await build({
  entryPoints: [new URL("./api.js", import.meta.url).pathname],
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
  logLevel: "silent",
  plugins: [{
    name: "stub-fetch",
    setup(b) {
      b.onResolve({ filter: /fetchApi$/ }, () => ({ path: "fetchApi", namespace: "stub" }));
      b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
        contents: "export const getData=async()=>null;export const postData=async()=>null;export const buildBackendSseUrl=async()=>'';",
        loader: "js",
      }));
    },
  }],
});
const { aisocErrorFromBody } = await import(
  `data:text/javascript,${encodeURIComponent(out.outputFiles[0].text)}`
);

const down = aisocErrorFromBody({
  error: "Service unavailable",
  code: "AISOC_ALL_TARGETS_UNHEALTHY",
  service: "AISOC",
  message: "No healthy AISOC target available",
});
assert.equal(down.message, "No healthy AISOC target available");
assert.equal(down.code, "AISOC_ALL_TARGETS_UNHEALTHY");
assert.equal(aisocErrorFromBody({ success: true, message: "ok", data: {} }), null);
assert.equal(aisocErrorFromBody(null), null);
console.log("aisocError ok");
