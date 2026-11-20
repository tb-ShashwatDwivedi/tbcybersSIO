import React, { useState } from "react";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import toast from "react-hot-toast";
import { FormInput, FormSelect } from "@tb/cybersio-platform-shared";
import { postData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { clearFieldError, createTenantSchema, validateForm } from "../../../validation";

function getApiErrorMessage(err) {
  const data = err?.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  if (data?.message) return data.message;
  if (data?.error) return data.error;
  return err?.message || "Failed to create tenant.";
}

const statusOptions = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

const emptyForm = () => ({
  name: "",
  slug: "",
  status: "active",
  adminUsername: "",
  adminEmail: "",
  adminPassword: "",
  adminDisplayName: "",
});

export default function CreateTenant({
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
    const validation = validateForm(createTenantSchema, form);
    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }

    const payload = {
      name: form.name.trim(),
      slug: form.slug.trim(),
      status: form.status,
      settings: {},
      adminUsername: form.adminUsername.trim(),
      adminEmail: form.adminEmail.trim(),
      adminPassword: form.adminPassword,
      adminDisplayName: form.adminDisplayName.trim(),
    };

    setSubmitting(true);
    try {
      await postData(Endpoints.TENANTS, payload);
      toast.success("Tenant created.");
      onSave?.();
      onClose?.();
    } catch (err) {
      recordApiError(setApiNotice, err, "Failed to create tenant.");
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
          label="Organization name"
          required
          value={form.name}
          onChange={update("name")}
          error={errors.name}
          placeholder="Acme Corporation"
        />
        <FormInput
          size="sm"
          label="Slug"
          required
          value={form.slug}
          onChange={update("slug")}
          error={errors.slug}
          placeholder="acme-corp"
        />
        <FormSelect
          size="sm"
          label="Status"
          value={form.status}
          onChange={update("status")}
          options={statusOptions}
        />
      </div>

      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Initial admin</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormInput
          size="sm"
          label="Username"
          required
          value={form.adminUsername}
          onChange={update("adminUsername")}
          error={errors.adminUsername}
        />
        <FormInput
          size="sm"
          label="Display name"
          required
          value={form.adminDisplayName}
          onChange={update("adminDisplayName")}
          error={errors.adminDisplayName}
        />
        <FormInput
          size="sm"
          label="Email"
          type="email"
          required
          value={form.adminEmail}
          onChange={update("adminEmail")}
          error={errors.adminEmail}
        />
        <FormInput
          size="sm"
          label="Password"
          type="password"
          required
          value={form.adminPassword}
          onChange={update("adminPassword")}
          error={errors.adminPassword}
        />
      </div>

      <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-200"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={submitting}
          className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          {submitting ? "Creating…" : "Create tenant"}
        </button>
      </div>
    </div>
  );
}
