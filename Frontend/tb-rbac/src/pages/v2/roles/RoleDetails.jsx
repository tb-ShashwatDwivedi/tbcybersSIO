import React, { useEffect, useState } from "react";
import { KeyRound, Pencil, ShieldCheck, Trash2 } from "lucide-react";
import { Loader as SharedLoader } from "@tb/cybersio-platform-shared";
import FormApiNotice from "../../../components/FormApiNotice";
import { API_NOTICE_TEXT_CLASS, parseApiErrorMessage, recordApiError } from "../../../utils/apiNotice";
import { getData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";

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

function DetailSection({ title, children }) {
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{title}</h3>
      {children}
    </section>
  );
}

function PermissionRow({ permission }) {
  return (
    <li className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900/40">
      <p
        className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100"
        title={permission.permission_key}
      >
        {permission.permission_key || "—"}
      </p>
      {permission.description ? (
        <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
          {permission.description}
        </p>
      ) : null}
    </li>
  );
}

export default function RoleDetails({ role, onEdit, onDelete }) {
  const [apiNotice, setApiNotice] = useState("");
  const [detail, setDetail] = useState(role || null);
  const [loading, setLoading] = useState(Boolean(role?.id));
  const [loadNotice, setLoadNotice] = useState("");
  const roleId = role?.id;

  useEffect(() => {
    if (!roleId) return undefined;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadNotice("");
      try {
        const body = await getData(Endpoints.roleById(roleId));
        if (!cancelled) setDetail(body?.data ?? body);
      } catch (err) {
        if (!cancelled) {
          recordApiError(setApiNotice, err, "Failed to load role.");
          setLoadNotice(parseApiErrorMessage(err, "Failed to load role."));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [roleId]);

  if (loading && !detail?.permissions) {
    return (
      <div className="flex justify-center py-16">
        <SharedLoader />
      </div>
    );
  }

  if (!detail) {
    return loadNotice ? (
      <p className={`p-5 ${API_NOTICE_TEXT_CLASS}`}>{loadNotice}</p>
    ) : null;
  }

  const permissions = Array.isArray(detail.permissions) ? [...detail.permissions] : [];
  permissions.sort((a, b) =>
    String(a?.permission_key || "").localeCompare(String(b?.permission_key || ""))
  );

  return (
    <div className="space-y-5 p-5 text-slate-700 dark:text-slate-300">
      {apiNotice ? <FormApiNotice message={apiNotice} className="mb-1" /> : null}

      <div className="flex items-start gap-3">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
          <ShieldCheck size={28} />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{detail.name}</h2>
            <StatusBadge status={detail.status} />
            <span
              className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${
                detail.is_system
                  ? "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400"
                  : "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
              }`}
            >
              {detail.is_system ? "System role" : "Custom role"}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {detail.description || "—"}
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

      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/90 p-4 dark:border-slate-700 dark:bg-slate-800/40">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 text-blue-600 dark:text-blue-400">
          <KeyRound size={20} strokeWidth={1.75} />
        </div>
        <div>
          <p className="text-2xl font-semibold tabular-nums leading-none text-slate-900 dark:text-white">
            {permissions.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Permissions granted</p>
        </div>
      </div>

      <DetailSection title="Permissions">
        {permissions.length ? (
          <ul className="max-h-[min(50vh,28rem)] space-y-2 overflow-y-auto pr-1">
            {permissions.map((permission) => (
              <PermissionRow key={permission.id || permission.permission_key} permission={permission} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No permissions assigned.</p>
        )}
      </DetailSection>

      <div className="grid grid-cols-2 gap-4 border-t border-slate-200 pt-4 dark:border-slate-800">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Product</p>
          <p className="mt-1 text-sm">
            {detail.product_name || detail.product_code || "—"}
            {detail.product_name && detail.product_code ? (
              <span className="ml-1 font-mono text-xs text-slate-500">({detail.product_code})</span>
            ) : null}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Tenant</p>
          <p className="mt-1 text-sm">
            {detail.tenant_name || detail.tenantName || detail.tenant_slug || "—"}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Created</p>
          <p className="mt-1 font-mono text-xs">{formatDateTime(detail.created_at)}</p>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Updated</p>
          <p className="mt-1 font-mono text-xs">{formatDateTime(detail.updated_at)}</p>
        </div>
      </div>
    </div>
  );
}