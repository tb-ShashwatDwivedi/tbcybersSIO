import { ArrowRight, Cpu } from "lucide-react";
import { SeverityBadge, StatusBadge, timeAgo } from "./ui";
import { SUMMARY_KPI_DESCRIPTIONS } from "../../data/kpiDescriptions";
export function RecentAlertsSection({
  alerts,
  liveOnly,
  windowMinutes = 15,
  aiSummary,
  onAlertClick,
  onViewAll,
}) {
  return (
    <div className="ai-soc-v2-alerts-grid">
      <div className="ai-soc-v2-alerts-main">
        <div className="rounded-xl border theme-border-primary theme-bg-primary overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3 border-b theme-border-primary">
            <h2
              className="text-sm font-semibold theme-text-primary flex items-center gap-2"
              title={SUMMARY_KPI_DESCRIPTIONS.recentAlerts}
            >
              <span className="w-1 h-4 rounded-full bg-sky-500" />
              Recent Security Alerts
              <span className="text-[10px] font-normal theme-text-secondary normal-case tracking-normal">
                {liveOnly
                  ? "· new since you opened"
                  : `· last ${windowMinutes} min`}
              </span>
            </h2>
            <button
              onClick={onViewAll}
              className="flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[color:var(--border-primary)] max-h-80 overflow-y-auto scrollbar-thin">
            {alerts.length === 0 ? (
              <p className="px-5 py-8 text-sm theme-text-secondary text-center">
                {liveOnly
                  ? "No new alerts since you opened this view."
                  : `No new detections in the last ${windowMinutes} minutes.`}
              </p>
            ) : (
              alerts.map((alert) => (
                <button
                  key={alert.id}
                  onClick={() => onAlertClick({ id: alert.id })}
                  className="w-full text-left px-5 py-3 hover:theme-bg-tertiary transition-colors group"
                >
                  <div className="flex items-center gap-3 mb-1.5">
                    <SeverityBadge severity={alert.severity} />
                    <span className="text-xs theme-text-secondary tabular-nums">
                      {timeAgo(alert.timestamp)}
                    </span>
                    <StatusBadge status={alert.status} />
                    <ArrowRight className="w-3.5 h-3.5 theme-text-tertiary ml-auto group-hover:text-sky-400 group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <div className="text-sm font-medium theme-text-primary">
                    {alert.title}
                  </div>
                  <div className="flex items-center gap-4 mt-1 text-[11px] theme-text-secondary">
                    <span>
                      Detector:{" "}
                      <span className="theme-text-secondary font-mono">
                        {alert.detector}
                      </span>
                    </span>
                    <span>
                      Entity:{" "}
                      <span className="theme-text-secondary">{alert.entity}</span>
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
      <AIDetectionSummary summary={aiSummary} />
    </div>
  );
}
function AIDetectionSummary({ summary }) {
  if (!summary) {
    return (
      <div className="rounded-xl border theme-border-primary theme-bg-primary p-5 text-sm theme-text-secondary">
        Loading detection summary…
      </div>
    );
  }
  return (
    <div className="rounded-xl border theme-border-primary theme-bg-primary overflow-hidden">
      <div className="px-5 py-3 border-b theme-border-primary">
        <h2
          className="text-sm font-semibold theme-text-primary flex items-center gap-2"
          title={SUMMARY_KPI_DESCRIPTIONS.detectionSummary}
        >
          <span className="w-1 h-4 rounded-full bg-violet-500" />
          Detection Summary
        </h2>
      </div>
      <div className="p-5 space-y-4">
        <SummaryRow
          icon={<Cpu className="w-4 h-4 text-emerald-400" />}
          label="High-Confidence Rate"
          description={SUMMARY_KPI_DESCRIPTIONS.highConfidenceRate}
        >
          <div className="text-2xl font-bold theme-text-primary tabular-nums">
            {summary.accuracy}%
          </div>
          {/* <div className="flex items-center gap-1.5 mt-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span className="text-xs text-emerald-400 font-medium">
              {summary.accuracyLabel}
              {summary.highSevShare != null
                ? ` · ${summary.highSevShare}% high`
                : ""}
            </span>
          </div> */}
        </SummaryRow>
        <div className="border-t theme-border-primary" />
        {/* <SummaryRow
          icon={<Clock className="w-4 h-4 text-sky-400" />}
          label="Ingest Lag"
        >
          <div className="text-2xl font-bold theme-text-primary tabular-nums">
            {summary.triageSec != null ? summary.triageSec : "—"}
            {summary.triageSec != null && (
              <span className="text-sm font-normal theme-text-secondary"> sec</span>
            )}
          </div>
        </SummaryRow> */}
        {/* <div className="border-t theme-border-primary" />
        <SummaryRow
          icon={<Lightbulb className="w-4 h-4 text-amber-400" />}
          label="Key Takeaway"
        >
          <p className="text-xs theme-text-secondary leading-relaxed mt-1">
            {summary.takeaway}
          </p>
        </SummaryRow> */}
      </div>
    </div>
  );
}
function SummaryRow({ icon, label, description, children }) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-1">{icon}</div>
      <div className="flex-1">
        <div
          className="text-[10px] font-bold tracking-widest theme-text-secondary uppercase mb-1"
          title={description || undefined}
        >
          {label}
        </div>
        {children}
      </div>
    </div>
  );
}
