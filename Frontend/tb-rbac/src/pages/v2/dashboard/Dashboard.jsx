import React from "react";
import { useNavigate } from "react-router-dom";
import PageHeader from "../common/PageHeader";
import { useRbacMock } from "../../../mock/RbacMockContext";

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

export default function Dashboard() {
  const navigate = useNavigate();
  const { users, roles, permissions, scopes, policies, groups, activity } = useRbacMock();
  const activeUsers = users.filter((u) => u.status === "Active").length;
  const activePolicies = policies.filter((p) => p.status === "on").length;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Overview of identity, access, and authorization activity"
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Active Users" value={activeUsers} sub={`${users.length} total`} onClick={() => navigate("/settings/users/list")} />
        <StatCard label="Roles" value={roles.length} onClick={() => navigate("/settings/roles")} />
        <StatCard label="Permissions" value={permissions.length} onClick={() => navigate("/settings/permissions")} />
        <StatCard label="Scopes" value={scopes.length} onClick={() => navigate("/settings/roles/scopes")} />
        <StatCard label="Active Policies" value={activePolicies} sub={`${policies.length} total`} onClick={() => navigate("/settings/roles/policies")} />
        <StatCard label="Groups" value={groups.length} onClick={() => navigate("/settings/users/groups")} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900/60">
        <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">Recent activity</h2>
        <ul className="space-y-2">
          {activity.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-3 text-sm">
              <span className="text-slate-700 dark:text-slate-300">{item.text}</span>
              <span className="shrink-0 font-mono text-xs text-slate-500">{item.at}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
