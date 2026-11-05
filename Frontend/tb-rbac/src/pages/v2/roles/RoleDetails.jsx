import React from "react";
import { Pencil, ShieldCheck, Trash2 } from "lucide-react";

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

export default function RoleDetails({ role, onEdit, onDelete }) {
  return (
    <div className="space-y-5 p-5 text-slate-700 dark:text-slate-300">
      <div className="flex items-start gap-3">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
          <ShieldCheck size={28} />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{role.name}</h2>
            <StatusBadge status={role.status} />
            <span
              className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${
                role.is_system
                  ? "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400"
                  : "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
              }`}
            >
              {role.is_system ? "System role" : "Custom role"}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {role.description || "—"}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {onEdit ? (
          <button
            type="button"
            onClick={onEdit}
            className="flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Pencil size={14} />
            Edit Role
          </button>
        ) : null}
        {onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            className="flex min-h-[36px] items-center gap-1.5 rounded-md border border-red-500/40 px-3 py-2 text-xs text-red-600 transition hover:bg-red-500/10 dark:text-red-400"
          >
            <Trash2 size={14} />
            Delete Role
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Role ID</p>
          <p className="mt-1 font-mono text-xs">{role.id || "—"}</p>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Product</p>
          <p className="mt-1 text-sm">
            {role.product_name || role.product_code || "—"}
            {role.product_name && role.product_code ? (
              <span className="ml-1 font-mono text-xs text-slate-500">({role.product_code})</span>
            ) : null}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Tenant ID</p>
          <p className="mt-1 font-mono text-xs">{role.tenant_id || "—"}</p>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Created</p>
          <p className="mt-1 font-mono text-xs">{formatDateTime(role.created_at)}</p>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Updated</p>
          <p className="mt-1 font-mono text-xs">{formatDateTime(role.updated_at)}</p>
        </div>
      </div>
    </div>
  );
}
