import { useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { api } from "../api";
import { Donut, SeverityBars, AlertTrendChart } from "../../v2/components/Charts";
import { alertTrendBucketWindow } from "../../v2/adapter";
import { formatIstDateTime } from "../../ruleBased/formatIst";
import { severityConfig, SeverityBadge } from "../../v2/components/ui";
const cardClass =
  "min-w-0 rounded-xl border theme-border-primary theme-bg-primary p-5 hover:theme-border-secondary transition-colors";
const cardTitle =
  "text-sm font-semibold theme-text-primary flex flex-wrap items-center gap-2 mb-4 min-w-0";
const cardTitleLead = "flex items-center gap-2 min-w-0";
const barClass = "w-1 h-4 rounded-full shrink-0";
const listScroll = "max-h-80 overflow-y-auto scrollbar-thin";
const PAGE_SIZE = 50;

function openSoarIncidents(params) {
  window.location.assign(`/soar/Incidents?${new URLSearchParams(params)}`);
}
const tableHead =
  "theme-text-secondary text-[10px] uppercase tracking-wide border-b theme-border-primary sticky top-0 theme-bg-primary z-10";

function formatPanelTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function normalizePanelSeverity(severity, fallback = "medium") {
  const x = String(severity || fallback).toLowerCase();
  if (x === "critical" || x === "high" || x === "medium" || x === "low" || x === "informational") return x;
  if (x === "info") return "informational";
  return fallback;
}

function mapUnusualRow(a) {
  return {
    alertId: a.id,
    time: formatPanelTime(a.time),
    type: "behavior",
    description: a.title || a.summary?.slice(0, 80) || a.detector_name || "Unusual activity",
    severity: normalizePanelSeverity(a.severity, "medium"),
  };
}

function mapRareRow(a) {
  return {
    alertId: a.id,
    time: formatPanelTime(a.time),
    description: a.title || a.summary?.slice(0, 120) || a.detector_name || "Rare event",
    severity: normalizePanelSeverity(a.severity, "high"),
  };
}

function mapCompactRow(a) {
  return {
    id: a.id,
    entity: a.entity_value || a.title || "—",
    detail: a.title || a.summary?.slice(0, 80) || a.detector_name,
    severity: normalizePanelSeverity(a.severity, "medium"),
    time: formatIstDateTime(a.time),
  };
}

function PanelAlertScrollList({ range, total, query, mapRow, renderRow, emptyLabel }) {
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [knownTotal, setKnownTotal] = useState(total ?? null);
  const busyRef = useRef(false);
  const queryKey = JSON.stringify(query || {});

  useEffect(() => {
    let cancelled = false;
    setPage(0);
    setDone(false);
    setKnownTotal(total ?? null);
    if (!range || total === 0) {
      setRows([]);
      return undefined;
    }

    setLoading(true);

    const load = async (pageNum, replace) => {
      if (busyRef.current) return;
      busyRef.current = true;
      try {
        const fetchPage =
          query?.drill === "unusual-users" || query?.kpiKey === "unusualUsers"
            ? api.unusualUserActivitiesPage
            : api.alertsPage;
        const { items, pagination } = await fetchPage(range, {
          page: pageNum,
          limit: PAGE_SIZE,
          ...query,
        });
        if (cancelled) return;
        const mapped = (items || []).map(mapRow);
        setRows((prev) => {
          const base = replace ? [] : prev;
          const seen = new Set(base.map((r) => r.alertId || r.id));
          const add = mapped.filter((r) => {
            const k = r.alertId || r.id;
            if (!k || seen.has(k)) return false;
            seen.add(k);
            return true;
          });
          return base.concat(add);
        });
        setPage(pageNum);
        if (pagination?.total != null) setKnownTotal(pagination.total);
        const totalPages = pagination?.totalPages || 1;
        if (pageNum >= totalPages || mapped.length === 0) setDone(true);
      } catch {
        if (!cancelled) setDone(true);
      } finally {
        busyRef.current = false;
        if (!cancelled) setLoading(false);
      }
    };

    void load(1, true);
    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- mapRow is stable per caller
  }, [range?.date_from, range?.date_to, queryKey, total]);

  const loadMore = () => {
    if (!range || loading || done || busyRef.current) return;
    const next = page + 1;
    busyRef.current = true;
    setLoading(true);
    const fetchPage =
      query?.drill === "unusual-users" || query?.kpiKey === "unusualUsers"
        ? api.unusualUserActivitiesPage
        : api.alertsPage;
    fetchPage(range, { page: next, limit: PAGE_SIZE, ...query })
      .then(({ items, pagination }) => {
        const mapped = (items || []).map(mapRow);
        setRows((prev) => {
          const seen = new Set(prev.map((r) => r.alertId || r.id));
          const add = mapped.filter((r) => {
            const k = r.alertId || r.id;
            if (!k || seen.has(k)) return false;
            seen.add(k);
            return true;
          });
          return prev.concat(add);
        });
        setPage(next);
        if (pagination?.total != null) setKnownTotal(pagination.total);
        const totalPages = pagination?.totalPages || 1;
        if (next >= totalPages || mapped.length === 0) setDone(true);
      })
      .catch(() => setDone(true))
      .finally(() => {
        busyRef.current = false;
        setLoading(false);
      });
  };

  const onScroll = (e) => {
    const el = e.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 48) loadMore();
  };

  return (
    <div className={`${listScroll} space-y-3`} onScroll={onScroll}>
      {rows.length === 0 && !loading && (
        <p className="text-xs theme-text-secondary px-3">{emptyLabel}</p>
      )}
      {rows.map((row, i) => renderRow(row, i))}
      {loading && rows.length === 0 && (
        <p className="text-[10px] theme-text-tertiary px-3">Loading…</p>
      )}
    </div>
  );
}

function EntityRiskScrollTable({ range, entityType, total, onRowClick, emptyLabel, showRank }) {
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [knownTotal, setKnownTotal] = useState(total ?? null);
  const busyRef = useRef(false);

  const fetchPage = entityType === "user"
    ? api.riskyUsersPage
    : entityType === "host"
      ? api.riskyHostsPage
      : api.riskyIpsPage;

  const mapRow = (item) => ({
    id: item.entity_value || item.name || item.id,
    name: item.entity_value || item.name,
    score: Math.round((Number(item.score ?? item.risk_score) || 0) * 10) / 10,
  });

  useEffect(() => {
    let cancelled = false;
    setPage(0);
    setDone(false);
    setKnownTotal(total ?? null);
    if (!range || total === 0) {
      setRows([]);
      return undefined;
    }

    setLoading(true);

    const load = async (pageNum, replace) => {
      if (busyRef.current) return;
      busyRef.current = true;
      try {
        const { items, pagination } = await fetchPage(range, { page: pageNum, limit: PAGE_SIZE });
        if (cancelled) return;
        const mapped = (items || []).map(mapRow);
        setRows((prev) => (replace ? mapped : prev.concat(mapped)));
        setPage(pageNum);
        if (pagination?.total != null) setKnownTotal(pagination.total);
        const totalPages = pagination?.totalPages || 1;
        if (pageNum >= totalPages || mapped.length === 0) setDone(true);
      } catch {
        if (!cancelled) setDone(true);
      } finally {
        busyRef.current = false;
        if (!cancelled) setLoading(false);
      }
    };

    void load(1, true);
    return () => {
      cancelled = true;
    };
  }, [range?.date_from, range?.date_to, entityType, total]);

  const loadMore = () => {
    if (!range || loading || done || busyRef.current) return;
    const next = page + 1;
    busyRef.current = true;
    setLoading(true);
    fetchPage(range, { page: next, limit: PAGE_SIZE })
      .then(({ items, pagination }) => {
        setRows((prev) => prev.concat((items || []).map(mapRow)));
        setPage(next);
        if (pagination?.total != null) setKnownTotal(pagination.total);
        const totalPages = pagination?.totalPages || 1;
        if (next >= totalPages || !items?.length) setDone(true);
      })
      .catch(() => setDone(true))
      .finally(() => {
        busyRef.current = false;
        setLoading(false);
      });
  };

  const onScroll = (e) => {
    const el = e.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 48) loadMore();
  };

  const label = entityType === "user" ? "User" : entityType === "host" ? "Host" : "Source IP";

  return (
    <div className={listScroll} onScroll={onScroll}>
      <table className="w-full text-xs">
        <thead>
          <tr className={tableHead}>
            {showRank && <th className="text-left py-2 font-medium">#</th>}
            <th className="text-left py-2 font-medium">{label}</th>
            <th className="text-right py-2 font-medium pr-3">Score</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && !loading && (
            <tr>
              <td colSpan={showRank ? 3 : 2} className="py-4 text-xs theme-text-secondary text-center">
                {emptyLabel}
              </td>
            </tr>
          )}
          {rows.map((row, i) => (
            <tr
              key={`${row.id}-${i}`}
              onClick={() => onRowClick(row)}
              className="border-b theme-border-primary hover:theme-bg-tertiary cursor-pointer transition-colors group"
            >
              {showRank && (
                <td className="py-2 theme-text-tertiary tabular-nums">{i + 1}</td>
              )}
              <td
                className={`py-2 theme-text-primary font-medium group-hover:text-sky-400 transition-colors ${
                  entityType === "ip" ? "font-mono" : ""
                }`}
              >
                {row.name}
              </td>
              <td className="py-2 text-right pr-3">
                <span
                  className={`font-bold tabular-nums ${
                    row.score > 80
                      ? "text-red-400"
                      : row.score > 60
                        ? "text-orange-400"
                        : "theme-text-secondary"
                  }`}
                >
                  {row.score}
          </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {loading && rows.length === 0 && (
        <p className="text-[10px] theme-text-tertiary px-3 py-2">Loading…</p>
      )}
      {!loading && !done && knownTotal != null && rows.length < knownTotal && (
        <p className="text-[10px] theme-text-tertiary px-3 pb-2">Scroll for more…</p>
      )}
    </div>
  );
}

export function DetailPanels({
  data,
  range,
  onAlertClick,
  onUserClick,
  onHostClick,
  onIPClick,
  onTimeSliceClick,
  onSeverityClick,
  onMitreClick,
}) {
  const {
    mitreTechniques,
    mitreTactics,
    severityDistribution,
    alertTrendData,
    alertTrendLabels,
    alertTrendBuckets,
    unusualUserActivityTotal,
    highRiskRareEventTotal,
    bruteForceCount,
    privilegeEscalationCount,
    riskyUserCount,
    riskyHostCount,
    riskyIpCount,
    openIncidentPct,
    openIncidents,
    closedIncidents,
    rangeLabel,
  } = data;
  const isMultiDay = rangeLabel === "7d" || rangeLabel === "30d";
  const trendLabels =
    alertTrendLabels?.length === alertTrendData?.length
      ? alertTrendLabels
      : Array.from({ length: alertTrendData?.length || 0 }, (_, i) =>
          `${String(i).padStart(2, "0")}:00`
        );
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 mb-2">
        <h2 className="text-sm font-semibold theme-text-primary flex items-center gap-2">
          <span className="w-1 h-4 rounded-full bg-sky-500" />
          Detail Analytics
        </h2>
      </div>
      <div className="ai-soc-v2-split-grid">
        <div className={`${cardClass} w-full`}>
          <h3 className={cardTitle}>
            <span className={`${barClass} bg-amber-500`} />
            Open vs Closed Incidents
          </h3>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => openSoarIncidents({ status: "open" })}
              title="Open incidents"
              className="rounded-full cursor-pointer hover:opacity-80 transition-opacity"
            >
              <Donut
                percentage={openIncidentPct}
                size={120}
                strokeWidth={10}
                color="#f59e0b"
                label={`${openIncidentPct}%`}
                sublabel="Open"
              />
            </button>
            <div className="space-y-2">
              {openIncidents + closedIncidents === 0 ? (
                <p className="text-xs theme-text-secondary">No SOAR incident data for this window.</p>
              ) : (
                <>
              <button
                type="button"
                onClick={() => openSoarIncidents({ status: "open" })}
                className="flex items-center gap-2 rounded-md px-1 -mx-1 hover:theme-bg-tertiary transition-colors"
              >
                <span className="w-3 h-3 rounded-sm bg-amber-500" />
                <span className="text-sm theme-text-secondary">
                  Open: <strong className="theme-text-primary">{openIncidents}</strong>
                </span>
              </button>
              <button
                type="button"
                onClick={() => openSoarIncidents({ status: "closed" })}
                className="flex items-center gap-2 rounded-md px-1 -mx-1 hover:theme-bg-tertiary transition-colors"
              >
                <span className="w-3 h-3 rounded-sm theme-bg-tertiary" />
                <span className="text-sm theme-text-secondary">
                  Closed:
                  <strong className="theme-text-primary">{closedIncidents}</strong>
                </span>
              </button>
                </>
              )}
            </div>
          </div>
        </div>
        <div className={cardClass}>
          <h3 className={cardTitle}>
            <span className={`${barClass} bg-red-500`} />
            Alert Severity Distribution
          </h3>
          <SeverityBars
            data={[
              {
                label: "Critical",
                count: severityDistribution.critical,
                color: "#ef4444",
                severity: "critical",
              },
              {
                label: "High",
                count: severityDistribution.high,
                color: "#f59e0b",
                severity: "high",
              },
              {
                label: "Medium",
                count: severityDistribution.medium,
                color: "#eab308",
                severity: "medium",
              },
              {
                label: "Low",
                count: severityDistribution.low,
                color: "#3b82f6",
                severity: "low",
              },
              {
                label: "Info",
                count: severityDistribution.informational ?? 0,
                color: "#38bdf8",
                severity: "informational",
              },
            ]}
            onBarClick={(severity) => onSeverityClick(severity)}
          />
          <div className="mt-4 text-xs theme-text-secondary flex items-center gap-1">
            Total : <span className="theme-text-secondary font-semibold">
              {severityDistribution.critical +
                severityDistribution.high +
                severityDistribution.medium +
                severityDistribution.low +
                (severityDistribution.informational ?? 0)}
            </span>{" "}
            alerts
          </div>
        </div>
      </div>
      <div className="ai-soc-v2-split-grid">
        <div className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-x-2 mb-2">
            <h3 className={cardTitle.replace("mb-4", "mb-0")}>
              <span className={`${barClass} bg-sky-500`} />
              Security Alert Trend
            </h3>
            {/* <span className="text-xs theme-text-secondary">
              {rangeLabel} window · {isMultiDay ? "daily (IST)" : "hourly (IST)"}
            </span> */}
          </div>
          <AlertTrendChart
            data={alertTrendData}
            labels={trendLabels}
            height={200}
            bucketLabel={isMultiDay ? "day" : "hour"}
            onBucketClick={(_, index) => {
              const bucketWin = alertTrendBucketWindow(
                alertTrendBuckets,
                index,
                range?.date_to,
              );
              if (!bucketWin) return;
              const label = trendLabels[index] || `bucket ${index + 1}`;
              onTimeSliceClick(`Alert Trend · ${label}`, bucketWin);
            }}
          />
        </div>
        <div className={cardClass}>
          <h3 className={cardTitle}>
            <span className={`${barClass} bg-orange-500`} />
            Top Risky Users
          </h3>
          <EntityRiskScrollTable
            range={range}
            entityType="user"
            total={riskyUserCount}
            showRank
            emptyLabel="No risky users in window."
            onRowClick={(u) => onUserClick({ name: u.name, id: u.id })}
          />
        </div>
      </div>
      <div className="ai-soc-v2-split-grid">
        <div className={cardClass}>
          <h3 className={cardTitle}>
            <span className={`${barClass} bg-sky-500`} />
            Top Risky Hosts
          </h3>
          <EntityRiskScrollTable
            range={range}
            entityType="host"
            total={riskyHostCount}
            emptyLabel="No risky hosts in window."
            onRowClick={(h) => onHostClick({ hostname: h.name, id: h.id })}
          />
        </div>
        <div className={cardClass}>
          <h3 className={cardTitle}>
            <span className={`${barClass} bg-rose-500`} />
            Top Risky IPs
          </h3>
          <EntityRiskScrollTable
            range={range}
            entityType="ip"
            total={riskyIpCount}
            emptyLabel="No risky IPs in window."
            onRowClick={(ip) => onIPClick({ ip: ip.name, id: ip.id })}
          />
        </div>
      </div>
      <div className="ai-soc-v2-split-grid">
        <div className={cardClass}>
          <h3 className={cardTitle}>
            <span className={`${barClass} bg-red-500`} />
            MITRE ATT&CK Techniques
          </h3>
          <div className={`${listScroll} space-y-2`}>
            {mitreTechniques.length === 0 && (
              <p className="text-xs theme-text-secondary px-3">No MITRE techniques in window.</p>
            )}
            {mitreTechniques.map((t) => (
              <button
                key={t.id}
                onClick={() => onMitreClick(t.techniqueId)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg v2-fill-subtle hover:theme-bg-tertiary transition-colors group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xs font-mono text-sky-400 font-bold shrink-0">
                    {t.techniqueId}
                  </span>
                  {t.name ? (
                  <span className="text-sm theme-text-primary truncate" title={t.name}>{t.name}</span>
                  ) : null}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-bold theme-text-primary tabular-nums">
                    {t.count}
                  </span>
                  <ChevronRight className="w-4 h-4 theme-text-tertiary group-hover:text-sky-400 transition-colors" />
                </div>
              </button>
            ))}
          </div>
        </div>
        <div className={cardClass}>
          <h3 className={cardTitle}>
            <span className={`${barClass} bg-orange-500`} />
            Top MITRE Tactics
          </h3>
          <div className={`${listScroll} space-y-3`}>
            {mitreTactics.length === 0 && (
              <p className="text-xs theme-text-secondary px-3">No MITRE tactics in window.</p>
            )}
            {mitreTactics.map((t) => {
              const max = Math.max(...mitreTactics.map((x) => x.count));
              return (
                <button
                  key={t.id}
                  onClick={() =>
                    onMitreClick({
                      name: t.name,
                      rawName: t.rawName,
                      techniqueIds: t.techniqueIds || [],
                      count: t.count,
                    })
                  }
                  className="w-full text-left group"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm theme-text-primary group-hover:text-sky-400 transition-colors">
                      {t.name}
                    </span>
                    <span className="text-xs theme-text-secondary tabular-nums">
                      {t.count}
                    </span>
                  </div>
                  <div className="h-2 v2-fill-subtle rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-orange-500/60 to-red-500/60 transition-all duration-700"
                      style={{
                        width: `${(t.count / max) * 100}%`,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="ai-soc-v2-split-grid">
        <div
          className={`${cardClass} cursor-pointer`}
          onClick={() =>
            onTimeSliceClick?.("Unusual user activities", { kpiKey: "unusualUsers" })
          }
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onTimeSliceClick?.("Unusual user activities", { kpiKey: "unusualUsers" });
            }
          }}
          role="button"
          tabIndex={0}
        >
          <h3 className={`${cardTitle} flex items-center justify-between gap-2`}>
            <span className={cardTitleLead}>
              <span className={`${barClass} bg-violet-500`} />
              Unusual User Activities
            </span>
            {unusualUserActivityTotal != null && (
              <span className="text-xs font-normal theme-text-secondary tabular-nums shrink-0">
                {unusualUserActivityTotal} in window
              </span>
            )}
          </h3>
          <div onClick={(e) => e.stopPropagation()}>
          <PanelAlertScrollList
            range={range}
            total={unusualUserActivityTotal}
            query={{ kpiKey: "unusualUsers", drill: "unusual-users" }}
            mapRow={mapUnusualRow}
            emptyLabel="No unusual activity in window."
            renderRow={(event, i) => (
              <button
                key={event.alertId || i}
                type="button"
                onClick={() => event.alertId && onAlertClick({ id: event.alertId })}
                disabled={!event.alertId}
                className="w-full flex items-start gap-3 group text-left"
              >
                <span className="text-[10px] theme-text-tertiary tabular-nums w-12 shrink-0 mt-0.5 text-right">
                  {event.time}
                </span>
                <span className="relative z-[1] flex w-2 shrink-0 justify-center pt-1.5">
                  <span className={`block w-2 h-2 rounded-full ${severityConfig[event.severity]?.dot || "bg-sky-400"}`} />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`text-[8px] font-bold uppercase ${severityConfig[event.severity]?.color || ""}`}>
                      {event.type}
                    </span>
                  </div>
                  <p className="text-xs theme-text-secondary group-hover:text-sky-400 transition-colors truncate">
                    {event.description}
                  </p>
                </div>
              </button>
            )}
          />
          </div>
        </div>
        <div className={cardClass}>
          <h3 className={`${cardTitle} flex items-center justify-between gap-2`}>
            <span className={cardTitleLead}>
              <span className={`${barClass} bg-rose-500`} />
              High-Risk Rare Events
            </span>
            {highRiskRareEventTotal != null && (
              <span className="text-xs font-normal theme-text-secondary tabular-nums shrink-0">
                {highRiskRareEventTotal} in window
              </span>
            )}
          </h3>
          <PanelAlertScrollList
            range={range}
            total={highRiskRareEventTotal}
            query={{ module: "event_rarity", severity: "high", kpiKey: "rare" }}
            mapRow={mapRareRow}
            emptyLabel="No rare events in window."
            renderRow={(event, i) => (
                <button
                  key={event.alertId || i}
                  type="button"
                onClick={() => event.alertId && onAlertClick({ id: event.alertId })}
                  disabled={!event.alertId}
                  className="w-full flex items-start gap-3 group text-left"
                >
                  <span className="text-[10px] theme-text-tertiary tabular-nums w-12 shrink-0 mt-0.5 text-right">
                    {event.time}
                  </span>
                  <span className="relative z-[1] flex w-2 shrink-0 justify-center pt-1.5">
                    <span
                      className={`block w-2 h-2 rounded-full ${severityConfig[event.severity]?.dot || "bg-sky-400"}`}
                    />
                  </span>
                  <div className="flex-1 min-w-0">
                    <SeverityBadge severity={event.severity} size="xs" />
                    <p className="text-xs theme-text-secondary group-hover:text-sky-400 transition-colors mt-1">
                      {event.description}
                    </p>
                  </div>
                </button>
            )}
          />
        </div>
      </div>
      <div className="ai-soc-v2-split-grid">
        <div className={cardClass}>
          <h3 className={`${cardTitle} flex items-center justify-between gap-2`}>
            <span className={cardTitleLead}>
              <span className={`${barClass} bg-red-500`} />
              Brute-Force Attacks
            </span>
            {bruteForceCount > 0 && (
              <span className="text-xs font-normal theme-text-secondary tabular-nums shrink-0">
                {bruteForceCount} in window
              </span>
            )}
          </h3>
          <PanelAlertScrollList
            range={range}
            total={bruteForceCount}
            query={{ detector: "bruteforce" }}
            mapRow={mapCompactRow}
            emptyLabel="No brute-force detections in window."
            renderRow={(s, i) => (
                <button
                key={s.id || i}
                type="button"
                onClick={() => s.id && onAlertClick({ id: s.id })}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg v2-fill-subtle hover:theme-bg-tertiary transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <SeverityBadge severity={s.severity} size="xs" />
                    <span className="text-xs theme-text-secondary group-hover:text-sky-400 transition-colors truncate">
                      {s.entity}
                    </span>
                  </div>
                <span className="text-[10px] theme-text-secondary tabular-nums shrink-0 whitespace-nowrap">{s.time}</span>
                </button>
            )}
          />
        </div>
        <div className={cardClass}>
          <h3 className={`${cardTitle} flex items-center justify-between gap-2`}>
            <span className={cardTitleLead}>
              <span className={`${barClass} bg-orange-500`} />
              Privilege Escalation
            </span>
            {privilegeEscalationCount > 0 && (
              <span className="text-xs font-normal theme-text-secondary tabular-nums shrink-0">
                {privilegeEscalationCount} in window
              </span>
            )}
          </h3>
          <PanelAlertScrollList
            range={range}
            total={privilegeEscalationCount}
            query={{ mitre: "privilege-escalation" }}
            mapRow={mapCompactRow}
            emptyLabel="No privilege-abuse detections in window."
            renderRow={(s, i) => (
                <button
                key={s.id || i}
                type="button"
                onClick={() => s.id && onAlertClick({ id: s.id })}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg v2-fill-subtle hover:theme-bg-tertiary transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <SeverityBadge severity={s.severity} size="xs" />
                    <span className="text-xs theme-text-secondary group-hover:text-sky-400 transition-colors truncate">
                      {s.detail}
                    </span>
                  </div>
                <span className="text-[10px] theme-text-secondary tabular-nums shrink-0 whitespace-nowrap">{s.time}</span>
                </button>
            )}
          />
        </div>
      </div>
    </div>
  );
}
