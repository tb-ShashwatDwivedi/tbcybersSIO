import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { DrawerTitleBar, SeverityBadge, formatIST } from "../../v2/components/ui";
import { api } from "../api";
import { mapAlert } from "../adapter";

function entityTitle(type) {
  if (type === "host") return "Risky host";
  if (type === "ip" || type === "source_ip") return "Risky IP";
  return "Risky user";
}

function ChipList({ label, items, empty = "—" }) {
  if (!items?.length) {
    return (
      <div>
        <div className="text-[10px] font-bold tracking-widest theme-text-secondary uppercase mb-1">
          {label}
        </div>
        <p className="text-xs theme-text-tertiary">{empty}</p>
      </div>
    );
  }
  return (
    <div>
      <div className="text-[10px] font-bold tracking-widest theme-text-secondary uppercase mb-1">
        {label}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((row) => (
          <span
            key={`${label}-${row.name || row.ip}`}
            className="text-[11px] px-2 py-0.5 rounded-md theme-bg-tertiary theme-text-secondary tabular-nums"
          >
            {row.name || row.ip}
            {/* {row.count != null ? ` (${row.count})` : ""} */}
          </span>
        ))}
      </div>
    </div>
  );
}

export function EntityProfileDrawer({
  open,
  onClose,
  onBack,
  range,
  entityType = "user",
  entityValue,
  onAlertClick,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    if (!open || !entityValue || !range) {
      setProfile(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .riskyEntityProfile(range, entityType, entityValue)
      .then((data) => {
        if (!cancelled) setProfile(data);
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load profile");
          setProfile(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, range?.date_from, range?.date_to, entityType, entityValue]);

  if (!open) return null;

  const entity = profile?.entity;
  const score = Math.round((Number(entity?.score ?? entity?.risk_score) || 0) * 10) / 10;
  const related = profile?.related || { hosts: [], ips: [], users: [] };
  const alerts = (profile?.alerts || []).map(mapAlert);
  console.log("alerts", alerts);
  const modules = entity?.modules?.length
    ? entity.modules
    : entity?.detectors_triggered || [];

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50" onClick={onClose} />
      <div className="fixed right-0 top-0 bottom-0 w-full max-w-xl theme-bg-secondary border-l theme-border-primary z-50 overflow-y-auto shadow-2xl">
        <div className="sticky top-0 theme-bg-secondary backdrop-blur-md border-b theme-border-primary px-5 py-3 z-10">
          <DrawerTitleBar title={entityTitle(entityType)} onClose={onClose} onBack={onBack} />
        </div>
        <div className="p-5 space-y-5">
          <div>
            <h2 className="text-lg font-bold theme-text-primary break-all">{entityValue}</h2>
            <p className="text-xs theme-text-secondary mt-1 capitalize">{entityType} · entity risk</p>
            {entity?.ip && (
              <p className="text-xs theme-text-secondary mt-1">
                IP address:{" "}
                <span className="font-mono theme-text-primary">{entity.ip}</span>
              </p>
            )}
          </div>

          {loading && (
            <p className="text-xs theme-text-secondary flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading profile…
            </p>
          )}
          {error && <p className="text-xs text-red-400">{error}</p>}

          {entity && !loading && (
            <>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border theme-border-primary p-3">
                  <div className="theme-text-tertiary text-[10px] uppercase tracking-wide">Risk score</div>
                  <div className="text-2xl font-bold text-orange-400 tabular-nums">{score}</div>
                </div>
                <div className="rounded-lg border theme-border-primary p-3">
                  <div className="theme-text-tertiary text-[10px] uppercase tracking-wide">Detections</div>
                  <div className="text-2xl font-bold theme-text-primary tabular-nums">
                    {entity.detection_count ?? entity.detections ?? profile?.alertTotal ?? alerts.length}
                  </div>
                </div>
              </div>

              {entity.level && (
                <p className="text-xs theme-text-secondary">
                  Risk level: <span className="font-medium theme-text-primary capitalize">{entity.level}</span>
                </p>
              )}
              {entity.last_seen && (
                <p className="text-xs theme-text-secondary">
                  Last seen: <span className="theme-text-primary">{formatIST(entity.last_seen)}</span>
                </p>
              )}

              {modules.length > 0 && (
                <ChipList label="Modules / detectors" items={modules.map((m) => ({ name: m }))} />
              )}

              <div className="space-y-3 border-t theme-border-primary pt-4">
                <ChipList label="Related users" items={related.users} empty="No users in feature activity" />
                <ChipList label="Related hosts" items={related.hosts} empty="No hosts in feature activity" />
                <ChipList label="Related IPs" items={related.ips} empty="No IPs in feature activity" />
              </div>

              <div className="border-t theme-border-primary pt-4">
                {/* <div className="text-[10px] font-bold tracking-widest theme-text-secondary uppercase mb-2">
                  Detections in window ({profile?.alertTotal ?? alerts.length})
                </div> */}
                {/* {alerts.length === 0 ? (
                  <p className="text-xs theme-text-tertiary">No model detections for this entity in the window.</p>
                ) : (
                  <div className="space-y-1 max-h-64 overflow-y-auto">
                    {alerts.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => onAlertClick?.(a)}
                        className="w-full text-left px-3 py-2 rounded-lg v2-fill-subtle hover:theme-bg-tertiary transition-colors"
                      >
                        <div className="flex items-center gap-2 mb-0.5">
                          <SeverityBadge severity={a.severity} />
                          <span className="text-[10px] theme-text-tertiary">{formatIST(a.timestamp)}</span>
                        </div>
                        <div className="text-xs font-medium theme-text-primary truncate">{a.title}</div>
                        <div className="text-[10px] theme-text-secondary font-mono truncate">{a.detector}</div>
                      </button>
                    ))}
                  </div>
                )} */}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
