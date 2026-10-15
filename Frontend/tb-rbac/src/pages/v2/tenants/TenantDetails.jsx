import React from "react";
import { Building2, Pencil, Trash2 } from "lucide-react";

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
};

const StatusBadge = ({ status }) => {
  const normalized = String(status || "").toLowerCase();
  const isActive = normalized === "active";
  const label = status
    ? String(status).charAt(0).toUpperCase() + String(status).slice(1).toLowerCase()
    : "—";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm font-medium ${
        isActive
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          : "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400"
      }`}
    >
      <span className="h-2 w-2 rounded-full bg-current" />
      {label}
    </span>
  );
};

export default function TenantDetails({ tenant, onEdit, onDelete }) {
  const isPlatform = tenant?.settings?.is_platform === true;

  return (
    <div className="space-y-5 p-5 text-slate-700 dark:text-slate-300">
      <div className="flex items-start gap-3">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
          <Building2 size={28} />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {tenant.name || "—"}
            </h2>
            <StatusBadge status={tenant.status} />
            {isPlatform ? (
              <span className="inline-flex rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-400">
                Platform
              </span>
            ) : null}
          </div>
          <p className="mt-1 font-mono text-sm text-slate-600 dark:text-slate-400">
            {tenant.slug || "—"}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          <Pencil size={16} />
          Edit
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={isPlatform}
          title={isPlatform ? "Platform tenant cannot be deleted" : "Delete tenant"}
          className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"
        >
          <Trash2 size={16} />
          Delete
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Tenant ID</p>
          <p className="mt-1 font-mono text-xs break-all">{tenant.id || "—"}</p>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Created</p>
          <p className="mt-1 text-sm">{formatDateTime(tenant.created_at)}</p>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Updated</p>
          <p className="mt-1 text-sm">{formatDateTime(tenant.updated_at)}</p>
        </div>
      </div>
    </div>
  );
}
