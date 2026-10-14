import {
  AlertTriangle,
  Brain,
  Shield,
  Activity,
  ArrowRight,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import { useOpenSearchEps } from "../../../../hooks/useOpenSearchEps";
import { Sparkline } from "../../v2/components/Charts";
import { HERO_KPI_DESCRIPTIONS } from "../../data/kpiDescriptions";

const EPS_HISTORY_LEN = 60;

function formatEps(n) {
  if (n == null || Number.isNaN(Number(n))) return null;
  return Math.round(Number(n)).toLocaleString("en-IN");
}

function formatCompactCount(n) {
  if (n == null || Number.isNaN(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1_000_000)
    return `${(n / 1_000_000).toLocaleString("en-IN", { maximumFractionDigits: 1 })}M`;
  if (abs >= 10_000)
    return `${(n / 1_000).toLocaleString("en-IN", { maximumFractionDigits: 1 })}K`;
  return n.toLocaleString("en-IN");
}

export function HeroCards({
  hero,
  ruleBasedCount,
  ruleBasedLoading,
  ruleCriticalCount,
  onRuleCritical,
  onModelAlerts,
  onRuleAlerts,
  onCriticalAlerts,
}) {
  const { eps, epsHistory, epsStatus, peakEps, peakAt } = useOpenSearchEps();
  const epsDisplay =
    epsStatus === "live" && eps != null
      ? formatEps(eps)
      : epsStatus === "error"
        ? "—"
        : "…";
  const peakDisplay =
    peakEps != null && peakEps > 0 ? formatEps(peakEps) : null;
  const ruleValue = ruleBasedLoading
    ? "…"
    : formatCompactCount(ruleBasedCount);
  return (
    <div className="ai-soc-v2-hero-grid">
      <EpsHeroCard
        eps={epsDisplay}
        peakEps={peakDisplay}
        peakAt={peakAt}
        history={epsHistory}
        live={epsStatus === "live"}
        error={epsStatus === "error"}
        description={HERO_KPI_DESCRIPTIONS.eps}
      />
      <HeroCard
        label="Model-based Active Alert"
        value={formatCompactCount(hero.activeAlerts)}
        // trend={hero.activeAlertsTrend}
        // trendUp={trendUp}
        subtitle="AI detections in window"
        description={HERO_KPI_DESCRIPTIONS.modelActiveAlerts}
        icon={<Brain className="w-5 h-5 text-sky-400" />}
        accent="sky"
        actionText="View model alerts"
        onClick={onModelAlerts}
      />
      <HeroCard
        label="Rule-based Active Alert"
        value={ruleValue}
        subtitle="SIEM rules · fired in window"
        description={HERO_KPI_DESCRIPTIONS.ruleBasedAlerts}
        icon={<Shield className="w-5 h-5 text-violet-400" />}
        accent="violet"
        actionText="View security events"
        onClick={onRuleAlerts}
      />
      <HeroCard
        label="Rule-based Critical Alert"
        value={ruleBasedLoading ? "…" : formatCompactCount(ruleCriticalCount)}
        subtitle="SIEM rules · level ≥ 12"
        description={HERO_KPI_DESCRIPTIONS.ruleCriticalAlerts}
        icon={<AlertTriangle className="w-5 h-5 text-red-400" />}
        accent="red"
        actionText="View critical events"
        onClick={onRuleCritical}
      />
      <HeroCard
        label="Model-based Critical Alerts"
        value={formatCompactCount(hero.criticalAlerts ?? 0)}
        subtitle="Critical severity · AI detections"
        description={HERO_KPI_DESCRIPTIONS.modelCriticalAlerts}
        icon={<AlertTriangle className="w-5 h-5 text-orange-400" />}
        accent="orange"
        actionText="View critical alerts"
        onClick={onCriticalAlerts}
      />
    </div>
  );
}

function useOpenSearchEps() {
  const [eps, setEps] = useState(null);
  const [peakEps, setPeakEps] = useState(null);
  const [peakAt, setPeakAt] = useState(null);
  const [epsHistory, setEpsHistory] = useState([]);
  const [epsStatus, setEpsStatus] = useState("connecting");
  useEffect(() => {
    let es;
    let cancelled = false;
    const onEps = (event) => {
      try {
        const payload = JSON.parse(event.data);
        const { eps: sample, peakEps: peak, peakAt: peakTime } = payload;
        if (sample == null) return;
        const rounded = Math.round(Number(sample));
        setEps(rounded);
        if (peak != null) setPeakEps(Math.round(Number(peak)));
        if (peakTime) setPeakAt(peakTime);
        setEpsHistory((h) => {
          const next = [...h, rounded];
          return next.length > EPS_HISTORY_LEN
            ? next.slice(-EPS_HISTORY_LEN)
            : next;
        });
        setEpsStatus("live");
      } catch {
        setEpsStatus("error");
      }
    };
    (async () => {
      try {
        const url = await openSearchIndexingStreamUrl();
        if (cancelled) return;
        es = new EventSource(url);
        es.addEventListener("eps", onEps);
        es.addEventListener("error", () => setEpsStatus("error"));
        es.onerror = () => setEpsStatus("error");
      } catch {
        if (!cancelled) setEpsStatus("error");
      }
    })();
    return () => {
      cancelled = true;
      es?.removeEventListener("eps", onEps);
      es?.close();
    };
  }, []);
  return {
    eps,
    peakEps,
    peakAt,
    epsHistory,
    epsStatus,
  };
}

function EpsHeroCard({ eps, peakEps, peakAt, history, live, error, description }) {
  const spark =
    history.length >= 2
      ? history
      : history.length === 1
        ? [history[0], history[0]]
        : [0, 0];
  return (
    <div
      className="relative text-left rounded-xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/[0.08] to-transparent theme-bg-primary p-4 overflow-hidden"
      title={description || undefined}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[10px] font-semibold tracking-[0.14em] theme-text-secondary uppercase">
          EPS
        </span>
        <Activity
          className={`w-5 h-5 shrink-0 ${live ? "text-emerald-400 animate-pulse" : "theme-text-secondary"}`}
        />
      </div>
      <div className="mt-3">
        <div className="flex items-baseline gap-2">
          <div className="text-3xl font-semibold theme-text-primary tracking-tight tabular-nums">
            {eps}
          </div>
          {live && (
            <span className="text-[10px] font-semibold text-emerald-400 uppercase tracking-wide">
              live
            </span>
          )}
        </div>
        <div className="text-xs theme-text-secondary mt-0.5">alerts / sec</div>
        {peakEps && (
          <div className="text-[11px] theme-text-tertiary mt-1 tabular-nums">
            Peak {peakEps}
            {peakAt ? ` · ${new Date(peakAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : ""}
          </div>
        )}
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-medium theme-text-tertiary uppercase tracking-wide">
            Last 1 min
          </p>
          {error && (
            <p className="text-xs text-red-400/90 mt-0.5">Ingest unreachable</p>
          )}
        </div>
        <div className="shrink-0 opacity-90">
          <Sparkline
            data={spark}
            width={100}
            height={28}
            stroke="#34d399"
            fill="rgba(52, 211, 153, 0.12)"
          />
        </div>
      </div>
    </div>
  );
}

const ACCENT = {
  sky: {
    border: "border-sky-500/25",
    wash: "from-sky-500/[0.08]",
    action: "text-sky-400",
  },
  violet: {
    border: "border-violet-500/25",
    wash: "from-violet-500/[0.08]",
    action: "text-violet-400",
  },
  red: {
    border: "border-red-500/25",
    wash: "from-red-500/[0.08]",
    action: "text-red-400",
  },
  orange: {
    border: "border-orange-500/25",
    wash: "from-orange-500/[0.08]",
    action: "text-orange-400",
  },
};

function HeroCard({
  label,
  value,
  subtitle,
  description,
  trend,
  trendUp,
  icon,
  accent = "sky",
  actionText,
  onClick,
}) {
  const a = ACCENT[accent] || ACCENT.sky;
  const interactive = typeof onClick === "function";
  const Comp = interactive ? "button" : "div";
  return (
    <Comp
      type={interactive ? "button" : undefined}
      onClick={interactive ? onClick : undefined}
      title={description || undefined}
      className={`group relative text-left rounded-xl border ${a.border} bg-gradient-to-br ${a.wash} to-transparent theme-bg-primary p-4 overflow-hidden ${
        interactive
          ? "hover:theme-bg-tertiary transition-all duration-200 hover:scale-[1.01] cursor-pointer"
          : ""
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[10px] font-semibold tracking-[0.14em] theme-text-secondary uppercase">
          {label}
        </span>
        {icon}
      </div>
      <div className="mt-3">
        <div className="text-3xl font-semibold theme-text-primary tracking-tight tabular-nums">
          {value}
        </div>
        {/* {trend && trend !== "—" && trend !== "0%" ? (
          <div
            className={`flex items-center gap-1 mt-1.5 text-xs font-semibold ${trendUp ? "text-red-400" : "text-emerald-400"}`}
          >
            {trendUp ? (
              <TrendingUp className="w-3.5 h-3.5" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5" />
            )}
            {trend}
          </div>
        ) : (
          <div className="mt-1.5 text-xs theme-text-tertiary tabular-nums">—</div>
        )} */}
      </div>
      <p className="text-[11px] theme-text-secondary mt-2 leading-snug">{subtitle}</p>
      {interactive && actionText ? (
        <div
          className={`mt-3 flex items-center gap-1 text-[11px] font-medium ${a.action} group-hover:gap-1.5 transition-all`}
        >
          {actionText}
          <ArrowRight className="w-3 h-3" />
        </div>
      ) : null}
    </Comp>
  );
}
