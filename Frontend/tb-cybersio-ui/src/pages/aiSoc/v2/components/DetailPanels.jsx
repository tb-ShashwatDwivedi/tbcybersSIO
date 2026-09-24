import { ArrowRight, ChevronRight } from "lucide-react";
import { Donut, SeverityBars, LineChart } from "./Charts";
import { severityConfig, SeverityBadge } from "./ui";
const cardClass =
  "rounded-xl border theme-border-primary theme-bg-primary p-5 hover:theme-border-secondary transition-colors";
const cardTitle =
  "text-sm font-semibold theme-text-primary flex items-center gap-2 mb-4";
const barClass = "w-1 h-4 rounded-full";
const listScroll = "max-h-80 overflow-y-auto scrollbar-thin";
const tableHead =
  "theme-text-secondary text-[10px] uppercase tracking-wide border-b theme-border-primary sticky top-0 theme-bg-primary z-10";
export function DetailPanels({
  data,
  onAlertClick,
  onUserClick,
  onHostClick,
  onIPClick,
  onTimeSliceClick,
  onSeverityClick,
  onMitreClick,
}) {
  const {
    riskyUsers,
    riskyHosts,
    riskyIPs,
    mitreTechniques,
    mitreTactics,
    severityDistribution,
    alertTrendData,
    alertTrendLabels,
    unusualActivityTimeline,
    rareEventTimeline,
    openIncidentPct,
    openIncidents,
    closedIncidents,
    totalAlerts,
    alertTrendMax,
    bruteForceSamples,
    privilegeSamples,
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
        <button
          type="button"
          onClick={() =>
            onTimeSliceClick("Incident-grade alerts", {
              severity: "high",
            })
          }
          className={`${cardClass} w-full text-left hover:border-amber-500/30 transition-colors`}
        >
          <h3 className={cardTitle}>
            <span className={`${barClass} bg-amber-500`} />
            Open vs Closed Incidents
          </h3>
          <div className="flex items-center gap-6">
            <Donut
              percentage={openIncidentPct}
              size={120}
              strokeWidth={10}
              color="#f59e0b"
              label={`${openIncidentPct}%`}
              sublabel="Open"
            />
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-amber-500" />
                <span className="text-sm theme-text-secondary">
                  Open: <strong className="theme-text-primary">{openIncidents}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm theme-bg-tertiary" />
                <span className="text-sm theme-text-secondary">
                  Closed:
                  <strong className="theme-text-primary">{closedIncidents}</strong>
                </span>
              </div>
              <span className="text-xs text-sky-400 flex items-center gap-1 mt-2">
                View high+ alerts <ArrowRight className="w-3 h-3" />
              </span>
            </div>
          </div>
        </button>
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
            ]}
            onBarClick={(severity) => onSeverityClick(severity)}
          />
          <div className="mt-4 text-xs theme-text-secondary">
            Total:
            <span className="theme-text-secondary font-semibold">
              {severityDistribution.critical +
                severityDistribution.high +
                severityDistribution.medium +
                severityDistribution.low}
            </span>
            alerts
          </div>
        </div>
      </div>
      <div className="ai-soc-v2-split-grid">
        <div className={cardClass}>
          <div className="flex items-center justify-between mb-4">
            <h3 className={cardTitle}>
              <span className={`${barClass} bg-sky-500`} />
              Security Alert Trend
            </h3>
            <span className="text-xs theme-text-secondary">
              {totalAlerts} alerts · {rangeLabel} window
            </span>
          </div>
          <div
            onClick={() => onTimeSliceClick("Alert Trend")}
            className="cursor-pointer"
          >
            <LineChart
              data={alertTrendData}
              height={180}
              color="#38bdf8"
              labels={trendLabels}
              yLabels={[
                0,
                Math.round(alertTrendMax * 0.25),
                Math.round(alertTrendMax * 0.5),
                Math.round(alertTrendMax * 0.75),
                alertTrendMax,
              ]}
            />
          </div>
          <div className="text-center text-[10px] theme-text-tertiary mt-1">
            {isMultiDay ? "Day (IST)" : "Time IST"}
          </div>
        </div>
        <div className={cardClass}>
          <h3 className={cardTitle}>
            <span className={`${barClass} bg-orange-500`} />
            Top Risky Users
          </h3>
          <div className={listScroll}>
            <table className="w-full text-xs">
              <thead>
                <tr className={tableHead}>
                  <th className="text-left py-2 font-medium">#</th>
                  <th className="text-left py-2 font-medium">User</th>
                  <th className="text-right py-2 font-medium pr-3">Score</th>
                  {/* <th className="text-left py-2 font-medium pl-3">Dept</th> */}
                  <th className="text-left py-2 font-medium pl-3">Why</th>
                </tr>
              </thead>
              <tbody>
                {riskyUsers.map((u, i) => (
                  <tr
                    key={u.id}
                    onClick={() => onUserClick(u)}
                    className="border-b theme-border-primary hover:theme-bg-tertiary cursor-pointer transition-colors group"
                  >
                    <td className="py-2 theme-text-tertiary tabular-nums">{i + 1}</td>
                    <td className="py-2 theme-text-primary font-medium group-hover:text-sky-400 transition-colors">
                      {u.name}
                    </td>
                    <td className="py-2 text-right pr-3">
                      <span
                        className={`font-bold tabular-nums ${u.score > 80 ? "text-red-400" : u.score > 60 ? "text-orange-400" : "theme-text-secondary"}`}
                      >
                        {u.score}
                      </span>
                    </td>
                    {/* <td className="py-2 pl-3 theme-text-secondary">{u.department}</td> */}
                    <td className="py-2 pl-3 theme-text-secondary text-[11px]">
                      {u.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div className="ai-soc-v2-split-grid">
        <div className={cardClass}>
          <h3 className={cardTitle}>
            <span className={`${barClass} bg-sky-500`} />
            Top Risky Hosts
          </h3>
          <div className={listScroll}>
            <table className="w-full text-xs">
              <thead>
                <tr className={tableHead}>
                  <th className="text-left py-2 font-medium">Host</th>
                  {/* <th className="text-left py-2 font-medium">IP</th> */}
                  <th className="text-right py-2 font-medium">Score</th>
                  <th className="text-left py-2 font-medium pl-3">Signals</th>
                </tr>
              </thead>
              <tbody>
                {riskyHosts.map((h) => (
                  <tr
                    key={h.id}
                    onClick={() => onHostClick(h)}
                    className="border-b theme-border-primary hover:theme-bg-tertiary cursor-pointer transition-colors group"
                  >
                    <td className="py-2 theme-text-primary font-medium group-hover:text-sky-400 transition-colors">
                      {h.hostname}
                    </td>
                    {/* <td className="py-2 theme-text-secondary font-mono">{h.ip}</td> */}
                    <td className="py-2 text-right">
                      <span
                        className={`font-bold tabular-nums ${h.score > 80 ? "text-red-400" : h.score > 70 ? "text-orange-400" : "theme-text-secondary"}`}
                      >
                        {h.score}
                      </span>
                    </td>
                    <td className="py-2 pl-3 theme-text-secondary text-[11px]">
                      {h.signals}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className={cardClass}>
          <h3 className={cardTitle}>
            <span className={`${barClass} bg-rose-500`} />
            Top Risky IPs
          </h3>
          <div className={listScroll}>
            <table className="w-full text-xs">
              <thead>
                <tr className={tableHead}>
                  <th className="text-left py-2 font-medium">Source IP</th>
                  {/* <th className="text-left py-2 font-medium pl-3">Country</th> */}
                  <th className="text-right py-2 font-medium">Score</th>
                  <th className="text-left py-2 font-medium pl-3">Attack Type</th>
                </tr>
              </thead>
              <tbody>
                {riskyIPs.map((ip) => (
                  <tr
                    key={ip.id}
                    onClick={() => onIPClick(ip)}
                    className="border-b theme-border-primary hover:theme-bg-tertiary cursor-pointer transition-colors group"
                  >
                    <td className="py-2 theme-text-primary font-mono group-hover:text-sky-400 transition-colors">
                      {ip.ip}
                    </td>
                    {/* <td className="py-2 pl-3 theme-text-secondary">{ip.country}</td> */}
                    <td className="py-2 text-right">
                      <span
                        className={`font-bold tabular-nums ${ip.score > 80 ? "text-red-400" : "text-orange-400"}`}
                      >
                        {ip.score}
                      </span>
                    </td>
                    <td className="py-2 pl-3 theme-text-secondary text-[11px]">
                      {ip.attackType}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div className="ai-soc-v2-split-grid">
        <div className={cardClass}>
          <h3 className={cardTitle}>
            <span className={`${barClass} bg-red-500`} />
            MITRE ATT&CK Techniques
          </h3>
          <div className={`${listScroll} space-y-2`}>
            {mitreTechniques.map((t) => (
              <button
                key={t.id}
                onClick={() => onMitreClick(t.techniqueId)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg v2-fill-subtle hover:theme-bg-tertiary transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <span className="text-xs font-mono text-sky-400 font-bold">
                    {t.techniqueId}
                  </span>
                  <span className="text-sm theme-text-primary">{t.name}</span>
                </div>
                <div className="flex items-center gap-2">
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
            {mitreTactics.map((t) => {
              const max = Math.max(...mitreTactics.map((x) => x.count));
              return (
                <button
                  key={t.id}
                  onClick={() =>
                    onMitreClick({
                      name: t.name,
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
                      {t.count} · {t.techniqueCount} tech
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
        <div className={cardClass}>
          <h3 className={cardTitle}>
            <span className={`${barClass} bg-violet-500`} />
            Unusual User Activities
          </h3>
          <div className="relative">
            {/* Center line on dot column: time w-12 + gap-3 + half of w-2 */}
            <div className="pointer-events-none absolute left-[calc(3rem+0.75rem+0.25rem)] top-1 bottom-1 w-px -translate-x-1/2 v2-fill-muted" />
            <div className={`${listScroll} space-y-3`}>
              {unusualActivityTimeline.length === 0 && (
                <p className="text-xs theme-text-secondary px-3">
                  No unusual activity in window.
                </p>
              )}
              {unusualActivityTimeline.map((event, i) => (
                <button
                  key={event.alertId || i}
                  type="button"
                  onClick={() =>
                    event.alertId &&
                    onAlertClick({
                      id: event.alertId,
                    })
                  }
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
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[8px] font-bold uppercase ${severityConfig[event.severity]?.color || ""}`}
                      >
                        {event.type}
                      </span>
                    </div>
                    <p className="text-xs theme-text-secondary group-hover:text-sky-400 transition-colors truncate">
                      {event.description}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className={cardClass}>
          <h3 className={cardTitle}>
            <span className={`${barClass} bg-rose-500`} />
            High-Risk Rare Events
          </h3>
          <div className="relative">
            <div className="pointer-events-none absolute left-[calc(3rem+0.75rem+0.25rem)] top-1 bottom-1 w-px -translate-x-1/2 v2-fill-muted" />
            <div className={`${listScroll} space-y-3`}>
              {rareEventTimeline.length === 0 && (
                <p className="text-xs theme-text-secondary px-3">
                  No rare events in window.
                </p>
              )}
              {rareEventTimeline.map((event, i) => (
                <button
                  key={event.alertId || i}
                  type="button"
                  onClick={() =>
                    event.alertId &&
                    onAlertClick({
                      id: event.alertId,
                    })
                  }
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
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="ai-soc-v2-split-grid">
        <div className={cardClass}>
          <h3 className={cardTitle}>
            <span className={`${barClass} bg-red-500`} />
            Brute-Force Attacks
            <span className="text-[10px] font-mono theme-text-secondary ml-2">
              behavior_login_failure_ratio
            </span>
          </h3>
          <div className={`${listScroll} space-y-2`}>
            {bruteForceSamples.length === 0 ? (
              <p className="text-xs theme-text-secondary">
                No brute-force detections in window.
              </p>
            ) : (
              bruteForceSamples.map((s) => (
                <button
                  key={s.id}
                  onClick={() =>
                    onAlertClick({
                      id: s.id,
                    })
                  }
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg v2-fill-subtle hover:theme-bg-tertiary transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <SeverityBadge severity={s.severity} size="xs" />
                    <span className="text-xs theme-text-secondary group-hover:text-sky-400 transition-colors truncate">
                      {s.entity}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] theme-text-secondary shrink-0">
                    <span className="tabular-nums">{s.time}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
        <div className={cardClass}>
          <h3 className={cardTitle}>
            <span className={`${barClass} bg-orange-500`} />
            Privilege Escalation
            <span className="text-[10px] font-mono theme-text-secondary ml-2">
              behavior_privilege_abuse
            </span>
          </h3>
          <div className={`${listScroll} space-y-2`}>
            {privilegeSamples.length === 0 ? (
              <p className="text-xs theme-text-secondary">
                No privilege-abuse detections in window.
              </p>
            ) : (
              privilegeSamples.map((s) => (
                <button
                  key={s.id}
                  onClick={() =>
                    onAlertClick({
                      id: s.id,
                    })
                  }
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg v2-fill-subtle hover:theme-bg-tertiary transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <SeverityBadge severity={s.severity} size="xs" />
                    <span className="text-xs theme-text-secondary group-hover:text-sky-400 transition-colors truncate">
                      {s.detail}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] theme-text-secondary shrink-0">
                    <span className="tabular-nums">{s.time}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
