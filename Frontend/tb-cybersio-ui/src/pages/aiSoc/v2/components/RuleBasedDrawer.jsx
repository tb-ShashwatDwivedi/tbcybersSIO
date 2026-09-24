import { useEffect, useState, useRef } from "react";
import { Loader2 } from "lucide-react";
import { DrawerTitleBar, DrawerPagination } from "./ui";
import { fetchThreatHuntingAlerts } from "../../../../components/api/apiHelpers";
import { rangeToIsoFrom } from "../api";

const PAGE_SIZE = 100;

function pickTimestamp(row) {
  return (
    row?.timestamp ||
    row?.["@timestamp"] ||
    row?._source?.timestamp ||
    row?._source?.["@timestamp"] ||
    row?.fields?.timestamp?.[0] ||
    null
  );
}

function formatTs(timestamp) {
  if (!timestamp) return "—";
  try {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return String(timestamp);
    return date.toLocaleString("en-GB", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    return String(timestamp);
  }
}

function levelTone(level) {
  const n = Number(level);
  if (!Number.isFinite(n)) return "theme-text-primary";
  if (n >= 12) return "text-red-400";
  if (n >= 7) return "text-orange-400";
  if (n >= 4) return "text-amber-400";
  return "theme-text-secondary";
}

function fmtVal(v) {
  if (v == null || v === "") return "—";
  if (Array.isArray(v)) return v.length ? v.join(", ") : "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function DetailRow({ label, value }) {
  if (value == null || value === "" || value === "—") return null;
  return (
    <div className="grid grid-cols-[140px_1fr] gap-2 py-1.5 border-b theme-border-primary/60 last:border-0">
      <dt className="text-[11px] theme-text-tertiary truncate" title={label}>
        {label}
      </dt>
      <dd className="text-xs theme-text-primary break-words whitespace-pre-wrap">
        {fmtVal(value)}
      </dd>
    </div>
  );
}

function DetailSection({ title, children }) {
  return (
    <section className="rounded-lg border theme-border-primary overflow-hidden">
      <h3 className="text-[10px] font-semibold uppercase tracking-wider theme-text-secondary px-3 py-2 theme-bg-primary border-b theme-border-primary">
        {title}
      </h3>
      <dl className="px-3 py-1">{children}</dl>
    </section>
  );
}

/** SIEM-style full event detail (rule / agent / log / compliance). */
function RuleAlertDetail({ event, onBack, onClose }) {
  const src = event?._source && !event?.rule ? event._source : event;
  const rule = src?.rule || {};
  const agent = src?.agent || {};
  const decoder = src?.decoder || {};
  const data = src?.data || {};
  const manager = src?.manager || {};
  const predecoder = src?.predecoder || {};
  const input = src?.input || {};

  const title = rule.description || "Rule alert detail";

  return (
    <>
      <div className="sticky top-0 theme-bg-secondary backdrop-blur-md border-b theme-border-primary px-5 py-3 z-10">
        <DrawerTitleBar title={title} onClose={onClose} onBack={onBack} />
        <div className="flex flex-wrap items-center gap-2 mt-2">
          {rule.level != null && (
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-md tabular-nums ${levelTone(rule.level)} bg-black/5 dark:bg-white/5`}
            >
              level {rule.level}
            </span>
          )}
          {rule.id != null && (
            <span className="text-[10px] theme-text-secondary tabular-nums">
              rule.id {rule.id}
            </span>
          )}
          {src?.id && (
            <span className="text-[10px] theme-text-tertiary truncate max-w-[200px]" title={src.id}>
              id {src.id}
            </span>
          )}
        </div>
      </div>

      <div className="p-5 space-y-3">
        <DetailSection title="Overview">
          <DetailRow label="timestamp" value={formatTs(pickTimestamp(src))} />
          <DetailRow label="location" value={src?.location} />
          <DetailRow label="input.type" value={input?.type} />
          <DetailRow label="manager.name" value={manager?.name} />
        </DetailSection>

        <DetailSection title="Agent">
          <DetailRow label="agent.name" value={agent?.name} />
          <DetailRow label="agent.id" value={agent?.id} />
          <DetailRow label="agent.ip" value={agent?.ip} />
        </DetailSection>

        <DetailSection title="Rule">
          <DetailRow label="rule.id" value={rule?.id} />
          <DetailRow label="rule.level" value={rule?.level} />
          <DetailRow label="rule.description" value={rule?.description} />
          <DetailRow label="rule.firedtimes" value={rule?.firedtimes} />
          <DetailRow label="rule.groups" value={rule?.groups} />
          <DetailRow label="rule.pci_dss" value={rule?.pci_dss} />
          <DetailRow label="rule.gdpr" value={rule?.gdpr} />
          <DetailRow label="rule.hipaa" value={rule?.hipaa} />
          <DetailRow label="rule.nist_800_53" value={rule?.nist_800_53} />
          <DetailRow label="rule.tsc" value={rule?.tsc} />
          <DetailRow label="rule.mitre" value={rule?.mitre} />
          <DetailRow label="rule.mail" value={rule?.mail != null ? String(rule.mail) : null} />
        </DetailSection>

        <DetailSection title="Decoder">
          <DetailRow label="decoder.name" value={decoder?.name} />
          <DetailRow label="decoder.parent" value={decoder?.parent} />
        </DetailSection>

        <DetailSection title="Predecoder">
          <DetailRow label="predecoder.hostname" value={predecoder?.hostname} />
          <DetailRow label="predecoder.timestamp" value={predecoder?.timestamp} />
          <DetailRow label="predecoder.program_name" value={predecoder?.program_name} />
        </DetailSection>

        {data && typeof data === "object" && Object.keys(data).length > 0 && (
          <DetailSection title="Data">
            {Object.entries(data).map(([k, v]) => (
              <DetailRow key={k} label={`data.${k}`} value={v} />
            ))}
          </DetailSection>
        )}

        {src?.full_log && (
          <DetailSection title="Full log">
            <pre className="text-[11px] theme-text-primary whitespace-pre-wrap break-words font-mono leading-relaxed py-2">
              {src.full_log}
            </pre>
          </DetailSection>
        )}

        <DetailSection title="Raw event">
          <pre className="text-[10px] theme-text-secondary whitespace-pre-wrap break-words font-mono leading-relaxed py-2 max-h-64 overflow-y-auto">
            {JSON.stringify(src, null, 2)}
          </pre>
        </DetailSection>
      </div>
    </>
  );
}

export function RuleBasedDrawer({ open, onClose, onBack, range, totalHint }) {
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(null);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setPage(0);
    setSelected(null);
  }, [open, range]);

  // Page change → scroll drawer to top (Next / Prev / jump).
  useEffect(() => {
    if (!open || selected) return;
    panelRef.current?.scrollTo?.({ top: 0, behavior: "smooth" });
  }, [page, open, selected]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    const date_to = new Date().toISOString();
    const date_from = rangeToIsoFrom(range || "24h");
    fetchThreatHuntingAlerts(date_from, date_to, { page, limit: PAGE_SIZE })
      .then(({ items, total: t, pagination }) => {
        if (cancelled) return;
        setRows(items);
        setTotal(t);
        setTotalPages(
          Math.max(1, pagination.totalPages || Math.ceil(t / PAGE_SIZE) || 1)
        );
      })
      .catch((e) => {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Failed to load rule alerts");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, range, page]);

  if (!open) return null;

  const headline = total != null ? total : totalHint;
  const subtitle =
    headline != null
      ? `${Number(headline).toLocaleString("en-IN")} SIEM rule hits · ${range || "24h"} window`
      : `SIEM rule hits · ${range || "24h"} window`;

  const listBack = selected
    ? () => setSelected(null)
    : onBack;

  return (
    <>
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className="fixed right-0 top-0 bottom-0 w-full max-w-3xl theme-bg-secondary border-l theme-border-primary z-50 overflow-y-auto shadow-2xl"
      >
        {selected ? (
          <RuleAlertDetail
            event={selected}
            onBack={() => setSelected(null)}
            onClose={onClose}
          />
        ) : (
          <>
            <div className="sticky top-0 theme-bg-secondary backdrop-blur-md border-b theme-border-primary px-5 py-3 z-10">
              <DrawerTitleBar
                title="Rule-based Alerts"
                onClose={onClose}
                onBack={listBack}
              />
              <p className="text-xs theme-text-secondary mt-1">{subtitle}</p>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm">
                {loading && rows.length === 0 ? (
                  <Loader2 className="w-5 h-5 text-violet-400 animate-spin" />
                ) : (
                  <span className="text-2xl font-bold theme-text-primary tabular-nums">
                    {headline != null
                      ? Number(headline).toLocaleString("en-IN")
                      : "—"}
                  </span>
                )}
                <span className="theme-text-secondary">in window</span>
                <span className="text-[10px] theme-text-tertiary ml-auto">
                  {PAGE_SIZE}/page
                </span>
              </div>

              {error && <p className="text-xs text-red-400">{error}</p>}

              <div className="rounded-lg border theme-border-primary overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs min-w-[640px]">
                    <thead>
                      <tr className="theme-text-secondary text-[10px] uppercase tracking-wide border-b theme-border-primary theme-bg-primary">
                        <th className="text-left font-medium px-3 py-2.5 whitespace-nowrap">
                          timestamp
                        </th>
                        <th className="text-left font-medium px-3 py-2.5 whitespace-nowrap">
                          agent.name
                        </th>
                        <th className="text-left font-medium px-3 py-2.5">
                          rule.description
                        </th>
                        <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">
                          rule.level
                        </th>
                        <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">
                          rule.id
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading && rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-3 py-12 text-center theme-text-secondary"
                          >
                            Loading rule alerts…
                          </td>
                        </tr>
                      ) : rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-3 py-12 text-center theme-text-secondary"
                          >
                            No rule alerts in this window
                          </td>
                        </tr>
                      ) : (
                        rows.map((row, i) => {
                          const agent =
                            row?.agent?.name ||
                            row?._source?.agent?.name ||
                            "—";
                          const desc =
                            row?.rule?.description ||
                            row?._source?.rule?.description ||
                            "—";
                          const level =
                            row?.rule?.level ??
                            row?._source?.rule?.level ??
                            "—";
                          const ruleId =
                            row?.rule?.id || row?._source?.rule?.id || "—";
                          const key =
                            row?.id || `${pickTimestamp(row)}-${ruleId}-${i}`;
                          return (
                            <tr
                              key={key}
                              role="button"
                              tabIndex={0}
                              onClick={() => setSelected(row)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  setSelected(row);
                                }
                              }}
                              className="border-b theme-border-primary last:border-0 hover:theme-bg-tertiary cursor-pointer transition-colors"
                            >
                              <td className="px-3 py-2.5 theme-text-secondary tabular-nums whitespace-nowrap align-top">
                                {formatTs(pickTimestamp(row))}
                              </td>
                              <td className="px-3 py-2.5 theme-text-primary font-medium whitespace-nowrap align-top">
                                {agent}
                              </td>
                              <td className="px-3 py-2.5 theme-text-primary align-top">
                                <span className="line-clamp-2 group-hover:text-violet-400">
                                  {desc}
                                </span>
                              </td>
                              <td
                                className={`px-3 py-2.5 text-right tabular-nums font-semibold whitespace-nowrap align-top ${levelTone(level)}`}
                              >
                                {level}
                              </td>
                              <td className="px-3 py-2.5 text-right theme-text-secondary tabular-nums whitespace-nowrap align-top">
                                {ruleId}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <DrawerPagination
                page={page + 1}
                totalPages={totalPages}
                loading={loading}
                scrollRef={panelRef}
                onChange={(p1) => setPage(p1 - 1)}
              />
            </div>
          </>
        )}
      </div>
    </>
  );
}
