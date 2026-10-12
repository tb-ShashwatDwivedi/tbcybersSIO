// Run: node src/pages/aiSoc/v2/components/trendStats.check.mjs
import assert from "node:assert/strict";
import { build } from "esbuild";

const out = await build({
  entryPoints: [new URL("./Charts.jsx", import.meta.url).pathname],
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
  jsx: "automatic",
  logLevel: "silent",
});
const mod = await import(`data:text/javascript,${encodeURIComponent(out.outputFiles[0].text)}`);
const { trendStats, compactNumber } = mod;

// 30d window: mostly small days, one huge spike (the bug report shape).
const days = [...Array(28).fill(40), 0, 64527];
const s = trendStats(days);
assert.equal(s.total, 28 * 40 + 64527);
assert.equal(s.max, 64527);
assert.equal(s.peakIdx, 29);
assert.equal(s.zeroCount, 1);
assert.equal(s.median, 40);
assert.ok(s.skewed, "huge spike should auto-enable log scale");
assert.ok(64527 >= s.spikeThreshold && 40 < s.spikeThreshold);

const flat = trendStats([10, 12, 9, 11]);
assert.equal(flat.skewed, false);
assert.equal(trendStats([]).total, 0);
assert.equal(trendStats([0, 0]).skewed, false);

assert.equal(compactNumber(64527), "64.5K");
console.log("trendStats ok");
