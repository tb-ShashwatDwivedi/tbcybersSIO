import { useState, useEffect, useMemo } from "react";
import {
  AlertCircle,
  Target,
  Crosshair,
  Link2,
  Gavel,
  BellOff,
  Check,
} from "lucide-react";
import { SeverityBadge, StatusBadge, formatIST, DrawerTitleBar } from "../../v2/components/ui";
import { api } from "../api";
import { mapAlert } from "../adapter";
const VERDICTS = [
  { id: "tp", label: "True Positive" },
  { id: "fp", label: "False Positive" },
  { id: "benign", label: "Benign" },
  { id: "expected", label: "Expected" },
  { id: "suspicious", label: "Suspicious" },
];
function basename(path) {
  const s = path.replace(/\\\\/g, "\\");
  const parts = s.split(/[/\\]/);
  return parts[parts.length - 1] || path;
}
function isMitreId(value) {
  return /^T\d{4}(?:\.\d{3})?$/i.test(String(value || "").trim());
}
function parseMitre(raw) {
  if (!raw)
    return {
      technique: "—",
      tactic: "—",
    };
  const parts = raw.split("·").map((s) => s.trim());
  if (parts.length >= 2)
    return {
    technique: parts[0],
      tactic: parts.slice(1).join(" · "),
  };
  return {
    technique: raw,
    tactic: "—",
  };
}
function riskLevel(score) {
  if (score >= 80) return "Critical";
  if (score >= 60) return "High";
  if (score >= 40) return "Medium";
  return "Low";
}
function formatRiskLevelLabel(level) {
  const s = String(level || "")
    .trim()
    .toLowerCase();
  if (!s) return null;
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function alertTitleFromDetail(detail, det) {
  const raw = detail.summary || det.reason || det.detector_name || "Security alert";
  const s = String(raw).trim();
  const end = s.search(/\.\s+/);
  return end >= 0 ? s.slice(0, end).trim() : s;
}

function alertFromDetail(detail) {
  if (!detail) return null;
  const det = detail.detection || {};
  const id = detail.id || det.id;
  if (!id) return null;
  const sev = String(det.severity || "medium").toLowerCase();
  return {
    id,
    severity: ["critical", "high", "medium", "low"].includes(sev) ? sev : "medium",
    title: alertTitleFromDetail(detail, det),
    status: detail.analyst_verdict || det.reviewed ? "closed" : "active",
    entity: det.entity_value,
    entityType: det.entity_type,
    host: det.entity_type === "host" ? det.entity_value : undefined,
    user: det.entity_type === "user" ? det.entity_value : undefined,
    detector: det.detector_name,
    module: det.module,
    score: Math.round(Number(det.score) || 0),
  };
}
function entityLabel(type) {
  if (type === "user") return "User";
  if (type === "host") return "Host";
  if (type === "process" || type === "process_path") return "Process";
  if (type === "source_ip" || type === "ip") return "Source IP";
  return "Entity";
}
function showDetailValue(value) {
  const n = Number(value);
  return !(Number.isFinite(n) && n === 0);
}

function uniqueEvidence(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = item.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
export function ReviewDrawer({
  open,
  range,
  onClose,
  onBack,
  alert,
  kpiTitle,
  mitreFilter,
  entity,
  entityType,
  onVerdictSaved,
  onRelatedAlertClick,
}) {
  const [verdict, setVerdict] = useState(null);
  const [analystNote, setAnalystNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveOk, setSaveOk] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [filteredAlerts, setFilteredAlerts] = useState([]);
  const [relatedAlerts, setRelatedAlerts] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const activeId = selectedId || alert?.id;
  useEffect(() => {
    setVerdict(null);
    setAnalystNote("");
    setSaving(false);
    setSaveOk(null);
    setSaveError(null);
    setDetail(null);
    setError(null);
    setFilteredAlerts([]);
    setRelatedAlerts([]);
    setSelectedId(null);
    if (!open) return;
    if (mitreFilter) {
      setLoading(true);
      api
        .alertsPage(range, {
          mitre: mitreFilter,
          page: 1,
          limit: 100,
        })
        .then(({ items }) => items)
        .then((rows) => {
        const mapped = rows.map(mapAlert);
        setFilteredAlerts(mapped);
        setSelectedId(mapped[0]?.id || null);
          if (!mapped.length)
            setError(`No alerts tagged ${mitreFilter} in this window`);
        })
        .catch((e) =>
          setError(e instanceof Error ? e.message : "Failed to load alerts"),
        )
        .finally(() => setLoading(false));
      return;
    }
    if (!alert?.id && entity && !isMitreId(entity)) {
      setLoading(true);
      api
        .alertsPage(range, {
          entity,
          page: 1,
          limit: 100,
        })
        .then(({ items }) => items)
        .then((rows) => {
        const mapped = rows.map(mapAlert);
        setFilteredAlerts(mapped);
        setSelectedId(mapped[0]?.id || null);
          if (!mapped.length)
            setError(`No alerts for ${entity} in this window`);
        })
        .catch((e) =>
          setError(e instanceof Error ? e.message : "Failed to load alerts"),
        )
        .finally(() => setLoading(false));
      return;
    }
    if (alert?.id) {
      setSelectedId(alert.id);
    }
  }, [alert?.id, entity, mitreFilter, open, range]);
  useEffect(() => {
    if (!open || !activeId) {
      setDetail(null);
      return;
    }
    setLoading(true);
    setError(null);
    api
      .alert(activeId, range)
      .then(setDetail)
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Failed to load alert"),
      )
      .finally(() => setLoading(false));
  }, [open, range, activeId]);

  const detailId = detail?.id || detail?.detection?.id;
  const relatedMitreParent = detail?.howFired?.mitre?.split("·")[0]?.trim()?.split(".")[0];
  const relatedEntity = detail?.detection?.entity_value;

  useEffect(() => {
    if (!open || !detailId) {
      setRelatedAlerts([]);
      return;
    }
    const query = mitreFilter
      ? { mitre: mitreFilter, page: 1, limit: 8 }
      : relatedMitreParent
        ? { mitreTechniques: [relatedMitreParent], page: 1, limit: 8 }
        : relatedEntity
          ? { entity: relatedEntity, page: 1, limit: 8 }
          : null;
    if (!query) {
      setRelatedAlerts([]);
      return;
    }
    let cancelled = false;
    api
      .alertsPage(range, query)
      .then(({ items }) => {
        if (cancelled) return;
        setRelatedAlerts(
          (items || [])
            .map(mapAlert)
            .filter((a) => a.id !== detailId)
            .slice(0, 4),
        );
      })
      .catch(() => {
        if (!cancelled) setRelatedAlerts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, range, mitreFilter, detailId, relatedMitreParent, relatedEntity]);

  const displayAlert = useMemo(() => alertFromDetail(detail), [detail]);
  if (!open) return null;
  if (!activeId && !kpiTitle && !entity && !mitreFilter) return null;
  const det = detail?.detection || {};
  const origins = detail?.origins;
  const primaryHost = origins?.hosts?.[0];
  const entityTypeRaw = String(det.entity_type || entityType || "");
  const snapshotEntity =
    String(det.entity_value || "") ||
    (entity && !isMitreId(entity) ? entity : "") ||
    "—";
  const processLabel =
    entityTypeRaw === "process" || entityTypeRaw === "process_path"
      ? basename(snapshotEntity)
      : snapshotEntity;
  const hostname =
    primaryHost?.name ||
    (entityTypeRaw === "host" ? snapshotEntity : "—");
  const sourceIp =
    origins?.ips?.[0]?.ip || primaryHost?.ip || "—";
  const user =
    origins?.users?.[0]?.name ||
    primaryHost?.users?.[0]?.name ||
    (entityTypeRaw === "user" ? snapshotEntity : "—");
  const entityRisk = detail?.entityRisk;
  const detectionScoreRaw = Number(det.score ?? NaN);
  const detectionScore = Number.isFinite(detectionScoreRaw)
    ? Math.round(detectionScoreRaw * 10) / 10
    : null;
  const score =
    entityRisk?.score != null
      ? Math.round(Number(entityRisk.score) * 10) / 10
      : detectionScore;
  const riskLevelLabel =
    formatRiskLevelLabel(entityRisk?.level) ||
    (score != null && !entityRisk ? riskLevel(score) : null) ||
    formatRiskLevelLabel(det.risk_level || det.severity);
  const dept = "—";
  const mitre = detail?.howFired?.mitre
    ? parseMitre(detail.howFired.mitre)
    : parseMitre(undefined);
  const evidence = uniqueEvidence(detail?.evidenceChips || []);
  const howLines = detail?.howFired?.lines?.length ? detail.howFired.lines : [];
  const whyFlagged =
    String(det.reason || "") || detail?.summary || howLines[0] || "—";
  const eventCount = origins?.events ?? 0;
  const confidencePct =
    det.confidence_score != null
      ? Math.round(Number(det.confidence_score))
      : null;
  const handleSave = async () => {
    const id = activeId || displayAlert?.id;
    if (!verdict || !id) return;
    setSaving(true);
    setSaveError(null);
    setSaveOk(null);
    const suppress = ["fp", "benign", "expected"].includes(verdict);
    try {
      const res = await api.submitReview(id, {
        verdict,
        note: analystNote,
        suppress,
        incident_id: detail?.incidentId || undefined,
      });
      setSaveOk(
        res?.dampensRisk
          ? "Saved. Next risk cycle will dampen this entity+detector."
          : "Saved. Verdict stored for learning / validated KPIs.",
      );
      onVerdictSaved?.();
      setTimeout(() => onClose(), 1200);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
        onClick={onClose}
      />
      <div className="fixed right-0 top-0 bottom-0 w-full max-w-xl theme-bg-secondary border-l theme-border-primary z-50 overflow-y-auto shadow-2xl">
        <div className="sticky top-0 theme-bg-secondary backdrop-blur-md border-b theme-border-primary px-5 py-3 z-10">
          <DrawerTitleBar
            title="Alert Investigation"
            onClose={onClose}
            onBack={onBack}
          />
        </div>
        <div className="p-5 space-y-5">
          {kpiTitle && (
            <div className="rounded-lg bg-sky-500/10 border border-sky-500/20 p-3">
              <div className="text-[10px] font-bold tracking-widest text-sky-400 uppercase mb-1">
                KPI Briefing
              </div>
              <p className="text-xs theme-text-secondary">
                Opened from <strong className="text-sky-300">{kpiTitle}</strong>
                {mitreFilter && filteredAlerts.length > 0
                  ? ` · ${filteredAlerts.length} matching alert${filteredAlerts.length === 1 ? "" : "s"}`
                  : ""}
                .
              </p>
            </div>
          )}
          {(mitreFilter || (entity && !isMitreId(entity))) &&
            filteredAlerts.length > 1 && (
              <div>
                <div className="text-[10px] font-bold tracking-widest theme-text-secondary uppercase mb-2">
                  {mitreFilter ? "Matching alerts" : `Alerts for ${entity}`}
                </div>
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {filteredAlerts.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSelectedId(a.id)}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors ${selectedId === a.id ? "bg-sky-500/15 border border-sky-500/30 text-sky-200" : "v2-fill-subtle hover:theme-bg-tertiary theme-text-secondary"}`}
                    >
                      <span className="font-medium truncate block" title={a.title || undefined}>
                        {a.title}
                      </span>
                      <span className="text-[10px] theme-text-secondary">
                        {a.entity}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          {loading && !detail && (
            <p className="text-xs theme-text-secondary">Loading alert detail…</p>
          )}
          {error && <p className="text-xs text-red-400">{error}</p>}
          {detail && displayAlert && (
            <div>
              <div className="flex items-center gap-2 mb-2">
                <SeverityBadge severity={displayAlert.severity} />
                <StatusBadge status={displayAlert.status} />
              </div>
              <h3 className="text-lg font-bold theme-text-primary">
                {displayAlert.title}
              </h3>
            </div>
          )}
          {detail && displayAlert && (
            <div className="rounded-lg border theme-border-primary theme-bg-primary p-4">
              <div className="text-[10px] font-bold tracking-widest theme-text-secondary uppercase mb-3">
                Entity Snapshot
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="col-span-2">
                  <span className="theme-text-secondary">
                    {entityLabel(entityTypeRaw)}:
                  </span>
                  <span className="theme-text-primary font-medium break-all">
                    {processLabel}
                  </span>
                </div>
                {entityTypeRaw && (
                  <div>
                    <span className="theme-text-secondary">Type: </span>
                    <span className="theme-text-primary">
                      {entityTypeRaw.replace(/_/g, " ")}
                    </span>
                  </div>
                )}
                {showDetailValue(score) && (
                  <div>
                    <span className="theme-text-secondary">Risk Score: </span>
                    <span
                      className={`font-bold ${score != null && score > 80 ? "text-red-400" : score != null && score > 60 ? "text-orange-400" : "theme-text-secondary"}`}
                    >
                      {score ?? "—"}
                    </span>
                  </div>
                )}
                <div>
                  <span className="theme-text-secondary">Risk Level: </span>
                  <span className="theme-text-primary">
                    {riskLevelLabel || "—"}
                  </span>
                </div>
                {/* {detectionScore != null &&
                  score != null &&
                  Math.abs(detectionScore - score) >= 1 && (
                    <div className="col-span-2">
                      <span className="theme-text-secondary">
                        This detection score:
                      </span>
                      <span className="theme-text-secondary tabular-nums">
                        {detectionScore}
                      </span>
                    </div>
                  )} */}
                {entityTypeRaw !== "user" && user !== "—" && (
                  <div>
                    <span className="theme-text-secondary">User: </span>
                    <span className="theme-text-primary">{user}</span>
                  </div>
                )}
                {hostname !== "—" && (
                  <div>
                    <span className="theme-text-secondary">Host: </span>
                    <span className="theme-text-primary font-mono">{hostname}</span>
                  </div>
                )}
                {sourceIp !== "—" && (
                  <div>
                    <span className="theme-text-secondary">Source IP: </span>
                    <span className="theme-text-primary font-mono">{sourceIp}</span>
                  </div>
                )}
                {dept !== "—" && (
                  <div>
                    <span className="theme-text-secondary">Department: </span>
                    <span className="theme-text-primary">{dept}</span>
                  </div>
                )}
              </div>
              <div className="mt-3 pt-3 border-t theme-border-primary">
                <div className="text-[10px] theme-text-secondary mb-1">
                  Why flagged:
                </div>
                <p className="text-xs theme-text-secondary leading-relaxed">
                  {whyFlagged}
                </p>
              </div>
            </div>
          )}
          {detail && displayAlert && (
            <>
              {det.module && (
                <div className="rounded-lg v2-fill-subtle p-3 text-xs">
                  <span className="theme-text-secondary block">Module</span>
                  <span className="theme-text-primary font-mono text-[11px]">
                    {String(det.module)}
                  </span>
                </div>
              )}
              <Section
                title="How It Fired"
                icon={<AlertCircle className="w-3.5 h-3.5 text-sky-400" />}
              >
                <ul className="text-xs theme-text-secondary leading-relaxed space-y-1 list-disc pl-4">
                  {howLines.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
                {detail?.howFired?.nextSteps?.length ? (
                  <div className="mt-3 pt-3 border-t theme-border-primary">
                    <div className="text-[10px] theme-text-secondary mb-1">
                      Next steps
                    </div>
                    <ul className="text-xs theme-text-secondary space-y-1 list-disc pl-4">
                      {detail.howFired.nextSteps.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </Section>
              {evidence.length > 0 && (
                <Section
                  title="Evidence"
                  icon={<Crosshair className="w-3.5 h-3.5 text-orange-400" />}
                >
                  <div className="flex flex-wrap gap-2">
                    {evidence.map((e, i) => (
                      <span
                        key={i}
                        className="text-[11px] px-2 py-1 rounded-md bg-orange-500/10 text-orange-300 border border-orange-500/20 font-medium"
                      >
                        {e}
                      </span>
                    ))}
                  </div>
                </Section>
              )}
              {origins?.hosts?.length ? (
                <Section
                  title="Origin"
                  icon={<Target className="w-3.5 h-3.5 text-red-400" />}
                >
                  <div className="space-y-2">
                    {origins.hosts.slice(0, 5).map((h) => (
                      <div
                        key={h.name}
                        className="text-xs flex justify-between gap-2 border-b theme-border-primary pb-1"
                      >
                        <span className="theme-text-primary font-mono">
                          {h.name}
                        </span>
                        <span className="theme-text-secondary">
                          {h.ip || "—"}
                          {h.users?.[0] ? ` · ${h.users[0].name}` : ""}
                          {h.count ? ` · ${h.count} events` : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                </Section>
              ) : null}
              {relatedAlerts.length > 0 && (
                <Section
                  title="Related Alerts"
                  icon={<Link2 className="w-3.5 h-3.5 text-sky-400" />}
                >
                  <div className="space-y-1.5">
                    {relatedAlerts.map((a) => (
                      <button
                        key={a.id}
                        onClick={() => onRelatedAlertClick({ id: a.id })}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-lg v2-fill-subtle hover:theme-bg-tertiary transition-colors group"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[10px] theme-text-secondary tabular-nums shrink-0">
                            {formatIST(a.timestamp)}
                          </span>
                          <span className="text-xs theme-text-primary truncate" title={a.title || undefined}>
                            {a.title}
                          </span>
                        </div>
                        <SeverityBadge severity={a.severity} size="xs" />
                      </button>
                    ))}
                  </div>
                </Section>
              )}
              <Section
                title="Incident Details"
                icon={<AlertCircle className="w-3.5 h-3.5 text-amber-400" />}
              >
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="theme-text-secondary">Severity: </span>
                    <span className="theme-text-primary capitalize">
                      {String(det.severity || displayAlert.severity)}
                    </span>
                  </div>
                  {showDetailValue(score) && (
                    <div>
                      <span className="theme-text-secondary">Risk Score: </span>
                      <span className="theme-text-primary">{score ?? "—"}</span>
                    </div>
                  )}
                  {snapshotEntity !== "—" && (
                    <div className="col-span-2">
                      <span className="theme-text-secondary">Entity: </span>
                      <span className="theme-text-primary break-all">
                        {snapshotEntity}
                      </span>
                    </div>
                  )}
                  {showDetailValue(eventCount) && (
                    <div>
                      <span className="theme-text-secondary">Event Count: </span>
                      <span className="theme-text-primary tabular-nums">
                        {eventCount}
                      </span>
                    </div>
                  )}
                  {confidencePct != null && showDetailValue(confidencePct) && (
                    <div>
                      <span className="theme-text-secondary">Confidence: </span>
                      <span className="theme-text-primary">
                        {confidencePct}%
                      </span>
                    </div>
                  )}
                  {mitre.tactic !== "—" && (
                    <div>
                      <span className="theme-text-secondary">MITRE Tactic: </span>
                      <span className="theme-text-primary capitalize">
                        {mitre.tactic}
                      </span>
                    </div>
                  )}
                  {mitre.technique !== "—" && (
                    <div>
                      <span className="theme-text-secondary">MITRE Technique:</span>
                      <span className="text-sky-400 font-mono">
                        {mitre.technique}
                      </span>
                    </div>
                  )}
                </div>
              </Section>
            </>
          )}
          <div className="rounded-lg border theme-border-primary theme-bg-primary p-4">
            <div className="flex items-center gap-2 mb-3">
              <Gavel className="w-4 h-4 text-sky-400" />
              <span className="text-sm font-semibold theme-text-primary">
                Analyst Verdict
              </span>
              {/* <span className="text-[10px] theme-text-secondary ml-auto">
                read-only — not saved to OpenSearch
              </span> */}
            </div>
            <div className="flex flex-wrap gap-2 mb-3">
              {VERDICTS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setVerdict(v.id);
                    setSaveOk(null);
                    setSaveError(null);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-all ${verdict === v.id ? "bg-sky-500/20 text-sky-300 border-sky-500/40" : "v2-fill-subtle theme-text-secondary theme-border-primary hover:theme-bg-tertiary"}`}
                >
                  {v.label}
                </button>
              ))}
            </div>
            <textarea
              value={analystNote}
              onChange={(e) => setAnalystNote(e.target.value)}
              placeholder="Analyst Note..."
              className="w-full text-xs theme-text-primary v2-fill-subtle border theme-border-primary rounded-lg p-3 resize-none focus:outline-none focus:border-sky-500/40 transition-colors placeholder:theme-text-tertiary"
              rows={3}
            />
            {saveError && (
              <p className="text-xs text-red-400 mt-2">{saveError}</p>
            )}
            {saveOk && (
              <p className="text-xs text-emerald-400 mt-2 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> {saveOk}
              </p>
            )}
            <div className="flex items-center justify-between mt-4">
              <span className="flex items-center gap-1.5 text-[10px] theme-text-secondary">
                <BellOff className="w-3.5 h-3.5" />
                {verdict && ["fp", "benign", "expected"].includes(verdict)
                  ? "Will suppress similar (TTL)"
                  : "No suppress on TP/suspicious"}
              </span>
              <button
                type="button"
                onClick={handleSave}
                disabled={!verdict || saving || Boolean(saveOk)}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-500 theme-text-primary hover:bg-sky-400 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                {saving ? "Saving…" : saveOk ? "Saved" : "Submit review"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
function Section({ title, icon, children }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        {icon}
        <span className="text-[10px] font-bold tracking-widest theme-text-secondary uppercase">
          {title}
        </span>
      </div>
      <div className="pl-5">{children}</div>
    </div>
  );
}
