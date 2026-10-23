import React, { useState } from "react";
import { Activity, CheckCircle2, XCircle } from "lucide-react";
import { postData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";

function getApiErrorMessage(err) {
  const data = err?.response?.data;
  if (data?.message) return data.message;
  if (data?.error) return data.error;
  return err?.message || "Connection test failed.";
}

/**
 * @param {{ mode: 'draft' | 'provider', providerId?: string, buildPayload: () => object | null, disabled?: boolean }} props
 */
export default function LdapTestConnection({ mode, providerId, buildPayload, disabled }) {
  const [state, setState] = useState("idle");
  const [detail, setDetail] = useState("");

  const runTest = async () => {
    const payload = buildPayload?.();
    if (!payload) {
      setState("error");
      setDetail("Fill URL, bind DN, password, and search base first.");
      return;
    }

    setState("testing");
    setDetail("");

    try {
      const endpoint =
        mode === "provider" && providerId
          ? Endpoints.ldapProviderTest(providerId)
          : Endpoints.LDAP_PROVIDER_TEST;
      const body = await postData(endpoint, payload);
      const result = body?.data ?? body;
      setState("ok");
      setDetail(
        result?.message
          ? `${result.message}${result.latencyMs != null ? ` (${result.latencyMs} ms)` : ""}`
          : "Connection succeeded."
      );
    } catch (err) {
      setState("error");
      setDetail(getApiErrorMessage(err));
    }
  };

  const statusTone =
    state === "ok"
      ? "border-emerald-600/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
      : state === "error"
        ? "border-red-600/40 bg-red-500/10 text-red-900 dark:text-red-200"
        : "border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-600 dark:bg-slate-800/60 dark:text-slate-200";

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900/40">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Test connection</p>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Bind with the service account and read the search base.
          </p>
        </div>
        <button
          type="button"
          onClick={runTest}
          disabled={disabled || state === "testing"}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
        >
          <Activity size={16} className={state === "testing" ? "animate-pulse" : ""} />
          {state === "testing" ? "Testing…" : "Run test"}
        </button>
      </div>

      {state !== "idle" ? (
        <div className={`mt-4 flex gap-2 rounded-lg border px-3 py-2.5 text-sm ${statusTone}`}>
          {state === "testing" ? (
            <Activity size={18} className="mt-0.5 shrink-0 animate-spin" />
          ) : state === "ok" ? (
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          ) : (
            <XCircle size={18} className="mt-0.5 shrink-0" />
          )}
          <p className="min-w-0 break-words">{state === "testing" ? "Contacting directory…" : detail}</p>
        </div>
      ) : null}
    </div>
  );
}

export function ldapTestPayloadFromForm(form, { includePassword, hasStoredPassword }) {
  if (!form?.url?.trim() || !form?.bindDN?.trim() || !form?.searchBase?.trim()) {
    return null;
  }
  const password = form.bindPassword?.trim();
  if (!password && !hasStoredPassword) {
    return null;
  }

  const payload = {
    url: form.url.trim(),
    bindDN: form.bindDN.trim(),
    searchBase: form.searchBase.trim(),
    tls: form.tls || "none",
    connectTimeoutMs: parseInt(form.connectTimeoutMs, 10) || 10000,
  };
  if (form.caFile?.trim()) payload.caFile = form.caFile.trim();
  if (includePassword && password) payload.bindPassword = password;
  return payload;
}
