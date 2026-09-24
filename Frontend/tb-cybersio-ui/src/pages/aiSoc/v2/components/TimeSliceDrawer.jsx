import { useState, useMemo, useEffect } from 'react';
import { X, ChevronDown, Loader2 } from 'lucide-react';
import { SeverityBadge, formatIST } from './ui';
import { api } from '../api';
import { mapAlert } from '../adapter';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
const severityLabels = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low'
};
function filterScopedByServer(filter) {
  if (!filter) return false;
  return Boolean(
    filter.severity ||
      filter.severities?.length ||
      filter.module ||
      filter.kpiKey ||
      filter.entity ||
      filter.detector ||
      filter.mitre ||
      filter.mitreTechniques?.length
  );
}
export function TimeSliceDrawer({
  open,
  onClose,
  title,
  subtitle,
  filter,
  range,
  alerts,
  windowTotal,
  onAlertClick
}) {
  const [severityFilter, setSeverityFilter] = useState('all');
  const [detectorFilter, setDetectorFilter] = useState('all');
  const [fetched, setFetched] = useState([]);
  const [osTotal, setOsTotal] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [pageSize, setPageSize] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!open) return;
    setSeverityFilter(filter?.severity || 'all');
    // filter.detector is a drill token (e.g. "privilege"), not an exact detector_name — API already filters.
    setDetectorFilter('all');
    setPage(1);
  }, [open, filter, range]);
  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError(null);
    const mapRows = rows => rows.map(mapAlert);
    api
      .alertsPage(range, {
        page,
        limit: 100,
        module: filter?.module,
        mitre: filter?.mitre,
        mitreTechniques: filter?.mitreTechniques,
        entity: filter?.entity,
        kpiKey: filter?.kpiKey,
        severity: filter?.severity,
        severities: filter?.severities,
        detector: filter?.detector,
      })
      .then(({ items, pagination }) => {
        setPageSize(items.length);
        setFetched(mapRows(items));
        setOsTotal(pagination.total ?? items.length);
        setTotalPages(Math.max(1, pagination.totalPages || 1));
      })
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load alerts'))
      .finally(() => setLoading(false));
  }, [open, filter, range, page]);
  const serverScoped = fetched.length > 0 && filterScopedByServer(filter);
  const pool = useMemo(() => {
    const base = fetched.length ? fetched : alerts;
    return base.filter(a => {
      if (!serverScoped) {
        if (filter?.module && a.module !== filter.module) return false;
        if (filter?.severities?.length) {
          if (!filter.severities.includes(a.severity)) return false;
        } else if (filter?.severity && a.severity !== filter.severity) return false;
        if (filter?.detector) {
          const d = String(filter.detector).toLowerCase();
          if (!(a.detector || "").toLowerCase().includes(d)) return false;
        }
      }
      if (filter?.mitre && !fetched.length) {
        const t = a.mitreTechnique || '';
        const m = filter.mitre;
        const tactic = a.mitreTactic || '';
        const norm = (s) => String(s || '').toLowerCase().replace(/[\s_]+/g, '-');
        const techIds = filter.mitreTechniques || [];
        const techHit =
          techIds.some((id) => t === id || t.startsWith(`${id}.`)) ||
          techIds.includes(t);
        if (
          !techHit &&
          t !== m &&
          !t.startsWith(`${m}.`) &&
          tactic !== m &&
          norm(tactic) !== norm(m)
        ) {
          return false;
        }
      }
      if (filter?.entity) {
        const e = filter.entity.toLowerCase();
        if (!a.entity.toLowerCase().includes(e) && a.user?.toLowerCase() !== e && a.host?.toLowerCase() !== e) {
          return false;
        }
      }
      return true;
    });
  }, [alerts, fetched, filter, serverScoped]);
  const filtered = useMemo(() => {
    return pool.filter(a => {
      if (severityFilter !== 'all' && a.severity !== severityFilter) return false;
      if (detectorFilter !== 'all' && a.detector !== detectorFilter) return false;
      return true;
    });
  }, [pool, severityFilter, detectorFilter]);
  const detectors = useMemo(() => Array.from(new Set(pool.map(a => a.detector))).sort(), [pool]);
  const uiNarrowed = severityFilter !== 'all' || detectorFilter !== 'all';
  const livePage =
    fetched.length > 0 && severityFilter === 'all' && detectorFilter === 'all';
  const headlineCount = uiNarrowed
    ? filtered.length
    : serverScoped
      ? osTotal != null
        ? osTotal
        : filtered.length
      : livePage
        ? filtered.length
        : osTotal != null
          ? osTotal
          : filtered.length;
  const headerLine =
    livePage && !serverScoped
      ? osTotal != null && osTotal !== filtered.length
        ? `${filtered.length} on this page · ${osTotal} in window`
        : `${filtered.length} alert${filtered.length === 1 ? '' : 's'} on this page`
      : osTotal != null
        ? `${osTotal} detection${osTotal === 1 ? '' : 's'} in window`
        : subtitle;
  if (!open) return null;
  return /*#__PURE__*/_jsxs(_Fragment, {
    children: [/*#__PURE__*/_jsx("div", {
      className: "fixed inset-0 bg-black/50 backdrop-blur-sm z-50",
      onClick: onClose
    }), /*#__PURE__*/_jsxs("div", {
      className: "fixed right-0 top-0 bottom-0 w-full max-w-lg bg-slate-950 border-l border-white/10 z-50 overflow-y-auto shadow-2xl",
      children: [/*#__PURE__*/_jsxs("div", {
        className: "sticky top-0 bg-slate-950/95 backdrop-blur-md border-b border-white/10 px-5 py-3 z-10",
        children: [/*#__PURE__*/_jsxs("div", {
          className: "flex items-center justify-between mb-1",
          children: [/*#__PURE__*/_jsx("h2", {
            className: "text-sm font-semibold text-white",
            children: title
          }), /*#__PURE__*/_jsx("button", {
            onClick: onClose,
            className: "p-1 rounded-md hover:bg-white/10 transition-colors",
            children: /*#__PURE__*/_jsx(X, {
              className: "w-4 h-4 text-slate-400"
            })
          })]
        }), (headerLine || subtitle) && /*#__PURE__*/_jsx("p", {
          className: "text-xs text-slate-500",
          children: headerLine || subtitle
        }), filter && /*#__PURE__*/_jsxs("div", {
          className: "flex flex-wrap gap-1.5 mt-2",
          children: [filter.module && /*#__PURE__*/_jsx(FilterChip, {
            label: filter.module.replace(/_/g, ' ')
          }), filter.kpiKey && /*#__PURE__*/_jsx(FilterChip, {
            label: filter.kpiKey
          }), filter.severities?.length && /*#__PURE__*/_jsx(FilterChip, {
            label: `sev: ${filter.severities.join('+')}`
          }), filter.severity && /*#__PURE__*/_jsx(FilterChip, {
            label: severityLabels[filter.severity]
          }), filter.mitre && /*#__PURE__*/_jsx(FilterChip, {
            label: filter.mitre
          }), filter.entity && /*#__PURE__*/_jsx(FilterChip, {
            label: filter.entity
          }), filter.detector && /*#__PURE__*/_jsx(FilterChip, {
            label: `detector: ${filter.detector}`
          })]
        })]
      }), /*#__PURE__*/_jsxs("div", {
        className: "p-5 space-y-4",
        children: [/*#__PURE__*/_jsxs("div", {
          className: "flex items-center gap-2 text-sm",
          children: [loading ? /*#__PURE__*/_jsx(Loader2, {
            className: "w-5 h-5 text-sky-400 animate-spin"
          }) : /*#__PURE__*/_jsx("span", {
            className: "text-2xl font-bold text-white tabular-nums",
            children: headlineCount
          }), /*#__PURE__*/_jsx("span", {
            className: "text-slate-400",
            children: livePage && !serverScoped
              ? "on this page"
              : serverScoped && !uiNarrowed
                ? "in window"
                : "alerts found"
          })]
        }), error && /*#__PURE__*/_jsx("p", {
          className: "text-xs text-red-400",
          children: error
        }), /*#__PURE__*/_jsxs("div", {
          className: "flex items-center gap-2 flex-wrap",
          children: [/*#__PURE__*/_jsx(FilterSelect, {
            value: severityFilter,
            onChange: v => setSeverityFilter(v),
            options: [['all', 'All Severities'], ['critical', 'Critical'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']]
          }), /*#__PURE__*/_jsx(FilterSelect, {
            value: detectorFilter,
            onChange: setDetectorFilter,
            options: [['all', 'All Detectors'], ...detectors.map(d => [d, d])],
            wide: true
          })]
        }), /*#__PURE__*/_jsx("div", {
          className: "space-y-1.5",
          children: loading && filtered.length === 0 ? /*#__PURE__*/_jsx("div", {
            className: "text-center py-12 text-slate-500 text-sm",
            children: "Loading alerts\u2026"
          }) : filtered.length === 0 ? /*#__PURE__*/_jsx("div", {
            className: "text-center py-12 text-slate-500 text-sm",
            children: "No alerts match these filters"
          }) : filtered.map(alert => /*#__PURE__*/_jsxs("button", {
            onClick: () => onAlertClick(alert),
            className: "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors group text-left",
            children: [/*#__PURE__*/_jsx(SeverityBadge, {
              severity: alert.severity,
              size: "xs"
            }), /*#__PURE__*/_jsx("span", {
              className: "text-[10px] text-slate-500 tabular-nums w-12 shrink-0",
              children: formatIST(alert.timestamp).split(' ')[0]
            }), /*#__PURE__*/_jsx("span", {
              className: "text-xs text-slate-200 flex-1 truncate group-hover:text-sky-400 transition-colors",
              children: alert.title
            }), /*#__PURE__*/_jsx("span", {
              className: "text-[10px] text-slate-500 shrink-0 max-w-[100px] truncate",
              children: alert.entity
            })]
          }, alert.id))
        }), totalPages > 1 && /*#__PURE__*/_jsxs("div", {
          className: "flex items-center justify-between gap-2 pt-2 border-t border-white/5",
          children: [/*#__PURE__*/_jsx("button", {
            type: "button",
            disabled: loading || page <= 1,
            onClick: () => setPage(p => Math.max(1, p - 1)),
            className: "text-xs px-3 py-1.5 rounded-md bg-white/5 text-slate-300 disabled:opacity-40 hover:bg-white/10",
            children: "Previous"
          }), /*#__PURE__*/_jsxs("span", {
            className: "text-[10px] text-slate-500 tabular-nums",
            children: ["Page ", page, " of ", totalPages]
          }), /*#__PURE__*/_jsx("button", {
            type: "button",
            disabled: loading || page >= totalPages,
            onClick: () => setPage(p => Math.min(totalPages, p + 1)),
            className: "text-xs px-3 py-1.5 rounded-md bg-white/5 text-slate-300 disabled:opacity-40 hover:bg-white/10",
            children: "Next"
          })]
        }), /*#__PURE__*/_jsxs("div", {
          className: "text-center text-[10px] text-slate-600 pt-2 border-t border-white/5",
          children: [
            'Showing ',
            filtered.length,
            fetched.length ? ` of ${pageSize} on page ${page}` : ' on this page',
            osTotal != null ? ` · ${osTotal} total in window` : '',
            windowTotal != null && !filterScopedByServer(filter)
              ? ` · ${windowTotal} in dashboard window`
              : '',
            fetched.length ? ' (live)' : '',
          ]
        })]
      })]
    })]
  });
}
function FilterChip({
  label
}) {
  return /*#__PURE__*/_jsx("span", {
    className: "text-[10px] px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-300 border border-sky-500/20 capitalize",
    children: label
  });
}
function FilterSelect({
  value,
  onChange,
  options,
  wide
}) {
  return /*#__PURE__*/_jsxs("div", {
    className: `relative ${wide ? 'max-w-[200px]' : ''}`,
    children: [/*#__PURE__*/_jsx("select", {
      value: value,
      onChange: e => onChange(e.target.value),
      className: "appearance-none bg-slate-800 text-slate-200 text-xs font-medium px-3 py-2 pr-8 rounded-md border border-white/10 cursor-pointer hover:border-white/20 transition-colors focus:outline-none w-full",
      children: options.map(([v, label]) => /*#__PURE__*/_jsx("option", {
        value: v,
        children: label
      }, v))
    }), /*#__PURE__*/_jsx(ChevronDown, {
      className: "w-3 h-3 text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
    })]
  });
}