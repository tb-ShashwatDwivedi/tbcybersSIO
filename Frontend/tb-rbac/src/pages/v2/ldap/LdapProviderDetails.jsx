import React, { useState } from "react";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import toast from "react-hot-toast";
import { Network, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { postData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import LdapTestConnection, { ldapTestPayloadFromForm } from "./LdapTestConnection";

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
};

const StatusBadge = ({ enabled }) => {
  const isActive = enabled !== false;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm font-medium ${
        isActive
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          : "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400"
      }`}
    >
      <span className="h-2 w-2 rounded-full bg-current" />
      {isActive ? "Enabled" : "Disabled"}
    </span>
  );
};

function Field({ label, children }) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">{label}</p>
      <div className="mt-1 text-sm break-all text-slate-800 dark:text-slate-200">{children}</div>
    </div>
  );
}

export default function LdapProviderDetails({
  provider,
  canUpdate = false,
  canDelete = false,
  onEdit,
  onDelete,
  onSynced,
}) {
  const [apiNotice, setApiNotice] = useState("");
  const [syncing, setSyncing] = useState(false);

  const sync = async () => {
    if (!provider?.id) return;
    setSyncing(true);
    try {
      const body = await postData(Endpoints.ldapProviderSync(provider.id), {});
      const stats = body?.data ?? body;
      if (stats?.skipped && stats?.reason === "in_flight") {
        toast("Sync already running.");
      } else {
        toast.success(
          `Sync done: created ${stats?.created ?? 0}, updated ${stats?.updated ?? 0}, skipped ${stats?.skipped ?? 0}, removed ${stats?.removed ?? 0} (searched ${stats?.searched ?? 0}).`
        );
      }
      onSynced?.();
    } catch (err) {
      const data = err?.response?.data;
      recordApiError(setApiNotice, err, "Sync failed.");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-5 p-5 text-slate-700 dark:text-slate-300">
      <FormApiNotice message={apiNotice} className="mb-3" />
      <div className="flex items-start gap-3">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
          <Network size={28} />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {provider.name || "—"}
            </h2>
            <StatusBadge enabled={provider.enabled} />
          </div>
          <p className="mt-1 font-mono text-sm text-slate-600 dark:text-slate-400">
            {provider.configKey || "—"}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {canUpdate ? (
          <button
            type="button"
            onClick={sync}
            disabled={syncing || provider.enabled === false}
            title={provider.enabled === false ? "Enable provider before sync" : "Sync users now"}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <RefreshCw size={16} className={syncing ? "animate-spin" : ""} />
            {syncing ? "Syncing..." : "Sync now"}
          </button>
        ) : null}
        {canUpdate && onEdit ? (
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Pencil size={16} />
            Edit
          </button>
        ) : null}
        {canDelete && onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"
          >
            <Trash2 size={16} />
            Delete
          </button>
        ) : null}
      </div>

      {canUpdate ? (
        <LdapTestConnection
          mode="provider"
          providerId={provider.id}
          buildPayload={() =>
            ldapTestPayloadFromForm(
              {
                url: provider.url,
                bindDN: provider.bindDN,
                searchBase: provider.searchBase,
                tls: provider.tls || "none",
                connectTimeoutMs: provider.connectTimeoutMs,
                caFile: provider.caFile,
                bindPassword: "",
              },
              { includePassword: false, hasStoredPassword: provider.hasBindPassword }
            )
          }
          disabled={!provider.hasBindPassword}
        />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="URL">{provider.url || "—"}</Field>
        <Field label="TLS">{provider.tls || "—"}</Field>
        <Field label="Bind DN">{provider.bindDN || "—"}</Field>
        <Field label="Password set">{provider.hasBindPassword ? "Yes" : "No"}</Field>
        <Field label="Search base">{provider.searchBase || "—"}</Field>
        <Field label="Auth mode">{provider.authMode || "direct"}</Field>
        <Field label="User filter">
          <span className="font-mono text-xs">{provider.userFilter || "—"}</span>
        </Field>
        <Field label="Sync filter">
          <span className="font-mono text-xs">{provider.syncFilter || "—"}</span>
        </Field>
        <Field label="Login domains">
          {(provider.loginDomains || []).join(", ") || "—"}
        </Field>
        <Field label="Email domain">{provider.emailDomain || "—"}</Field>
        <Field label="User domain">{provider.userDomain || "—"}</Field>
        <Field label="Default role">{provider.defaultRoleName || "—"}</Field>
        <Field label="Timeout (ms)">{provider.connectTimeoutMs ?? "—"}</Field>
        <Field label="CA file">{provider.caFile || "—"}</Field>
        <Field label="Created">{formatDateTime(provider.createdAt)}</Field>
        <Field label="Updated">{formatDateTime(provider.updatedAt)}</Field>
      </div>
    </div>
  );
}
