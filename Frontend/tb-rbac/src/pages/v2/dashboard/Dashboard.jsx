import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader } from "@tb/cybersio-platform-shared";
import { Activity, Shield } from "lucide-react";
import PageHeader from "../common/PageHeader";
import { getData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { useRbacTenant } from "../../../context/RbacTenantContext";
import FormApiNotice from "../../../components/FormApiNotice";
import { parseApiErrorMessage } from "../../../utils/apiNotice";

function StatCard({ label, value, sub, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-primary/40 dark:border-slate-700 dark:bg-slate-900/60"
    >
      <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{label}</div>
      {sub ? <div className="mt-1 text-[10px] text-slate-500">{sub}</div> : null}
    </button>
  );
}

function formatWhen(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
}

function eventTone(eventType) {
  const t = String(eventType || "").toUpperCase();
  if (t.includes("SUCCESS") || t.includes("CREATED")) {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
  }
  if (t.includes("DELETED") || t.includes("FAIL") || t.includes("DENY")) {
    return "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400";
  }
  if (t.includes("UPDATED") || t.includes("ASSIGNED")) {
    return "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400";
  }
  return "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300";
}

function unwrapData(res) {
  if (!res) return null;
  if (res.data && typeof res.data === "object" && !Array.isArray(res.data)) {
    if (res.data.users != null || res.data.roles != null) return res.data;
  }
  if (res.users != null || res.roles != null) return res;
  return res.data ?? res;
}

function unwrapList(res) {
  if (!res) return [];
  const block = res.data != null && !Array.isArray(res.data) ? res.data : res;
  if (Array.isArray(block)) return block;
  if (Array.isArray(block?.items)) return block.items;
  if (Array.isArray(res.data)) return res.data;
  return [];
}

function auditActivityRow(item) {
  const eventType = item.event_type ?? item.eventType;
  const occurredAt = item.occurred_at ?? item.occurredAt ?? item.created_at;
  const action = item.action_code ?? item.actionCode;
  const resource = item.resource_code ?? item.resourceCode;
  const message =
    item.reason ||
    item.message ||
    [action, resource].filter(Boolean).join(" · ") ||
    "—";
  return {
    id: item.id,
    eventType,
    occurredAt,
    message,
    actorDisplayName: item.actor_display_name ?? item.actorDisplayName,
    actorUsername: item.actor_username ?? item.actorUsername,
    actorUserId: item.actor_user_id ?? item.actorUserId,
    resourceCode: resource,
    actionCode: action,
  };
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { tenantId, tenantRevision } = useRbacTenant();
  const [kpis, setKpis] = useState(null);
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!tenantId) {
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const [kpisRes, logsRes] = await Promise.all([
          getData(Endpoints.DASHBOARD_KPIS),
          getData(`${Endpoints.AUDIT_LOGS}?page=0&limit=5`),
        ]);
        if (cancelled) return;
        setKpis(unwrapData(kpisRes));
        setActivity(unwrapList(logsRes).map(auditActivityRow));
      } catch (err) {
        if (!cancelled) {
          setError(err?.response?.data?.message || err?.message || "Failed to load dashboard.");
          setKpis(null);
          setActivity([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [tenantId, tenantRevision]);

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <Loader />
      </div>
    );
  }

  const users = kpis?.users ?? { active: 0, total: 0 };
  const policies = kpis?.policies ?? { active: 0, total: 0 };

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Overview of identity, access, and authorization activity"
      />

      {error ? (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </p>
      ) : null}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard
          label="Active users"
          value={users.active ?? 0}
          sub={`${users.total ?? 0} total`}
          onClick={() => navigate("/settings/users")}
        />
        <StatCard label="Roles" value={kpis?.roles ?? 0} onClick={() => navigate("/settings/roles")} />
        <StatCard
          label="Permissions"
          value={kpis?.permissions ?? 0}
          onClick={() => navigate("/settings/permissions")}
        />
        <StatCard
          label="Active policies"
          value={policies.active ?? 0}
          sub={`${policies.total ?? 0} total`}
          onClick={() => navigate("/settings/policies")}
        />
        <StatCard label="Groups" value={kpis?.groups ?? 0} onClick={() => navigate("/settings/groups")} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/60">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-slate-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Recent audit activity</h2>
          </div>
          <button
            type="button"
            onClick={() => navigate("/settings/audit")}
            className="text-xs font-medium text-blue-600 hover:text-blue-500 dark:text-blue-400"
          >
            View all
          </button>
        </div>

        {activity.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500">No recent activity for this tenant.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {activity.map((item) => (
              <li key={item.id} className="flex gap-3 px-4 py-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800">
                  <Shield className="h-4 w-4 text-slate-500" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${eventTone(
                        item.eventType
                      )}`}
                    >
                      {item.eventType?.replace(/_/g, " ") || "EVENT"}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {formatWhen(item.occurredAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">
                    {item.message || "—"}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {item.actorDisplayName ||
                      item.actorUsername ||
                      (item.actorUserId
                        ? `${String(item.actorUserId).slice(0, 8)}…`
                        : "System")}
                    {item.resourceCode && item.actionCode
                      ? ` · ${item.resourceCode}.${item.actionCode}`
                      : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
