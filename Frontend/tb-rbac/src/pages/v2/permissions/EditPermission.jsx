import React, { useEffect, useState } from "react";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import toast from "react-hot-toast";
import { FormInput, FormSelect, Loader } from "@tb/cybersio-platform-shared";
import { getData, patchData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";

function getApiErrorMessage(err, fallback) {
  const data = err?.response?.data;
  if (data?.message) return data.message;
  return err?.message || fallback;
}

const enabledOptions = [
  { value: "true", label: "Enabled" },
  { value: "false", label: "Disabled" },
];

export default function EditPermission({
  permissionId, onClose, onSave, onDelete, canDelete }) {
  const [apiNotice, setApiNotice] = useState("");
  const [form, setForm] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const body = await getData(Endpoints.permissionById(permissionId));
        const row = body?.data ?? body;
        if (cancelled || !row) return;
        setForm({
          permissionKey: row.permission_key || "",
          productName: row.product_name || row.product_code || "",
          resourceName: row.resource_name || row.resource_code || "",
          actionCode: row.action_code || "",
          description: row.description || "",
          isEnabled: row.is_enabled !== false ? "true" : "false",
        });
      } catch (err) {
        if (!cancelled) recordApiError(setApiNotice, err, "Failed to load permission.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [permissionId]);

  const update = (key) => (event) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
  };

  const submit = async () => {
    setApiNotice("");
    setSubmitting(true);
    try {
      await patchData(Endpoints.permissionById(permissionId), {
        description: form.description.trim(),
        isEnabled: form.isEnabled === "true",
      });
      toast.success("Permission updated.");
      onSave?.();
      onClose?.();
    } catch (err) {
      recordApiError(setApiNotice, err, "Failed to update permission.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!form) {
    return (
      <div className="flex min-h-[160px] items-center justify-center">
      <FormApiNotice message={apiNotice} className="mb-3" />
        <Loader />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <FormApiNotice message={apiNotice} className="mb-3" />
      <p className="font-mono text-sm text-slate-600 dark:text-slate-400">{form.permissionKey}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormInput size="sm" label="Product" value={form.productName} disabled />
        <FormInput size="sm" label="Resource" value={form.resourceName} disabled />
        <FormInput size="sm" label="Action" value={form.actionCode} disabled className="sm:col-span-2" />
        <FormInput
          size="sm"
          label="Description"
          value={form.description}
          onChange={update("description")}
          className="sm:col-span-2"
        />
        <FormSelect
          size="sm"
          label="Status"
          value={form.isEnabled}
          onChange={update("isEnabled")}
          options={enabledOptions}
          className="sm:col-span-2"
        />
      </div>
      <div className="flex flex-wrap justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
        {/* {canDelete && onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            className="rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"
          >
            Delete
          </button>
        ) : (
          <span />
        )} */}
        <div className="flex gap-2">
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
          {submitting ? "Saving…" : "Save changes"}
        </button>
        </div>
      </div>
    </div>
  );
}
