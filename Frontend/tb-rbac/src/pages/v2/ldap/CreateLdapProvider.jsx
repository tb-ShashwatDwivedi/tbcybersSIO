import React, { useState } from "react";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import toast from "react-hot-toast";
import { FormInput, FormSelect } from "@tb/cybersio-platform-shared";
import { postData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import {
  clearFieldError,
  createLdapProviderSchema,
  toLdapProviderPayload,
  validateForm,
} from "../../../validation";
import LdapTestConnection, { ldapTestPayloadFromForm } from "./LdapTestConnection";

function getApiErrorMessage(err) {
  const data = err?.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  if (data?.message) return data.message;
  if (data?.error) return data.error;
  return err?.message || "Failed to create LDAP provider.";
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

const emptyForm = () => ({
  configKey: "",
  name: "",
  url: "ldap://",
  bindDN: "",
  bindPassword: "",
  searchBase: "",
  userFilter: "(&(objectClass=user)(sAMAccountName={{username}}))",
  authMode: "direct",
  loginDomains: "",
  userDomain: "",
  emailDomain: "",
  tls: "none",
  caFile: "",
  connectTimeoutMs: "10000",
  defaultRoleName: "",
  syncFilter: "",
  isEnabled: "true",
});

export default function CreateLdapProvider({
  onClose, onSave }) {
  const [apiNotice, setApiNotice] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const update = (key) => (event) => {
    clearFieldError(setErrors, key);
    setForm((current) => ({ ...current, [key]: event.target.value }));
  };

  const submit = async () => {
    setApiNotice("");
    const validation = validateForm(createLdapProviderSchema, form);
    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }

    setSubmitting(true);
    try {
      await postData(
        Endpoints.LDAP_PROVIDERS,
        toLdapProviderPayload(form, { includePassword: true })
      );
      toast.success("LDAP provider created. Sync queued if enabled.");
      onSave?.();
      onClose?.();
    } catch (err) {
      recordApiError(setApiNotice, err, "Failed to create LDAP provider.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <FormApiNotice message={apiNotice} className="mb-3" />
      <div className="grid gap-3 sm:grid-cols-2">
        <FormInput
          size="sm"
          label="Config key"
          required
          value={form.configKey}
          onChange={update("configKey")}
          error={errors.configKey}
          placeholder="corp-ad"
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
          placeholder="ldap://dc.example.com:389"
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
          label="Bind password"
          required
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
          placeholder="example.com, corp.local"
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
        mode="draft"
        buildPayload={() =>
          ldapTestPayloadFromForm(form, { includePassword: true, hasStoredPassword: false })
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
          {submitting ? "Creating..." : "Create provider"}
        </button>
      </div>
    </div>
  );
}
