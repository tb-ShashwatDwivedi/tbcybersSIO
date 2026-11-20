import React, { useEffect, useMemo, useState } from "react";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import toast from "react-hot-toast";
import { FormInput, FormSelect } from "@tb/cybersio-platform-shared";
import { getData, patchData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { clearFieldError, editRoleSchema, validateForm } from "../../../validation";
import { IAM_PRODUCT_CODE } from "../../../constants/iam";
import PermissionPicker from "./PermissionPicker";

function getApiErrorMessage(err, fallback) {
  const data = err?.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  if (data?.message) return data.message;
  if (data?.error) return data.error;
  if (Array.isArray(data?.errors) && data.errors.length) {
    return data.errors.map((item) => item.message || item).join(", ");
  }
  return err?.message || fallback;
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

function mapPermissionIds(role) {
  const raw = role?.permissions ?? role?.permission_ids ?? role?.permissionIds ?? [];
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === "object" ? item?.id ?? item?.permission_id : item))
    .filter(Boolean);
}

export default function EditRole({
  roleId, onClose, onSave }) {
  const [apiNotice, setApiNotice] = useState("");
  const [form, setForm] = useState({
    name: "",
    description: "",
    status: "active",
    productId: "",
  });
  const [productOptions, setProductOptions] = useState([]);
  const [isSystem, setIsSystem] = useState(false);
  const [selectedPermissionIds, setSelectedPermissionIds] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [productsBody, roleBody] = await Promise.all([
          getData(Endpoints.PERMISSION_PRODUCTS),
          getData(Endpoints.roleById(roleId)),
        ]);
        if (cancelled) return;

        const items = productsBody?.data?.items ?? productsBody?.data ?? productsBody?.items ?? [];
        if (Array.isArray(items)) setProductOptions(buildProductOptions(items));

        const role = roleBody?.data ?? roleBody;
        if (!role) return;
        setIsSystem(Boolean(role.is_system));
        setForm({
          name: role.name || "",
          description: role.description || "",
          status: role.status || "active",
          productId: role.product_id || role.productId || "",
        });
        setSelectedPermissionIds(mapPermissionIds(role));
      } catch (err) {
        if (!cancelled) {
          recordApiError(setApiNotice, err, "Failed to load role.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [roleId]);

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
    const validation = validateForm(editRoleSchema, {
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
      permissionIds: [...selectedPermissionIds],
    };
    if (!isSystem) {
      payload.productId = form.productId;
    }

    setSubmitting(true);
    try {
      const body = await patchData(Endpoints.roleById(roleId), payload);
      toast.success("Role updated successfully.");
      onSave?.(body?.data ?? { ...payload, id: roleId });
      onClose?.();
    } catch (err) {
      recordApiError(setApiNotice, err, "Failed to update role.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <p className="py-8 text-center text-sm text-slate-500">Loading role…</p>;
  }

  const productLabel =
    productOptions.find((o) => o.value === form.productId)?.label || form.productId || "—";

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
            disabled={isSystem}
          />
          <FormSelect
            size="sm"
            label="Status"
            value={form.status}
            options={statusOptions}
            onChange={update("status")}
            disabled={isSystem}
          />
        </div>

        {isSystem ? (
          <FormInput size="sm" label="Product" value={productLabel} disabled />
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
          {submitting ? "Saving…" : "Save changes"}
        </button>
      </div>
    </div>
  );
}
