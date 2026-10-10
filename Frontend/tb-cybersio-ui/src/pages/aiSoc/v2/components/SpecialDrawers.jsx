import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronDown, ChevronRight } from "lucide-react";
import { api } from "../api";
import { mapDrillUsers, mapDrillHosts, mapDrillIps } from "../kpiDrill";
import { fetchAllScannersVulnerabilitySummary } from "../../../../components/api/apiHelpers";
import { formatClock, DrawerTitleBar } from "./ui";
function levelStyle(level) {
  const l = level.toLowerCase();
  if (l === "critical") return "text-red-300 bg-red-500/10 border-red-500/30";
  if (l === "high")
    return "text-orange-300 bg-orange-500/10 border-orange-500/30";
  if (l === "medium")
    return "text-amber-300 bg-amber-500/10 border-amber-500/30";
  return "theme-text-secondary theme-bg-tertiary theme-border-primary";
}
function fmtNum(value) {
  if (value == null || !Number.isFinite(value)) return "—";
  if (Math.abs(value) >= 1000) return Math.round(value).toLocaleString();
  return String(Math.round(value * 10) / 10);
}
function groupDepartment(group) {
  if (group.type === "department") return group.label;
  return "—";
}
export function BaselineDrawer({ open, onClose, onBack, entity, onViewRelated }) {
  if (!open) return null;
  return (
    <>
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
        onClick={onClose}
      />
      <div className="fixed right-0 top-0 bottom-0 w-full max-w-md theme-bg-secondary border-l theme-border-primary z-50 overflow-y-auto shadow-2xl">
        <div className="sticky top-0 theme-bg-secondary backdrop-blur-md border-b theme-border-primary px-5 py-3 z-10">
          <DrawerTitleBar title="Entity Baseline" onClose={onClose} onBack={onBack} />
          <p className="text-xs theme-text-secondary mt-1">
            Entity: <span className="theme-text-secondary font-medium">{entity}</span>
          </p>
        </div>
        <div className="p-5 space-y-5">
          <p className="text-xs theme-text-secondary">
            Open baseline detail from the baselines API for full historical
            behavior. Showing entity context only.
          </p>
          <button
            onClick={onViewRelated}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20 hover:bg-sky-500/20 transition-colors"
          >
            View Related Alerts <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </>
  );
}
function memberToUser(m, group) {
  const dept = groupDepartment(group);
  const topDev = m.deviations?.[0];
  const reason = topDev
    ? `${topDev.field || "deviation"} (z=${topDev.z})`
    : group.why || "";
  return {
    id: m.name,
    name: m.name,
    score: Math.round(m.score),
    department: dept !== "—" ? dept : "Unknown",
    reason,
    status: m.isOutlier ? "outlier" : "normal",
    loginFailures: 0,
    privilegeEvents: m.detections || 0,
    rareEvents: 0,
  };
}
function MemberRow({ member, group, expanded, onToggle, onOpen }) {
  const dept = groupDepartment(group);
  return (
    <div
      className={`rounded-lg border ${member.isOutlier ? "border-orange-500/30 bg-orange-500/5" : expanded ? "border-sky-500/30 bg-sky-500/5" : "theme-border-primary v2-fill-subtle"}`}
    >
      <button
        type="button"
        onClick={onToggle}
        className="w-full px-3 py-2.5 text-left hover:theme-bg-tertiary rounded-lg transition-colors"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {expanded ? (
              <ChevronDown className="w-3.5 h-3.5 theme-text-secondary shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 theme-text-secondary shrink-0" />
            )}
            <span className="text-xs theme-text-primary truncate">
              {member.name}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`text-sm font-bold tabular-nums ${member.score > 80 ? "text-red-400" : member.score > 60 ? "text-orange-400" : "theme-text-secondary"}`}
            >
              {Math.round(member.score)}
            </span>
            {member.isOutlier ? (
              <span className="text-[10px] font-medium text-orange-400">
                Outlier
              </span>
            ) : (
              <span className="text-[10px] font-medium theme-text-secondary">
                Normal
              </span>
            )}
          </div>
        </div>
        <p className="text-[10px] theme-text-secondary mt-1 pl-5 truncate">
          {[
            dept !== "—" ? dept : null,
            member.level,
            member.detections ? `${member.detections} signals` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </button>
      {expanded && (
        <div className="px-3 pb-3 pt-1 border-t theme-border-primary space-y-3">
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            {dept !== "—" && (
              <div>
                <span className="theme-text-secondary">Department</span>
                <div className="theme-text-primary">{dept}</div>
              </div>
            )}
            <div>
              <span className="theme-text-secondary">Risk level</span>
              <div className="theme-text-primary capitalize">
                {member.level || "—"}
              </div>
            </div>
            <div>
              <span className="theme-text-secondary">Peer signals</span>
              <div className="theme-text-primary tabular-nums">
                {member.detections || 0}
              </div>
            </div>
            <div>
              <span className="theme-text-secondary">Score source</span>
              <div className="theme-text-primary">
                {member.scoreSource?.replace(/_/g, " ") || "—"}
              </div>
            </div>
          </div>
          {member.compare && (
            <div className="grid grid-cols-2 gap-2 text-[11px] rounded-md v2-fill-muted p-2">
              <div>
                <span className="theme-text-secondary">Typical activity hour</span>
                <div className="theme-text-primary">
                  {fmtNum(member.compare.avgHour)} vs peer
                  {fmtNum(member.compare.peerAvgHour)}
                </div>
              </div>
              <div>
                <span className="theme-text-secondary">After-hours events</span>
                <div className="theme-text-primary">
                  {fmtNum(member.compare.afterHours)} vs peer
                  {fmtNum(member.compare.peerAfterHours)}
                </div>
              </div>
            </div>
          )}
          {member.deviations?.length ? (
            <div>
              <div className="text-[10px] theme-text-secondary uppercase mb-1">
                Deviations vs peers
              </div>
              <div className="space-y-1">
                {member.deviations.map((d) => (
                  <div
                    key={`${d.field}-${d.z}`}
                    className="text-[11px] flex justify-between gap-2"
                  >
                    <span className="theme-text-secondary">
                      {d.field || "signal"}
                    </span>
                    <span className="font-mono text-amber-400 shrink-0">
                      z={d.z}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <button
            type="button"
            onClick={onOpen}
            className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-1"
          >
            Open user investigation <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
}
export function PeerGroupDrawer({
  open,
  onClose,
  onBack,
  groupId,
  range,
  onMemberClick,
}) {
  const [group, setGroup] = useState(null);
  const [error, setError] = useState(null);
  const [expandedMember, setExpandedMember] = useState(null);
  useEffect(() => {
    if (!open || !groupId) return;
    setGroup(null);
    setError(null);
    setExpandedMember(null);
    api
      .peerGroup(groupId, range)
      .then(setGroup)
      .catch((e) => setError(e instanceof Error ? e.message : "Load failed"));
  }, [open, groupId, range]);
  if (!open) return null;
  const dept = group ? groupDepartment(group) : "—";
  const peakTrend = Math.max(...(group?.trend || []).map((t) => t.score), 1);
  const outlierMembers = (group?.members || []).filter((m) => m.isOutlier);
  return (
    <>
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
        onClick={onClose}
      />
      <div className="fixed right-0 top-0 bottom-0 w-full max-w-xl theme-bg-secondary border-l theme-border-primary z-50 overflow-y-auto shadow-2xl">
        <div className="sticky top-0 theme-bg-secondary backdrop-blur-md border-b theme-border-primary px-5 py-3 z-10">
          <DrawerTitleBar
            title={
              <div className="min-w-0">
                <h2 className="text-sm font-semibold theme-text-primary">Peer Group</h2>
                {group && (
                  <p className="text-[10px] theme-text-secondary mt-0.5">
                    {group.typeLabel || group.type}
                  </p>
                )}
              </div>
            }
            onClose={onClose}
            onBack={onBack}
          />
        </div>
        <div className="p-5 space-y-5">
          {error && <p className="text-xs text-red-400">{error}</p>}
          {!group && !error && (
            <p className="text-xs theme-text-secondary">Loading peer group…</p>
          )}
          {group && (
            <>
              <div className="rounded-lg border theme-border-primary theme-bg-primary p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-bold theme-text-primary">
                    {group.label}
                  </h3>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded border font-medium capitalize ${levelStyle(group.level)}`}
                  >
                    {group.level}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  {dept !== "—" && (
                    <div className="col-span-2">
                      <span className="theme-text-secondary">Department: </span>
                      <span className="theme-text-primary font-medium">{dept}</span>
                    </div>
                  )}
                  <div>
                    <span className="theme-text-secondary">Group type: </span>
                    <span className="theme-text-primary">
                      {group.typeLabel || group.type}
                    </span>
                  </div>
                  <div>
                    <span className="theme-text-secondary">Training window:</span>
                    <span className="theme-text-primary">
                      {group.trainingWindowDays
                        ? `${group.trainingWindowDays}d`
                        : "—"}
                    </span>
                  </div>
                  {group.updatedAt && (
                    <div className="col-span-2">
                      <span className="theme-text-secondary">Last updated:</span>
                      <span className="theme-text-primary">
                        {formatClock(new Date(group.updatedAt))}
                      </span>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-3 text-center pt-2 border-t theme-border-primary">
                  <div>
                    <div className="text-xl font-bold theme-text-primary tabular-nums">
                      {group.memberCount}
                    </div>
                    <div className="text-[10px] theme-text-secondary uppercase">
                      Members
                    </div>
                  </div>
                  <div>
                    <div className="text-xl font-bold text-orange-400 tabular-nums">
                      {group.outlierCount}
                    </div>
                    <div className="text-[10px] theme-text-secondary uppercase">
                      Outliers
                    </div>
                  </div>
                  <div>
                    <div className="text-xl font-bold text-red-400 tabular-nums">
                      {Math.round(group.score)}
                    </div>
                    <div className="text-[10px] theme-text-secondary uppercase">
                      Risk Score
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[10px]">
                  {group.maxZ != null && group.maxZ > 0 && (
                    <span className="px-2 py-0.5 rounded v2-fill-subtle theme-text-secondary border theme-border-primary">
                      max z {group.maxZ}
                    </span>
                  )}
                  {group.drift != null && group.drift !== 0 && (
                    <span className="px-2 py-0.5 rounded v2-fill-subtle theme-text-secondary border theme-border-primary">
                      drift {group.drift > 0 ? "+" : ""}
                      {group.drift}
                    </span>
                  )}
                  {group.range && (
                    <span className="px-2 py-0.5 rounded v2-fill-subtle theme-text-secondary border theme-border-primary">
                      window {group.range}
                    </span>
                  )}
                </div>
              </div>
              {group.explanation?.length ? (
                <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-4">
                  <div className="text-[10px] font-bold tracking-widest text-sky-400 uppercase mb-2">
                    Why this score
                  </div>
                  <ul className="space-y-1.5">
                    {group.explanation.map((line) => (
                      <li
                        key={line.slice(0, 48)}
                        className="text-xs theme-text-secondary leading-relaxed"
                      >
                        {line}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : group.why ? (
                <p className="text-xs theme-text-secondary">{group.why}</p>
              ) : null}
              <div>
                <div className="text-[10px] font-bold tracking-widest theme-text-secondary uppercase mb-3">
                  Members
                </div>
                <div className="space-y-1.5">
                  {(group.members || []).map((m) => (
                    <MemberRow
                      key={m.name}
                      member={m}
                      group={group}
                      expanded={expandedMember === m.name}
                      onToggle={() =>
                        setExpandedMember(
                          expandedMember === m.name ? null : m.name,
                        )
                      }
                      onOpen={() => onMemberClick(memberToUser(m, group))}
                    />
                  ))}
                </div>
              </div>
              {outlierMembers.some((m) => m.deviations?.length) ? (
                <div>
                  <div className="text-[10px] font-bold tracking-widest theme-text-secondary uppercase mb-3">
                    Outlier Deviations
                  </div>
                  <div className="rounded-lg border theme-border-primary theme-bg-primary p-4 space-y-3">
                    {outlierMembers.map((m) => (
                      <div key={m.name}>
                        <div className="text-xs font-medium text-orange-300 mb-1">
                          {m.name}
                        </div>
                        <div className="space-y-1">
                          {(m.deviations || []).slice(0, 4).map((d) => (
                            <div
                              key={`${m.name}-${d.field}`}
                              className="text-[11px] theme-text-secondary flex justify-between gap-2"
                            >
                              <span className="theme-text-secondary">
                                {d.field || "signal"}
                              </span>
                              <span className="font-mono text-amber-400 shrink-0">
                                z={d.z}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
              {group.benchmarks?.length ? (
                <div>
                  <div className="text-[10px] font-bold tracking-widest theme-text-secondary uppercase mb-3">
                    Peer Benchmarks
                  </div>
                  <div className="rounded-lg border theme-border-primary theme-bg-primary p-4">
                    <div className="grid grid-cols-4 gap-2 text-[10px] uppercase theme-text-secondary mb-2">
                      <span>Metric</span>
                      <span className="text-right">Median</span>
                      <span className="text-right">Mean</span>
                      <span className="text-right">P95</span>
                    </div>
                    <div className="space-y-1">
                      {group.benchmarks.map((b) => (
                        <div
                          key={b.key}
                          className="grid grid-cols-4 gap-2 text-xs"
                        >
                          <span className="theme-text-secondary truncate">
                            {b.label}
                          </span>
                          <span className="theme-text-primary font-mono tabular-nums text-right">
                            {fmtNum(b.median)}
                          </span>
                          <span className="theme-text-secondary font-mono tabular-nums text-right">
                            {fmtNum(b.mean)}
                          </span>
                          <span className="theme-text-secondary font-mono tabular-nums text-right">
                            {fmtNum(b.p95)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}
              {(group.trend?.length || 0) > 1 && (
                <div>
                  <div className="text-[10px] font-bold tracking-widest theme-text-secondary uppercase mb-3">
                    Risk Trend
                  </div>
                  <div className="rounded-lg border theme-border-primary theme-bg-primary p-4">
                    <div className="flex items-end gap-0.5 h-14">
                      {group.trend.map((point) => (
                        <div
                          key={point.time}
                          title={`score ${point.score} · ${point.outliers} outliers`}
                          className="flex-1 rounded-t-sm bg-sky-500/60 min-h-[2px]"
                          style={{
                            height: `${(point.score / peakTrend) * 100}%`,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {group.workflow?.steps?.length ? (
                <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-4">
                  <div className="text-[10px] font-bold tracking-widest text-violet-300 uppercase mb-2">
                    How to investigate
                  </div>
                  <ol className="space-y-1 list-decimal list-inside">
                    {group.workflow.steps.map((step) => (
                      <li
                        key={step.slice(0, 48)}
                        className="text-xs theme-text-secondary leading-relaxed"
                      >
                        {step}
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </>
  );
}
const RISKY_USERS_PAGE = 50;

export function RiskyEntitiesDrawer({
  open,
  onClose,
  onBack,
  title,
  subtitle,
  cardId,
  range,
  onUserClick,
  entityNoun = "users",
  emptyLabel = "No entities in this window",
}) {
  const [users, setUsers] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const panelRef = useRef(null);
  const pageRef = useRef(0);
  const hasMoreRef = useRef(true);
  const loadingRef = useRef(false);
  const catalogId = String(cardId).padStart(2, "0");
  const paginateUsers = catalogId === "03";
  const paginateHosts = catalogId === "04";
  const paginateIps = catalogId === "12";

  const loadPage = useCallback(
    async (pageNum) => {
      if (!open || !range) return;
      if (loadingRef.current) return;
      if (pageNum > 1 && !hasMoreRef.current) return;
      loadingRef.current = true;
      if (pageNum === 1) setLoading(true);
      else setLoadingMore(true);
      setError(null);
      try {
        if (paginateUsers) {
          const { items, pagination } = await api.riskyUsersPage(range, {
            page: pageNum,
            limit: RISKY_USERS_PAGE,
          });
          const list = mapDrillUsers(items);
          const total = pagination?.total ?? list.length;
          const totalPages = Math.max(1, pagination?.totalPages ?? 1);
          pageRef.current = pageNum;
          hasMoreRef.current = pageNum < totalPages;
          setTotalCount(total);
          setUsers((prev) => (pageNum === 1 ? list : [...prev, ...list]));
          return;
        }
        if (paginateHosts) {
          const { items, pagination } = await api.riskyHostsPage(range, {
            page: pageNum,
            limit: RISKY_USERS_PAGE,
          });
          const list = mapDrillHosts(items);
          const total = pagination?.total ?? list.length;
          const totalPages = Math.max(1, pagination?.totalPages ?? 1);
          pageRef.current = pageNum;
          hasMoreRef.current = pageNum < totalPages;
          setTotalCount(total);
          setUsers((prev) => (pageNum === 1 ? list : [...prev, ...list]));
          return;
        }
        if (paginateIps) {
          const { items, pagination } = await api.riskyIpsPage(range, {
            page: pageNum,
            limit: RISKY_USERS_PAGE,
          });
          const list = mapDrillIps(items);
          const total = pagination?.total ?? list.length;
          const totalPages = Math.max(1, pagination?.totalPages ?? 1);
          pageRef.current = pageNum;
          hasMoreRef.current = pageNum < totalPages;
          setTotalCount(total);
          setUsers((prev) => (pageNum === 1 ? list : [...prev, ...list]));
          return;
        }
        if (!cardId) return;
        const card = await api.securityKpi(range, cardId, { fresh: true });
        const drill = card?.drillDown;
        if (!drill) throw new Error("No drill-down data");
        let list = [];
        if (drill.type === "users") list = mapDrillUsers(drill.users);
        else if (drill.type === "hosts") list = mapDrillHosts(drill.hosts);
        else if (drill.type === "ips") list = mapDrillIps(drill.ips);
        setUsers(list);
        setTotalCount(drill.total ?? card.value ?? list.length);
        hasMoreRef.current = false;
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load entities");
        if (pageNum === 1) {
          setUsers([]);
          setTotalCount(0);
        }
      } finally {
        loadingRef.current = false;
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [open, cardId, range, paginateUsers, paginateHosts, paginateIps],
  );

  useEffect(() => {
    if (!open || !range || (!paginateUsers && !paginateHosts && !paginateIps && !cardId)) {
      setUsers([]);
      setTotalCount(0);
      pageRef.current = 0;
      hasMoreRef.current = true;
      return;
    }
    pageRef.current = 0;
    hasMoreRef.current = true;
    loadPage(1);
  }, [open, cardId, range, paginateUsers, paginateHosts, paginateIps, loadPage]);

  const onPanelScroll = useCallback(() => {
    if (!paginateUsers && !paginateIps) return;
    const el = panelRef.current;
    if (!el || loadingRef.current || !hasMoreRef.current) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 48) {
      loadPage(pageRef.current + 1);
    }
  }, [paginateUsers, paginateIps, loadPage]);

  if (!open) return null;
  const list = users;
  const total = totalCount ?? list.length;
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
            <DrawerTitleBar
              title={title || "Risky users"}
              onClose={onClose}
              onBack={onBack}
            />
          </div>
          {subtitle && <p className="text-xs theme-text-secondary">{subtitle}</p>}
        </div>
        <div className="p-5 space-y-4">
          {loading ? (
            <p className="text-sm theme-text-secondary">Loading entities…</p>
          ) : error ? (
            <p className="text-xs text-red-400">{error}</p>
          ) : (
            <>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold theme-text-primary tabular-nums">
              {total}
            </span>
            <span className="text-sm theme-text-secondary">
              {entityNoun} in window
            </span>
          </div>
          {(paginateUsers || paginateIps) && list.length < total && (
            <p className="text-[10px] theme-text-secondary">
              Showing {list.length} of {total} · scroll for more
            </p>
          )}
          {!paginateUsers && list.length < total && (
            <p className="text-[10px] theme-text-secondary">
              Showing top {list.length} by risk score
            </p>
          )}
          <div className="space-y-1.5">
            {list.length === 0 ? (
              <p className="text-sm theme-text-secondary py-8 text-center">
                {emptyLabel}
              </p>
            ) : (
              list.map((u) => (
                <button
                  key={u.id || u.name}
                  type="button"
                  onClick={() => onUserClick(u)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg v2-fill-subtle hover:theme-bg-tertiary transition-colors text-left group"
                >
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded border font-medium capitalize shrink-0 ${levelStyle(u.riskLevel || (u.score >= 70 ? "high" : "medium"))}`}
                  >
                    {u.riskLevel || "elevated"}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm theme-text-primary truncate group-hover:text-sky-400">
                      {u.name}
                    </div>
                    <div className="text-[10px] theme-text-secondary truncate">
                      {u.reason || "Elevated risk"}
                    </div>
                  </div>
                  <span className="text-sm font-semibold text-sky-300 tabular-nums shrink-0">
                    {u.score}
                    <span className="text-[10px] theme-text-secondary font-normal">
                      risk
                    </span>
                  </span>
                  <ArrowRight className="w-3 h-3 theme-text-tertiary group-hover:text-sky-400 shrink-0" />
                </button>
              ))
            )}
          </div>
          {loadingMore && (
            <p className="text-xs theme-text-secondary text-center py-2">Loading more…</p>
          )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
export function IncidentsDrawer({
  open,
  onClose,
  onBack,
  title,
  subtitle,
  range,
  filter,
  onIncidentClick,
}) {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError(null);
    api
      .incidentsPage(range, {
        ...filter,
        limit: 100,
      })
      .then(({ items, pagination }) => {
        setRows(items || []);
        setTotal(pagination.total ?? items.length);
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Failed to load incidents"),
      )
      .finally(() => setLoading(false));
  }, [open, range, filter?.status, filter?.severity]);
  if (!open) return null;
  return (
    <>
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
        onClick={onClose}
      />
      <div className="fixed right-0 top-0 bottom-0 w-full max-w-lg theme-bg-secondary border-l theme-border-primary z-50 overflow-y-auto shadow-2xl">
        <div className="sticky top-0 theme-bg-secondary backdrop-blur-md border-b theme-border-primary px-5 py-3 z-10">
          <div className="mb-1">
            <DrawerTitleBar
              title={title || "Incidents"}
              onClose={onClose}
              onBack={onBack}
            />
          </div>
          {subtitle && <p className="text-xs theme-text-secondary">{subtitle}</p>}
        </div>
        <div className="p-5 space-y-4">
          {loading ? (
            <p className="text-sm theme-text-secondary">Loading incidents…</p>
          ) : error ? (
            <p className="text-xs text-red-400">{error}</p>
          ) : (
            <>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold theme-text-primary tabular-nums">
                  {total}
                </span>
                <span className="text-sm theme-text-secondary">incidents</span>
              </div>
              <div className="space-y-1.5">
                {rows.map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => onIncidentClick?.(inc)}
                    className="w-full text-left px-3 py-2.5 rounded-lg v2-fill-subtle hover:theme-bg-tertiary"
                  >
                    <div className="flex items-center gap-2 mb-0.5">
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded border capitalize ${levelStyle(inc.severity)}`}
                      >
                        {inc.severity || "—"}
                      </span>
                      <span className="text-[10px] theme-text-secondary capitalize">
                        {inc.status || "—"}
                      </span>
                    </div>
                    <div className="text-sm theme-text-primary truncate">
                      {inc.title || inc.entity_value}
                    </div>
                    <div className="text-[10px] theme-text-secondary truncate">
                      {inc.entity_value}
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
export function MitrePickDrawer({
  open,
  onClose,
  onBack,
  title,
  subtitle,
  cardId,
  range,
  onPick,
}) {
  const [techniques, setTechniques] = useState([]);
  const [tactics, setTactics] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open || !cardId || !range) {
      setTechniques([]);
      setTactics([]);
      return;
    }
    setLoading(true);
    setError(null);
    api
      .securityKpi(range, cardId, { fresh: true })
      .then((card) => {
        const drill = card?.drillDown;
        if (!drill) throw new Error("No drill-down data");
        if (drill.type === "mitre-techniques") {
          setTechniques(drill.techniques || []);
          setTactics([]);
        } else if (drill.type === "mitre-tactics") {
          setTactics(drill.tactics || []);
          setTechniques([]);
        } else {
          throw new Error("Unexpected drill-down type");
        }
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Failed to load MITRE data"),
      )
      .finally(() => setLoading(false));
  }, [open, cardId, range]);

  if (!open) return null;
  const list = techniques?.length
    ? techniques.map((t) => ({
        key: t.techniqueId,
        label: t.techniqueId,
        sub: t.name,
        count: t.count,
      }))
    : (tactics || []).map((t) => ({
        key: t.name,
        label: t.name,
        sub: `${t.techniqueCount || 0} techniques`,
        count: t.count,
        techniqueIds: t.techniqueIds || [],
      }));
  return (
    <>
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
        onClick={onClose}
      />
      <div className="fixed right-0 top-0 bottom-0 w-full max-w-lg theme-bg-secondary border-l theme-border-primary z-50 overflow-y-auto shadow-2xl">
        <div className="sticky top-0 theme-bg-secondary backdrop-blur-md border-b theme-border-primary px-5 py-3 z-10">
          <DrawerTitleBar title={title} onClose={onClose} onBack={onBack} />
          {subtitle && (
            <p className="text-xs theme-text-secondary mt-1">{subtitle}</p>
          )}
        </div>
        <div className="p-5 space-y-1.5">
          {loading ? (
            <p className="text-sm theme-text-secondary">Loading MITRE data…</p>
          ) : error ? (
            <p className="text-xs text-red-400">{error}</p>
          ) : list.length === 0 ? (
            <p className="text-sm theme-text-secondary py-8 text-center">
              No MITRE tags in this window
            </p>
          ) : (
            list.map((row) => (
              <button
                key={row.key}
                type="button"
                onClick={() =>
                  onPick(
                    techniques?.length
                      ? row.key
                      : {
                          name: row.key,
                          techniqueIds: row.techniqueIds,
                          count: row.count,
                        },
                  )
                }
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg v2-fill-subtle hover:theme-bg-tertiary text-left"
              >
                <div className="min-w-0">
                  <div className="text-sm font-mono text-sky-300">
                    {row.label}
                  </div>
                  <div className="text-[10px] theme-text-secondary truncate">
                    {row.sub}
                  </div>
                </div>
                <span className="text-xs theme-text-secondary tabular-nums shrink-0 ml-2">
                  {row.count}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </>
  );
}

const SCANNER_LABELS = {
  network: "Network",
  os: "OS",
  web: "Web",
  api: "API",
  container: "Container",
  db: "Database",
  fuzzing: "Fuzzing",
};

function sevPill(label, count, tone) {
  const tones = {
    critical: "text-red-300 bg-red-500/10 border-red-500/30",
    high: "text-orange-300 bg-orange-500/10 border-orange-500/30",
    medium: "text-amber-300 bg-amber-500/10 border-amber-500/30",
    low: "text-sky-300 bg-sky-500/10 border-sky-500/30",
    info: "theme-text-secondary theme-bg-tertiary theme-border-primary",
  };
  return (
    <span
      key={label}
      className={`text-[10px] px-1.5 py-0.5 rounded border tabular-nums ${tones[tone] || tones.info}`}
    >
      {label}: {fmtNum(count)}
    </span>
  );
}

export function VulnSummaryDrawer({ open, onClose, onBack, title, subtitle, range }) {
  const [summary, setSummary] = useState(null);
  const [scanners, setScanners] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open || !range) {
      setSummary(null);
      setScanners(null);
      return;
    }
    setLoading(true);
    setError(null);
    const preset = typeof range === 'object' && range?.timeRange ? range.timeRange : range;
    fetchAllScannersVulnerabilitySummary({ interval: preset })
      .then((data) => {
        setSummary(data?.summary || {});
        setScanners(data?.scanners || {});
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Failed to load vulnerability summary"),
      )
      .finally(() => setLoading(false));
  }, [open, range]);

  if (!open) return null;
  const rows = Object.entries(scanners || {})
    .map(([key, counts]) => ({
      key,
      label: SCANNER_LABELS[key] || key,
      total: Number(counts?.total) || 0,
      counts,
    }))
    .sort((a, b) => b.total - a.total);
  const s = summary || {};
  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50" onClick={onClose} />
      <div className="fixed right-0 top-0 bottom-0 w-full max-w-md theme-bg-secondary border-l theme-border-primary z-50 overflow-y-auto shadow-2xl">
        <div className="sticky top-0 theme-bg-secondary backdrop-blur-md border-b theme-border-primary px-5 py-3 z-10">
          <DrawerTitleBar title={title || "Vulnerability Summary"} onClose={onClose} onBack={onBack} />
          {subtitle && <p className="text-xs theme-text-secondary mt-1">{subtitle}</p>}
        </div>
        <div className="p-5 space-y-5">
          {loading ? (
            <p className="text-sm theme-text-secondary">Loading vulnerability summary…</p>
          ) : error ? (
            <p className="text-xs text-red-400">{error}</p>
          ) : (
            <>
          <div className="flex flex-wrap gap-1.5">
            {sevPill("Crit", s.critical, "critical")}
            {sevPill("High", s.high, "high")}
            {sevPill("Med", s.medium, "medium")}
            {sevPill("Low", s.low, "low")}
            {sevPill("Info", s.informational, "info")}
          </div>
          <div className="space-y-2">
            <h3 className="text-xs font-semibold theme-text-secondary uppercase tracking-wide">By scanner</h3>
            {rows.map((row) => (
              <div
                key={row.key}
                className="rounded-lg border theme-border-primary v2-fill-subtle px-3 py-2.5"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-sm font-medium theme-text-primary">{row.label}</span>
                  <span className="text-sm font-semibold tabular-nums theme-text-primary">
                    {fmtNum(row.total)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {row.counts?.critical > 0 && sevPill("C", row.counts.critical, "critical")}
                  {row.counts?.high > 0 && sevPill("H", row.counts.high, "high")}
                  {row.counts?.medium > 0 && sevPill("M", row.counts.medium, "medium")}
                  {row.counts?.low > 0 && sevPill("L", row.counts.low, "low")}
                  {row.counts?.informational > 0 && sevPill("I", row.counts.informational, "info")}
                </div>
              </div>
            ))}
          </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
