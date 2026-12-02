# Root cause audit (Phase 2)

## Found

### 1. Hero/drill IP roster mismatch — **FIXED**
- **Evidence:** Card `topRiskyIps` used hybrid `ipDetectionWindowRank` + `ipDetectionSummary` (`dashboard.js:2149-2224`); drill used `getRiskyIpsRoster` entity-risk only (`dashboard.js:643+`).
- **Symptom:** 7d/30d card showed `10.99.11.20` (95.5) while drill showed `45.33.32.104` (57).
- **Fix:** KPI rosters (`riskyUserRoster`, `topHosts`, `topRiskyIps`) now loaded via `getRiskyUsersRoster` / `getRiskyHostsRoster` / `getRiskyIpsRoster` SSOT.

### 2. Host drill used embedded card roster, not paginated API — **FIXED**
- **Evidence:** `SpecialDrawers.jsx:561` — hosts used `api.securityKpi` only; users/IPs had paginated endpoints.
- **Fix:** Added `GET /api/dashboard/risky-hosts`, `api.riskyHostsPage`, paginated drill for catalog `04`.

### 3. High KPI vs hero could diverge — **FIXED**
- **Evidence:** `securityKpis.js:115-117` `highOnlyFromPanels` used terms agg; hero used `countReviewableDetectionDocs` (`heroMetrics.js:69`).
- **Fix:** KPI cards 01/08 use `bundle.highHero.highAlerts` first.

### 4. Frontend stale range race — **FIXED**
- **Evidence:** `App.jsx` parallel `load` + `loadSecurityKpis` without epoch guard; rapid 24h→30d could apply older response.
- **Fix:** `loadEpochRef` incremented on range change / manual refresh; loaders ignore stale epoch.

### 5. Cache bust on every KPI load — **FIXED**
- **Evidence:** `App.jsx:126` `fresh: true` always; `api.js` alerts page 1 always `fresh=1`.
- **Fix:** Respect `opts.fresh`; alerts only bust cache when explicitly requested.

### 6. Risky entity counts flat across 24h/7d/30d — **NOT A BUG**
- **Evidence:** `riskyEntityScoreFilter()` uses current score; `last_seen` window (`dashboard.js:1633-1658`).
- **Note:** Documented in CARD_MAP.md; monotonic invariant does not apply.

## Not found (checked)

| Check | Result |
|-------|--------|
| UTC vs IST in OS queries | Queries use ISO `gte`/`lte`; heatmap display uses IST formatter only (`dashboard.js:2365+`) |
| `track_total_hits` 10k cap on KPI counts | Counts use `_count` API (`alertCounts.js:40-42`) |
| Hero vs drill different time field | Both use `detectionWindowRange` for detections |
| ILM cutting 30d | No app ILM; cluster retention is ops concern |
| Backend cache omitting range | Keys include `range` string (`Controllers/aisoc2.js:224`) |

## Still risky

- **Live ingestion:** pinned-window tests pass; live UI counts drift between refreshes.
- **`activeEntitySets` on `features` (~150M docs):** still called for KPI context; drills skip activity filter but dashboard load pays cost.
- **Rule-based hero:** external SIEM API, not verifiable against OpenSearch.
- **Vuln KPI:** external scanner API.
