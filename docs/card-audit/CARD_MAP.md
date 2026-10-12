# AI SOC v2 Dashboard Card Map

Stack: Node/Express (`Backend/ai-soc`), React (`Frontend/tb-cybersio-ui`), OpenSearch v8 indices via `NG_SIEM_*_INDEX` env vars.

Time ranges: `24h`, `7d`, `30d` (preset) or frozen `date_from`/`date_to` ISO (UI `exactWindow()`). SSOT: `resolveTimeWindow()` in `Service/aisoc2/modules.js`.

| Time field by index | Field |
|---------------------|-------|
| Detections window | `event_time` (+ `first_seen` fallback) |
| Entity-risk | `last_seen` |
| Incidents board | `last_seen` |
| Features (activity gate) | `@timestamp` |
| Detection histograms/heatmap | `@timestamp` |

---

## Hero cards

| Card | UI component | API | Backend handler | OS index + query | Time param | Must match drill |
|------|--------------|-----|-----------------|------------------|------------|------------------|
| EPS | `HeroCards.jsx` `EpsHeroCard` | SSE `/api/metrics/opensearch-indexing/stream` | `openSearchIndexingStream` | `detections` count last 1s on `@timestamp` | live | — |
| Model-based Active Alerts | `HeroCards.jsx` | `GET /api/dashboard` | `getDashboard('full')` | `detections`: `reviewableDetectionsQuery(detectionWindowRange)` | `date_from`/`date_to` or preset | `TimeSliceDrawer` `{}` via `GET /api/alerts` |
| Rule-based Active Alerts | `HeroCards.jsx` | External `/tbsiem/threatDetection/threatHuntingSearch` | — | PostgreSQL/SIEM (not OpenSearch) | `date_from`/`date_to` | External SIEM UI |
| High | `HeroCards.jsx` | `GET /api/dashboard/hero/critical-alerts` | `getHighAlertsHero` | `detections`: window + `severity=high`, `countReviewableDetectionDocs` | same | KPI 01/08 + alerts `{severity:'high'}` |

---

## Security KPI cards (catalog ID → drill)

Hidden from grid: **02**, **05**, **10** (`securityKpis.js` `HIDDEN_SECURITY_KPI_IDS`).

| ID | Card | API (grid) | API (drill) | OS source | Match rule |
|----|------|------------|-------------|-----------|------------|
| 01 | High Severity Alerts | `GET /api/dashboard/security-kpis` | `GET /api/alerts?severity=high` | `detections` high count | card.value == hero.highAlerts == alerts total |
| 03 | Risky Users | security-kpis | `GET /api/dashboard/risky-users` | `entityRisk`: user, `risk_score>=30`, `last_seen` in window | card.value == drill pagination.total == OS count |
| 04 | Risky Hosts | security-kpis | `GET /api/dashboard/risky-hosts` | `entityRisk`: host, same filters | same |
| 06 | MITRE Techniques | security-kpis | `GET /api/alerts` + MITRE filters | `detections` MITRE terms agg | card.value == sum(techniques) |
| 07 | MITRE Tactics | security-kpis | alerts + tactic filter | `detections` by_tactic agg | card.value == sum(tactics) |
| 08 | Alert Severity Distribution | security-kpis | alerts high | same as 01 (high only) | card.value == 01 |
| 09 | Security Alert Trend | security-kpis | alerts `{}` | `detections` reviewable count in window | card.value == hero total == alerts total |
| 11 | Unusual User Activities | security-kpis | alerts `kpiKey=unusualUsers` | `detections` behavior+peer user modules | card.value == alerts total |
| 12 | Top Risky IPs | security-kpis | `GET /api/dashboard/risky-ips` | `entityRisk` IP types, `risk_score>=30` | card.value == drill total; top name == drill page 1 |
| 13 | High-Risk Rare Events | security-kpis | alerts `module=event_rarity&severity=high` | `detections` filtered | card.value == alerts total |
| 14 | Brute-Force | security-kpis | alerts `detector=bruteforce` | `detections` brute-force detectors | card.value == alerts total |
| 15 | Privilege Escalation | security-kpis | alerts `mitre=privilege-escalation` | `detections` MITRE tactic | card.value == alerts total |

---

## Caching

| Layer | Key includes range? | TTL (24h) |
|-------|---------------------|-----------|
| Backend `cached()` | Yes (`dashboard:${range}`, `security-kpis:${range}`, etc.) | 5s |
| Frontend | Frozen `date_from`/`date_to` in requests; `loadEpochRef` drops stale responses | — |

---

## Non-monotonic metrics (by design)

**Risky users/hosts/IPs** use current `risk_score >= 30` + `last_seen` in window. Wider ranges do **not** guarantee higher counts (scores decay; entities may only appear in 24h if continuously active).

**Detection totals** should satisfy `count(24h) <= count(7d) <= count(30d)` when data spans the full window.

---

## Verification

```bash
cd Backend/ai-soc
node tests/consistency/run.js
node scripts/seed-dashboard-test-data.js   # optional boundary seed
```
