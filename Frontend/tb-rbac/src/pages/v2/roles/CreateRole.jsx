import React, { useEffect, useMemo, useState } from "react";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import toast from "react-hot-toast";
import { FormInput, FormSelect } from "@tb/cybersio-platform-shared";
import { getData, postData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { clearFieldError, createRoleSchema, validateForm } from "../../../validation";
import { IAM_PRODUCT_CODE } from "../../../constants/iam";
import PermissionPicker from "./PermissionPicker";

function getApiErrorMessage(err) {
  const data = err?.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  if (data?.message) return data.message;
  if (data?.error) return data.error;
  if (Array.isArray(data?.errors) && data.errors.length) {
    return data.errors.map((e) => e.message || e).join(", ");
  }
  return err?.message || "Failed to create role.";
}

/** IAM console roles are CyberSIO-only. */
function buildProductOptions(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((p) => String(p?.code || "").toLowerCase() === IAM_PRODUCT_CODE)
    .map((p) => {
      if (!p?.id) return null;
      return {
        value: p.id,
        label: p.name ? `${p.name} (${p.code})` : p.code || p.id,
        code: p.code || "",
      };
    })
    .filter(Boolean);
}

const statusOptions = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

const emptyForm = () => ({
  name: "",
  description: "",
  status: "active",
  productId: "",
});

export default function CreateRole({
  onClose, onSave }) {
  const [apiNotice, setApiNotice] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [productOptions, setProductOptions] = useState([]);
  const [selectedPermissionIds, setSelectedPermissionIds] = useState([]);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const body = await getData(Endpoints.PERMISSION_PRODUCTS);
        const items = body?.data?.items ?? body?.data ?? body?.items ?? body ?? [];
        if (cancelled) return;
        const options = buildProductOptions(items);
        setProductOptions(options);
        if (options.length === 1) {
          setForm((f) => ({ ...f, productId: options[0].value }));
        }
      } catch {
        /* optional meta */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedProductCode = useMemo(() => {
    const match = productOptions.find((o) => o.value === form.productId);
    return match?.code || "";
  }, [productOptions, form.productId]);

  const update = (key) => (event) => {
    clearFieldError(setErrors, key);
    const value = event.target.value;
    setForm((current) => ({ ...current, [key]: value }));
    if (key === "productId") {
      setSelectedPermissionIds([]);
      clearFieldError(setErrors, "permissionIds");
    }
  };

  const submit = async () => {
    setApiNotice("");
    const validation = validateForm(createRoleSchema, {
      ...form,
      permissionIds: selectedPermissionIds,
    });
    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      status: form.status,
      productId: form.productId,
      permissionIds: [...selectedPermissionIds],
    };

    setSubmitting(true);
    try {
      await postData(Endpoints.ROLES, payload);
      toast.success("Role created successfully.");
      onSave?.(payload);
      setForm(emptyForm());
      setSelectedPermissionIds([]);
      setErrors({});
      onClose?.();
    } catch (err) {
      recordApiError(setApiNotice, err, "Failed to create role.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col">
      <FormApiNotice message={apiNotice} className="mb-3" />
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormInput
            size="sm"
            label="Role name"
            required
            placeholder="SOC_ANALYST"
            value={form.name}
            onChange={update("name")}
            error={errors.name}
          />
          <FormSelect
            size="sm"
            label="Status"
            value={form.status}
            options={statusOptions}
            onChange={update("status")}
          />
        </div>

        {productOptions.length === 1 ? (
          <FormInput
            size="sm"
            label="Product"
            required
            value={productOptions[0].label}
            disabled
          />
        ) : (
          <FormSelect
            size="sm"
            label="Product"
            required
            value={form.productId}
            options={[{ value: "", label: "Select product…" }, ...productOptions]}
            onChange={update("productId")}
            error={errors.productId}
          />
        )}

        <FormInput
          size="sm"
          label="Description"
          placeholder="Security Operations Analyst"
          value={form.description}
          onChange={update("description")}
        />

        {form.productId ? (
          <PermissionPicker
            required
            productCodeFilter={selectedProductCode}
            value={selectedPermissionIds}
            onChange={(ids) => {
              clearFieldError(setErrors, "permissionIds");
              setSelectedPermissionIds(ids);
            }}
            disabled={submitting}
            error={errors.permissionIds}
          />
        ) : (
          <p className="text-sm text-slate-500">Select a product to choose permissions.</p>
        )}
      </div>

      <div className="mt-5 flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="rounded-lg px-3 py-2 text-sm text-slate-600 transition hover:text-slate-900 disabled:opacity-60 dark:text-slate-400 dark:hover:text-white"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={submitting}
          className="btn-primary px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Creating…" : "Create Role"}
        </button>
      </div>
    </div>
  );
}
