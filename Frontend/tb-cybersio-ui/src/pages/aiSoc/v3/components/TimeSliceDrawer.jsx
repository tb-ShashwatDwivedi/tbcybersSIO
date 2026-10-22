import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { SeverityBadge, DrawerTitleBar } from "../../v2/components/ui";
import { formatIstDateTime } from "../../ruleBased/formatIst";
import { api } from "../api";
import { mapAlert } from "../adapter";

const severityLabels = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
  informational: "Informational",
};

const severityOptions = [
  ["all", "All Severities"],
  ["critical", "Critical"],
  ["high", "High"],
  ["medium", "Medium"],
  ["low", "Low"],
  ["informational", "Informational"],
];

const severityRank = ["critical", "high", "medium", "low", "informational"];
const PAGE_SIZE = 100;

function mergeAlerts(prev, rows) {
  const byId = new Map(prev.map((a) => [a.id, a]));
  for (const row of rows) byId.set(row.id, row);
  return [...byId.values()];
}

/** Combined picks are "+"-joined keys, e.g. "critical+high" (from a crit+high KPI drill). */
function severityQueryFields(severity) {
  const parts = String(severity).split("+").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (parts.length > 1) {
    return { severities: parts };
  }
  if (parts.length === 1) {
    return { severity: parts[0] };
  }
  return {};
}

function severitiesKey(sevs) {
  const normalized = sevs.map((s) => String(s).toLowerCase());
  return severityRank.filter((s) => normalized.includes(s)).join("+") || normalized.join("+");
}

function labelForSeverityValue(value) {
  if (value === "all") return "All Severities";
  return String(value)
    .split("+")
    .map((s) => severityLabels[s] || s)
    .join(" + ");
}

/**
 * Server query: drill chips apply when UI severity is "all" (unless user relaxed drill).
 * UI dropdown picks always win.
 */
function buildAlertsQuery(filter, uiSeverity, relaxDrillSeverity, uiDetector) {
  const q = {
    module: filter?.module,
    mitre: filter?.mitre,
    mitreTechniques: filter?.mitreTechniques,
    entity: filter?.entity,
    kpiKey: filter?.kpiKey,
  };

  if (uiSeverity && uiSeverity !== "all") {
    Object.assign(q, severityQueryFields(uiSeverity));
  } else if (!relaxDrillSeverity) {
    if (filter?.severities?.length) {
      const normalized = filter.severities.map((s) => String(s).toLowerCase()).filter(Boolean);
      if (normalized.length === 1) {
        q.severity = normalized[0];
      } else {
        q.severities = normalized;
      }
    } else if (filter?.severity) {
      Object.assign(q, severityQueryFields(String(filter.severity).toLowerCase()));
    }
  }

  if (uiDetector && uiDetector !== "all") {
    q.detector = uiDetector;
    q.detectorExact = true;
  } else if (filter?.detector) {
    q.detector = filter.detector;
  }

  if (filter?.unreviewed) {
    q.unreviewed = true;
  }

  return q;
}

function initialUiSeverity(filter) {
  if (filter?.severity) return String(filter.severity).toLowerCase();
  if (filter?.severities?.length) return severitiesKey(filter.severities);
  return "all";
}

/** null = card has no severity limit, so the drawer lists every level. */
function scopedSeverityLevels(filter) {
  const listed = Array.isArray(filter?.severities)
    ? filter.severities.map((s) => String(s).toLowerCase()).filter(Boolean)
    : [];
  if (listed.length) {
    const known = severityRank.filter((s) => listed.includes(s));
    return known.length ? known : listed;
  }
  if (filter?.severity) {
    const s = String(filter.severity).toLowerCase();
    if (s && s !== "all") return [s];
  }
  return null;
}

/** Full list only when the card covers every severity. Otherwise just those levels. */
export function severityOptionsFor(filter) {
  const scoped = scopedSeverityLevels(filter);
  if (!scoped) return severityOptions;
  if (scoped.length === 1) return [[scoped[0], severityLabels[scoped[0]] || scoped[0]]];
  const key = severitiesKey(scoped);
  return [[key, labelForSeverityValue(key)], ...scoped.map((s) => [s, severityLabels[s] || s])];
}

export function TimeSliceDrawer({
  open,
  onClose,
  onBack,
  title,
  subtitle,
  filter,
  range,
  onAlertClick,
}) {
  const [uiSeverity, setUiSeverity] = useState("all");
  const [relaxDrillSeverity, setRelaxDrillSeverity] = useState(false);
  const [uiDetector, setUiDetector] = useState("all");
  const [fetched, setFetched] = useState([]);
  const [detectors, setDetectors] = useState([]);
  const [osTotal, setOsTotal] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [serverReady, setServerReady] = useState(false);
  const panelRef = useRef(null);
  const fetchGenRef = useRef(0);
  const pageRef = useRef(0);
  const hasMoreRef = useRef(true);
  const loadingRef = useRef(false);
  const listTotalRef = useRef(null);
  const cursorRef = useRef(null);

  const scopeKey = open ? JSON.stringify({ range, title, filter }) : "";

  useEffect(() => {
    if (!open) return;
    setUiSeverity(initialUiSeverity(filter));
    setRelaxDrillSeverity(false);
    setUiDetector("all");
    setDetectors([]);
    setFetched([]);
    setOsTotal(null);
    setError(null);
    setServerReady(false);
    pageRef.current = 0;
    hasMoreRef.current = true;
    listTotalRef.current = null;
  }, [open, scopeKey]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    api
      .alertDetectors(range, {
        module: filter?.module,
        mitre: filter?.mitre,
        mitreTechniques: filter?.mitreTechniques,
        entity: filter?.entity,
        kpiKey: filter?.kpiKey,
        detector: filter?.detector,
        unreviewed: filter?.unreviewed,
      })
      .then((names) => {
        if (cancelled || !names.length) return;
        setDetectors((prev) => [...new Set([...prev, ...names])].sort());
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, scopeKey]);

  const alertQuery = useMemo(
    () => buildAlertsQuery(filter, uiSeverity, relaxDrillSeverity, uiDetector),
    [filter, uiSeverity, relaxDrillSeverity, uiDetector],
  );

  const bucketWindow = useMemo(() => {
    if (filter?.date_from && filter?.date_to) {
      return { date_from: filter.date_from, date_to: filter.date_to };
    }
    return null;
  }, [filter?.date_from, filter?.date_to]);

  const loadAlertsPage = useCallback(
    async (pageNum) => {
      if (!open) return;
      // Page 1 (new filter / range) must supersede an in-flight request, not be dropped.
      if (pageNum > 1 && (loadingRef.current || !hasMoreRef.current)) return;

      const gen = ++fetchGenRef.current;
      loadingRef.current = true;
      let reloadSnapshot = false;
      setError(null);
      if (pageNum === 1) {
        cursorRef.current = null;
        setLoading(true);
        panelRef.current?.scrollTo?.({ top: 0, behavior: "smooth" });
      } else {
        setLoadingMore(true);
      }

      try {
        const { items, pagination } = await api.alertsPage(range, {
          page: pageNum,
          limit: PAGE_SIZE,
          ...alertQuery,
          ...(bucketWindow || {}),
          ...(pageNum > 1 && cursorRef.current ? cursorRef.current : {}),
        });
        if (gen !== fetchGenRef.current) return;
        cursorRef.current =
          pagination?.pit_id && pagination?.search_after
            ? { pit_id: pagination.pit_id, search_after: pagination.search_after }
            : null;
        const rows = (items || []).map(mapAlert);
        setDetectors((prev) => {
          const next = new Set(prev);
          for (const r of rows) if (r.detector) next.add(r.detector);
          return next.size === prev.length ? prev : [...next].sort();
        });
        pageRef.current = pageNum;
        const totalPages = Math.max(1, Number(pagination?.totalPages) || 1);
        hasMoreRef.current = pageNum < totalPages;
        const total = pagination?.total;
        setFetched((prev) => {
          const merged = pageNum === 1 ? rows : mergeAlerts(prev, rows);
          if (pageNum === 1) {
            if (total != null) {
              listTotalRef.current = total;
              setOsTotal(total);
            } else {
              listTotalRef.current = merged.length;
              setOsTotal(merged.length);
            }
          }
          return merged;
        });
        setServerReady(true);
      } catch (e) {
        if (gen !== fetchGenRef.current) return;
        if (e?.code === "PIT_EXPIRED") {
          reloadSnapshot = true;
          setError("Snapshot expired — list reloaded from the top");
        } else {
          setError(e instanceof Error ? e.message : "Failed to load alerts");
          hasMoreRef.current = false;
        }
        if (pageNum === 1) {
          setFetched([]);
          setOsTotal(null);
        }
        setServerReady(true);
      } finally {
        if (gen === fetchGenRef.current) {
          loadingRef.current = false;
          setLoading(false);
          setLoadingMore(false);
          if (reloadSnapshot) loadAlertsPage(1);
        }
      }
    },
    [open, range, alertQuery, bucketWindow],
  );

  useEffect(() => {
    if (!open) return;
    pageRef.current = 0;
    hasMoreRef.current = true;
    loadAlertsPage(1);
  }, [open, range, alertQuery, scopeKey, loadAlertsPage]);

  const onPanelScroll = useCallback(() => {
    const el = panelRef.current;
    if (!el || loadingRef.current || !hasMoreRef.current) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 48) {
      loadAlertsPage(pageRef.current + 1);
    }
  }, [loadAlertsPage]);

  const onSeverityChange = useCallback((v) => {
    setUiSeverity(v);
    setRelaxDrillSeverity(v === "all");
  }, []);

  const onDetectorChange = useCallback((v) => {
    setUiDetector(v);
  }, []);

  const headlineCount = osTotal != null ? osTotal : fetched.length;

  const headerLine = loading
    ? subtitle || "Loading detections…"
    : osTotal != null
      ? `${osTotal.toLocaleString("en-IN")} detection${osTotal === 1 ? "" : "s"} in window`
      : subtitle;

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        onScroll={onPanelScroll}
        className="fixed right-0 top-0 bottom-0 w-full max-w-lg theme-bg-secondary border-l theme-border-primary z-50 overflow-y-auto shadow-2xl"
      >
        <div className="sticky top-0 theme-bg-secondary backdrop-blur-md border-b theme-border-primary px-5 py-3 z-10">
          <div className="mb-1">
            <DrawerTitleBar title={title} onClose={onClose} onBack={onBack} />
          </div>
          {(headerLine || subtitle) && (
            <p className="text-xs theme-text-secondary">{headerLine || subtitle}</p>
          )}
          {filter && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {filter.module && (
                <FilterChip label={filter.module.replace(/_/g, " ")} />
              )}
              {filter.kpiKey && <FilterChip label={filter.kpiKey} />}
              {uiSeverity !== "all" && (
                <FilterChip label={labelForSeverityValue(uiSeverity)} />
              )}
              {uiSeverity === "all" && !relaxDrillSeverity && filter.severity && (
                <FilterChip label={labelForSeverityValue(filter.severity)} />
              )}
              {uiSeverity === "all" &&
                !relaxDrillSeverity &&
                filter.severities?.length > 0 &&
                !filter.severity && (
                <FilterChip label={labelForSeverityValue(severitiesKey(filter.severities))} />
              )}
              {filter.mitre && <FilterChip label={filter.mitre} />}
              {filter.entity && <FilterChip label={filter.entity} />}
              {filter.detector && uiDetector === "all" && (
                <FilterChip label={`detector: ${filter.detector}`} />
              )}
              {uiDetector !== "all" && <FilterChip label={uiDetector} />}
            </div>
          )}
        </div>
        <div className="p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm">
            {loading && !serverReady ? (
              <Loader2 className="w-5 h-5 text-sky-400 animate-spin" />
            ) : (
              <span className="text-2xl font-bold theme-text-primary tabular-nums">
                {headlineCount}
              </span>
            )}
            <span className="theme-text-secondary">
              {loading && !serverReady ? "loading…" : "in window"}
            </span>
            {loading && serverReady ? (
              <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin ml-1" />
            ) : null}
          </div>
          {error && <p className="text-xs text-red-400">{error}</p>}
          <div className="flex items-center gap-2 flex-wrap">
            <FilterSelect
              value={uiSeverity}
              onChange={onSeverityChange}
              options={severityOptionsFor(filter)}
            />
            <FilterSelect
              value={uiDetector}
              onChange={onDetectorChange}
              options={[
                ["all", "All Detectors"],
                ...detectors.map((d) => [d, d]),
              ]}
              wide
            />
          </div>
          <div className="space-y-1.5">
            {loading && !serverReady ? (
              <div className="text-center py-12 theme-text-secondary text-sm flex flex-col items-center gap-2">
                <Loader2 className="w-5 h-5 text-sky-400 animate-spin" />
                Loading alerts…
              </div>
            ) : fetched.length === 0 ? (
              <div className="text-center py-12 theme-text-secondary text-sm">
                {error ? "Could not load alerts" : "No alerts match these filters"}
              </div>
            ) : (
              fetched.map((alert) => (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() => onAlertClick({ id: alert.id })}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg v2-fill-subtle hover:theme-bg-tertiary transition-colors group text-left"
                >
                  <SeverityBadge severity={alert.severity} size="xs" />
                  <span className="text-[10px] theme-text-secondary tabular-nums shrink-0 whitespace-nowrap">
                    {formatIstDateTime(alert.timestamp)}
                  </span>
                  <span
                    className="text-xs theme-text-primary flex-1 truncate group-hover:text-sky-400 transition-colors"
                    title={alert.title || undefined}
                  >
                    {alert.title}
                  </span>
                  <span
                    className="text-[10px] theme-text-secondary shrink-0 max-w-[100px] truncate"
                    title={alert.entity || undefined}
                  >
                    {alert.entity}
                  </span>
                </button>
              ))
            )}
            {loadingMore && (
              <div className="flex items-center justify-center gap-2 py-4 text-xs theme-text-secondary">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Loading more…
              </div>
            )}
          </div>
          <div className="text-center text-[10px] theme-text-tertiary pt-2 border-t theme-border-primary">
            {serverReady
              ? `Showing ${fetched.length.toLocaleString("en-IN")} loaded${osTotal != null ? ` · ${osTotal.toLocaleString("en-IN")} total` : ""}`
              : "Fetching live detections…"}
          </div>
        </div>
      </div>
    </>
  );
}

function FilterChip({ label }) {
  return (
    <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-300 border border-sky-500/20 capitalize">
      {label}
    </span>
  );
}

function FilterSelect({ value, onChange, options, wide }) {
  const selected = options.find(([v]) => v === value);
  return (
    <div className={`relative ${wide ? "max-w-[200px]" : "min-w-[140px]"}`}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        title={selected?.[1] || undefined}
        className="appearance-none theme-bg-tertiary theme-text-primary text-xs font-medium pl-3 pr-9 py-2 rounded-md border theme-border-primary cursor-pointer hover:theme-border-secondary transition-colors focus:outline-none w-full truncate"
      >
        {options.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>
      <ChevronDown className="w-3.5 h-3.5 theme-text-secondary absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
    </div>
  );
}
