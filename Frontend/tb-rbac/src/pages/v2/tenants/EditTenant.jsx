import React, { useEffect, useState } from "react";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import toast from "react-hot-toast";
import { FormInput, FormSelect, Loader } from "@tb/cybersio-platform-shared";
import { getTenantById, patchData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { clearFieldError, editTenantSchema, validateForm } from "../../../validation";

function getApiErrorMessage(err, fallback) {
  const data = err?.response?.data;
  if (data?.message) return data.message;
  return err?.message || fallback;
}

const statusOptions = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

export default function EditTenant({
  tenantId, onClose, onSave }) {
  const [apiNotice, setApiNotice] = useState("");
  const [form, setForm] = useState({ name: "", slug: "", status: "active" });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const body = await getTenantById(tenantId);
        const tenant = body?.data ?? body;
        if (cancelled || !tenant) return;
        setForm({
          name: tenant.name || "",
          slug: tenant.slug || "",
          status: tenant.status === "inactive" ? "inactive" : "active",
        });
      } catch (err) {
        if (!cancelled) recordApiError(setApiNotice, err, "Failed to load tenant.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tenantId]);

  const update = (key) => (event) => {
    clearFieldError(setErrors, key);
    setForm((current) => ({ ...current, [key]: event.target.value }));
  };

  const submit = async () => {
    setApiNotice("");
    const validation = validateForm(editTenantSchema, form);
    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }

    const payload = {
      name: form.name.trim(),
      slug: form.slug.trim(),
      status: form.status,
    };

    setSubmitting(true);
    try {
      await patchData(Endpoints.tenantById(tenantId), payload);
      toast.success("Tenant updated.");
      onSave?.();
      onClose?.();
    } catch (err) {
      recordApiError(setApiNotice, err, "Failed to update tenant.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[200px] items-center justify-center">
        <Loader />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <FormInput
          size="sm"
          label="Organization name"
          required
          value={form.name}
          onChange={update("name")}
          error={errors.name}
        />
        <FormInput
          size="sm"
          label="Slug"
          required
          value={form.slug}
          onChange={update("slug")}
          error={errors.slug}
        />
        <FormSelect
          size="sm"
          label="Status"
          value={form.status}
          onChange={update("status")}
          options={statusOptions}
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
          {submitting ? "Saving…" : "Save changes"}
        </button>
      </div>
    </div>
  );
}
