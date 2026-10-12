// Run: node src/pages/aiSoc/v2/components/severityOptions.check.mjs
import assert from "node:assert/strict";
import { build } from "esbuild";

const out = await build({
  entryPoints: [new URL("./TimeSliceDrawer.jsx", import.meta.url).pathname],
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
  jsx: "transform",
  jsxFactory: "h",
  jsxFragment: "Fragment",
  banner: { js: "function h(){return null} function Fragment(){return null}" },
  logLevel: "silent",
  plugins: [{
    name: "stub-ui",
    setup(b) {
      b.onResolve({ filter: /^(react|lucide-react)$/ }, (args) => ({ path: args.path, namespace: "stub" }));
      b.onResolve({ filter: /\/(ui|api|adapter)$/ }, (args) => ({ path: args.path, namespace: "stub" }));
      b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
        contents: "export default {}; export const useState=()=>[{},()=>{}]; export const useMemo=(fn)=>fn(); export const useEffect=()=>{}; export const useCallback=(fn)=>fn; export const useRef=()=>({current:null}); export const ChevronDown=()=>null; export const Loader2=()=>null; export const SeverityBadge=()=>null; export const formatIST=()=>''; export const DrawerTitleBar=()=>null; export const api={}; export const mapAlert=(a)=>a;",
        loader: "js",
      }));
    },
  }],
});
const { severityOptionsFor } = await import(
  `data:text/javascript,${encodeURIComponent(out.outputFiles[0].text)}`
);

const labels = (opts) => opts.map(([, label]) => label);
assert.deepEqual(labels(severityOptionsFor({})), ["All Severities", "Critical", "High", "Medium", "Low"]);
assert.deepEqual(labels(severityOptionsFor({ severity: "high" })), ["High"]);
assert.deepEqual(labels(severityOptionsFor({ severities: ["low", "high"] })), ["High + Low", "High", "Low"]);
console.log("severityOptions ok");
