import React, { useState } from "react";
import { KeyRound, ScanSearch, ShieldCheck, UsersRound } from "lucide-react";

const tabs = [
  "Overview",
  "Permissions",
  "Users",
  "Groups",
  "Scopes",
  "Policies",
  "Audit",
];
const StatusBadge = ({ status }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm font-medium ${
      status === "Active"
        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
        : "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400"
    }`}
  >
    <span className="h-2 w-2 rounded-full bg-current" />
    {status}
  </span>
);
const StatCard = ({ icon: Icon, value, label }) => (
  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-center dark:border-slate-800 dark:bg-slate-950/20">
    <Icon className="mx-auto h-5 w-5 text-blue-600 dark:text-blue-400" />
    <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
      {value}
    </p>
    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{label}</p>
  </div>
);

export default function RoleDetails({ role }) {
  const [activeTab, setActiveTab] = useState("Overview");
  const counts = {
    Permissions: role.permissions,
    Users: role.users,
    Groups: role.groups || 0,
    Scopes: role.scopes,
    Policies: role.policies || 0,
    Audit: 0,
  };
  return (
    <div className="text-slate-700 dark:text-slate-300">
      <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={role.status} />
          <span className="rounded-md border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-sm font-medium text-blue-700 dark:text-blue-400">
            {role.product}
          </span>
        </div>
      </div>
      <div className="overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        <div className="flex min-w-max px-5">
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`border-b-2 px-4 py-4 text-sm font-medium transition ${
                activeTab === tab
                  ? "border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-400"
                  : "border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              {tab}
              {tab !== "Overview" && (
                <span className="ml-1.5 text-xs opacity-70">
                  ({counts[tab]})
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      {activeTab === "Overview" ? (
        <div className="space-y-7 p-5">
          <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Role name
              </p>
              <p className="mt-1.5 font-medium text-slate-900 dark:text-white">
                {role.name}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Description
              </p>
              <p className="mt-1.5 font-medium text-slate-900 dark:text-white">
                {role.description}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Product
              </p>
              <p className="mt-1.5 font-medium text-slate-900 dark:text-white">
                {role.product}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Status
              </p>
              <div className="mt-1.5">
                <StatusBadge status={role.status} />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard icon={UsersRound} value={role.users} label="Users" />
            <StatCard
              icon={UsersRound}
              value={role.groups || 0}
              label="Groups"
            />
            <StatCard
              icon={KeyRound}
              value={role.permissions}
              label="Permissions"
            />
            <StatCard icon={ScanSearch} value={role.scopes} label="Scopes" />
          </div>
        </div>
      ) : (
        <div className="flex min-h-56 flex-col items-center justify-center p-6 text-center">
          <ShieldCheck className="h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">
            {activeTab} for {role.name}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {counts[activeTab] || 0} assigned {activeTab.toLowerCase()}.
          </p>
        </div>
      )}
    </div>
  );
}
