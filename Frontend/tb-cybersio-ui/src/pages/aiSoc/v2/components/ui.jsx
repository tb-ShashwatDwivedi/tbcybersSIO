import { createContext, useContext, useEffect, useState } from "react";
import { ChevronLeft, X } from "lucide-react";

/** Description of the KPI that opened the top drawer; DrawerTitleBar renders it under the title. */
export const DrawerInfoContext = createContext("");

export const severityConfig = {
  critical: {
    label: "CRITICAL",
    color: "text-red-300",
    bg: "bg-red-500/15",
    border: "border-red-500/40",
    dot: "bg-red-500",
  },
  high: {
    label: "HIGH",
    color: "text-orange-300",
    bg: "bg-orange-500/15",
    border: "border-orange-500/40",
    dot: "bg-orange-500",
  },
  medium: {
    label: "MEDIUM",
    color: "text-yellow-300",
    bg: "bg-yellow-500/15",
    border: "border-yellow-500/40",
    dot: "bg-yellow-500",
  },
  low: {
    label: "LOW",
    color: "text-blue-300",
    bg: "bg-blue-500/15",
    border: "border-blue-500/40",
    dot: "bg-blue-500",
  },
  informational: {
    label: "INFO",
    color: "text-sky-300",
    bg: "bg-sky-500/15",
    border: "border-sky-500/40",
    dot: "bg-sky-500",
  },
};
function normalizeSeverity(severity) {
  const x = String(severity || "medium").toLowerCase();
  if (severityConfig[x]) return x;
  if (x === "info") return "informational";
  return "medium";
}

export function SeverityBadge({ severity, size = "sm" }) {
  const c = severityConfig[normalizeSeverity(severity)];
  const padding =
    size === "xs" ? "px-1.5 py-0.5 text-[9px]" : "px-2 py-0.5 text-[10px]";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded font-bold tracking-wider border ${c.bg} ${c.color} ${c.border} ${padding}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${c.dot}`} />
      {c.label}
    </span>
  );
}
export function StatusBadge({ status }) {
  if (status === "active") {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-bold tracking-wider rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
        ACTIVE
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-bold tracking-wider rounded theme-bg-tertiary theme-text-secondary border theme-border-primary">
      CLOSED
    </span>
  );
}
export function timeAgo(iso) {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const hours = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  if (hours >= 1) return `${hours}h ago`;
  if (mins >= 1) return `${mins}m ago`;
  if (secs < 15) return "just now";
  return `${secs}s ago`;
}
export function formatIST(iso) {
  const d = new Date(iso);
  return (
    d.toLocaleTimeString("en-IN", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Kolkata",
    }) + " IST"
  );
}
export function formatClock(d) {
  const dateStr = d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const timeStr = d.toLocaleTimeString("en-IN", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
  return `${dateStr} ${timeStr}`;
}

/** Sticky drawer title row with optional Back for nested drill-down. */
export function DrawerTitleBar({ title, onClose, onBack }) {
  const info = useContext(DrawerInfoContext);
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 min-w-0">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="p-1 rounded-md hover:theme-bg-tertiary shrink-0"
              aria-label="Back"
              title="Back"
            >
              <ChevronLeft className="w-4 h-4 theme-text-secondary" />
            </button>
          ) : null}
          {typeof title === "string" ? (
            <h2 className="text-sm font-semibold theme-text-primary truncate" title={title}>
              {title}
            </h2>
          ) : (
            title
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md hover:theme-bg-tertiary shrink-0"
          aria-label="Close"
        >
          <X className="w-4 h-4 theme-text-secondary" />
        </button>
      </div>
      {info ? (
        <p className="text-[11px] theme-text-tertiary leading-relaxed mt-1.5 max-w-prose">
          {info}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Prev / page jump / Next. `page` is 1-based.
 * ≤50 pages → select; more → number input (capped to totalPages).
 * Pass `scrollRef` (drawer panel) to jump scroll to top on page change.
 */
export function DrawerPagination({ page, totalPages, loading, onChange, scrollRef }) {
  const [draft, setDraft] = useState(String(page));
  useEffect(() => {
    setDraft(String(page));
  }, [page]);

  if (totalPages <= 1) return null;

  const scrollTop = () => {
    const el = scrollRef?.current;
    if (el && typeof el.scrollTo === "function") {
      el.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const go = (n) => {
    const clamped = Math.min(totalPages, Math.max(1, n));
    if (clamped === page) return;
    onChange(clamped);
    // Next frame so new content can mount, then pin to top.
    requestAnimationFrame(() => scrollTop());
  };

  const commitDraft = () => {
    const n = parseInt(String(draft).trim(), 10);
    if (!Number.isFinite(n)) {
      setDraft(String(page));
      return;
    }
    go(n);
    setDraft(String(Math.min(totalPages, Math.max(1, n))));
  };

  const useSelect = totalPages <= 50;

  return (
    <div className="flex items-center justify-between gap-2 pt-2 border-t theme-border-primary">
      <button
        type="button"
        disabled={loading || page <= 1}
        onClick={() => go(page - 1)}
        className="text-xs px-3 py-1.5 rounded-md v2-fill-subtle theme-text-secondary disabled:opacity-40 hover:theme-bg-tertiary"
      >
        Previous
      </button>

      <div className="flex items-center gap-1.5 text-[11px] theme-text-secondary">
        <span className="hidden sm:inline">Page</span>
        {useSelect ? (
          <select
            value={page}
            disabled={loading}
            onChange={(e) => go(Number(e.target.value))}
            className="appearance-none theme-bg-tertiary theme-text-primary text-xs font-medium px-2 py-1 rounded-md border theme-border-primary tabular-nums cursor-pointer disabled:opacity-40 focus:outline-none"
            aria-label="Jump to page"
          >
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        ) : (
          <input
            type="number"
            min={1}
            max={totalPages}
            value={draft}
            disabled={loading}
            onChange={(e) => {
              const raw = e.target.value;
              if (raw === "" || raw === "-") {
                setDraft(raw);
                return;
              }
              const n = parseInt(raw, 10);
              if (!Number.isFinite(n)) {
                setDraft(raw);
                return;
              }
              if (n > totalPages) {
                setDraft(String(totalPages));
                return;
              }
              if (n < 1) {
                setDraft("1");
                return;
              }
              setDraft(String(n));
            }}
            onBlur={commitDraft}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitDraft();
              }
              if (e.key.length === 1 && /\d/.test(e.key)) {
                const el = e.currentTarget;
                const start = el.selectionStart ?? draft.length;
                const end = el.selectionEnd ?? draft.length;
                const next = draft.slice(0, start) + e.key + draft.slice(end);
                const n = parseInt(next, 10);
                if (Number.isFinite(n) && n > totalPages) {
                  e.preventDefault();
                  setDraft(String(totalPages));
                }
              }
            }}
            className="w-16 theme-bg-tertiary theme-text-primary text-xs font-medium px-1.5 py-1 rounded-md border theme-border-primary tabular-nums text-center disabled:opacity-40 focus:outline-none focus:border-sky-500/50"
            aria-label="Jump to page"
          />
        )}
        <span className="tabular-nums">
          of {totalPages.toLocaleString("en-IN")}
        </span>
      </div>

      <button
        type="button"
        disabled={loading || page >= totalPages}
        onClick={() => go(page + 1)}
        className="text-xs px-3 py-1.5 rounded-md v2-fill-subtle theme-text-secondary disabled:opacity-40 hover:theme-bg-tertiary"
      >
        Next
      </button>
    </div>
  );
}
