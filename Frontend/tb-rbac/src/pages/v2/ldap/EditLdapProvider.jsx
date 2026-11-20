import React, { useEffect, useState } from "react";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import toast from "react-hot-toast";
import { FormInput, FormSelect, Loader } from "@tb/cybersio-platform-shared";
import { getData, patchData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import {
  clearFieldError,
  editLdapProviderSchema,
  toLdapProviderPayload,
  validateForm,
} from "../../../validation";
import LdapTestConnection, { ldapTestPayloadFromForm } from "./LdapTestConnection";

function getApiErrorMessage(err, fallback) {
  const data = err?.response?.data;
  if (data?.message) return data.message;
  return err?.message || fallback;
}

const tlsOptions = [
  { value: "none", label: "None" },
  { value: "ldaps", label: "LDAPS" },
  { value: "starttls", label: "StartTLS" },
];

const enabledOptions = [
  { value: "true", label: "Enabled" },
  { value: "false", label: "Disabled" },
];

function providerToForm(p) {
  return {
    configKey: p.configKey || "",
    name: p.name || "",
    url: p.url || "",
    bindDN: p.bindDN || "",
    bindPassword: "",
    searchBase: p.searchBase || "",
    userFilter: p.userFilter || "",
    authMode: "direct",
    loginDomains: Array.isArray(p.loginDomains) ? p.loginDomains.join(", ") : "",
    userDomain: p.userDomain || "",
    emailDomain: p.emailDomain || "",
    tls: p.tls || "none",
    caFile: p.caFile || "",
    connectTimeoutMs: String(p.connectTimeoutMs ?? 10000),
    defaultRoleName: p.defaultRoleName || "",
    syncFilter: p.syncFilter || "",
    isEnabled: p.enabled === false ? "false" : "true",
    hasBindPassword: Boolean(p.hasBindPassword),
  };
}

export default function EditLdapProvider({
  providerId, onClose, onSave }) {
  const [apiNotice, setApiNotice] = useState("");
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const body = await getData(Endpoints.ldapProviderById(providerId));
        const provider = body?.data ?? body;
        if (cancelled || !provider) return;
        setForm(providerToForm(provider));
      } catch (err) {
        if (!cancelled) recordApiError(setApiNotice, err, "Failed to load provider.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [providerId]);

  const update = (key) => (event) => {
    clearFieldError(setErrors, key);
    setForm((current) => ({ ...current, [key]: event.target.value }));
  };

  const submit = async () => {
    setApiNotice("");
    const validation = validateForm(editLdapProviderSchema, form);
    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }

    const payload = toLdapProviderPayload(form, {
      includePassword: Boolean(form.bindPassword?.trim()),
    });
    delete payload.configKey;

    setSubmitting(true);
    try {
      await patchData(Endpoints.ldapProviderById(providerId), payload);
      toast.success("LDAP provider updated.");
      onSave?.();
      onClose?.();
    } catch (err) {
      recordApiError(setApiNotice, err, "Failed to update provider.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !form) {
    return (
      <div className="flex min-h-[200px] items-center justify-center">
      <FormApiNotice message={apiNotice} className="mb-3" />
        <Loader />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <FormApiNotice message={apiNotice} className="mb-3" />
      <div className="grid gap-3 sm:grid-cols-2">
        <FormInput
          size="sm"
          label="Config key"
          required
          value={form.configKey}
          disabled
          onChange={update("configKey")}
          error={errors.configKey}
        />
        <FormInput
          size="sm"
          label="Display name"
          required
          value={form.name}
          onChange={update("name")}
          error={errors.name}
        />
        <FormInput
          size="sm"
          label="LDAP URL"
          required
          value={form.url}
          onChange={update("url")}
          error={errors.url}
        />
        <FormSelect
          size="sm"
          label="TLS"
          value={form.tls}
          onChange={update("tls")}
          options={tlsOptions}
        />
        <FormInput
          size="sm"
          label="Bind DN"
          required
          value={form.bindDN}
          onChange={update("bindDN")}
          error={errors.bindDN}
          className="sm:col-span-2"
        />
        <FormInput
          size="sm"
          label={
            form.hasBindPassword
              ? "Bind password (leave blank to keep)"
              : "Bind password"
          }
          type="password"
          value={form.bindPassword}
          onChange={update("bindPassword")}
          error={errors.bindPassword}
          className="sm:col-span-2"
        />
        <FormInput
          size="sm"
          label="Search base"
          required
          value={form.searchBase}
          onChange={update("searchBase")}
          error={errors.searchBase}
          className="sm:col-span-2"
        />
        <FormInput
          size="sm"
          label="User filter"
          required
          value={form.userFilter}
          onChange={update("userFilter")}
          error={errors.userFilter}
          className="sm:col-span-2"
        />
        <FormInput
          size="sm"
          label="Login domains"
          required
          value={form.loginDomains}
          onChange={update("loginDomains")}
          error={errors.loginDomains}
          className="sm:col-span-2"
        />
        <FormInput
          size="sm"
          label="Email domain"
          value={form.emailDomain}
          onChange={update("emailDomain")}
          error={errors.emailDomain}
        />
        <FormInput
          size="sm"
          label="User domain"
          value={form.userDomain}
          onChange={update("userDomain")}
          error={errors.userDomain}
        />
        <FormInput
          size="sm"
          label="Sync filter (optional)"
          value={form.syncFilter}
          onChange={update("syncFilter")}
          error={errors.syncFilter}
          className="sm:col-span-2"
        />
        <FormInput
          size="sm"
          label="Default role name"
          value={form.defaultRoleName}
          onChange={update("defaultRoleName")}
          error={errors.defaultRoleName}
        />
        <FormInput
          size="sm"
          label="Connect timeout (ms)"
          value={form.connectTimeoutMs}
          onChange={update("connectTimeoutMs")}
          error={errors.connectTimeoutMs}
        />
        <FormInput
          size="sm"
          label="CA file path"
          value={form.caFile}
          onChange={update("caFile")}
          error={errors.caFile}
        />
        <FormSelect
          size="sm"
          label="Status"
          value={form.isEnabled}
          onChange={update("isEnabled")}
          options={enabledOptions}
        />
      </div>

      <LdapTestConnection
        mode="provider"
        providerId={providerId}
        buildPayload={() =>
          ldapTestPayloadFromForm(form, {
            includePassword: Boolean(form.bindPassword?.trim()),
            hasStoredPassword: form.hasBindPassword,
          })
        }
      />

      <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={submitting}
          className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          {submitting ? "Saving..." : "Save changes"}
        </button>
      </div>
    </div>
  );
}
