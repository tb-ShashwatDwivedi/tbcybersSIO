// Run: node src/pages/aiSoc/v2/drawerDescription.check.mjs
import assert from "node:assert/strict";
import { build } from "esbuild";

const out = await build({
  entryPoints: [new URL("./adapter.js", import.meta.url).pathname],
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
  logLevel: "silent",
});
const { drawerDescription, mergeUnusualRows } = await import(
  `data:text/javascript,${encodeURIComponent(out.outputFiles[0].text)}`
);

const slice = (timeSliceFilter) => drawerDescription({ type: "time-slice", timeSliceFilter });

assert.equal(slice({}), "All detections in the selected window, newest first.");
assert.equal(
  slice({ severity: "high", unreviewed: true }),
  "High severity detections in the selected window that no analyst has reviewed yet.",
);
assert.equal(
  slice({ severities: ["critical", "high"] }),
  "Critical and high severity detections in the selected window.",
);
assert.equal(
  slice({ mitre: "discovery", mitreTechniques: ["T1087", "T1082"] }),
  'Detections in the selected window tagged with techniques in the "discovery" tactic.',
);
assert.equal(slice({ mitreTechniques: ["T1110"] }), "Detections in the selected window tagged with MITRE ATT&CK T1110.");
assert.match(drawerDescription({ type: "review", reviewEntityType: "host" }), /^Risk profile for this host/);
assert.match(drawerDescription({ type: "review", reviewAlert: { id: "x" } }), /^A single detection/);
assert.equal(drawerDescription({ type: "unknown" }), "");
const merged = mergeUnusualRows(
  [{ alertId: "a", description: "one" }],
  [
    { id: "a", title: "dup" },
    { id: "b", title: "two", severity: "high", time: "2026-01-01T00:00:00Z" },
  ],
);
assert.equal(merged.length, 2);
assert.equal(merged[1].alertId, "b");
assert.equal(merged[1].description, "two");
console.log("drawerDescription ok");
