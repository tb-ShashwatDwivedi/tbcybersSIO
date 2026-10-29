import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FormInput, FormSelect } from "@tb/cybersio-platform-shared";
import { getData, patchData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { clearFieldError, editRoleSchema, validateForm } from "../../../validation";
import PermissionPicker from "./PermissionPicker";
import { IAM_PRODUCT_CODE } from "../../../constants/iam";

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

const statusOptions = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

function mapPermissionEntries(role) {
  const raw = role?.permissions ?? role?.permission_ids ?? role?.permissionIds ?? [];
  if (!Array.isArray(raw)) return { allIds: [], otherProductIds: [] };
  const allIds = [];
  const otherProductIds = [];
  raw.forEach((item) => {
    const id = typeof item === "object" ? item?.id ?? item?.permission_id : item;
    if (!id) return;
    allIds.push(id);
    const code = String(item?.product_code || "").trim().toLowerCase();
    if (code && code !== IAM_PRODUCT_CODE) {
      otherProductIds.push(id);
    }
  });
  return { allIds, otherProductIds };
}

export default function EditRole({ roleId, onClose, onSave }) {
  const [form, setForm] = useState({ name: "", description: "", status: "active" });
  const [selectedPermissionIds, setSelectedPermissionIds] = useState([]);
  const [otherProductPermissionIds, setOtherProductPermissionIds] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const body = await getData(Endpoints.roleById(roleId));
        const role = body?.data ?? body;
        if (cancelled || !role) return;
        setForm({
          name: role.name || "",
          description: role.description || "",
          status: role.status || "active",
        });
        const { allIds, otherProductIds } = mapPermissionEntries(role);
        setOtherProductPermissionIds(otherProductIds);
        const cybersioIds = allIds.filter((id) => !otherProductIds.includes(id));
        setSelectedPermissionIds(cybersioIds);
      } catch (err) {
        if (!cancelled) {
          toast.error(getApiErrorMessage(err, "Failed to load role."));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [roleId]);

  const update = (key) => (event) => {
    clearFieldError(setErrors, key);
    setForm((current) => ({ ...current, [key]: event.target.value }));
  };

  const submit = async () => {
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
      permissionIds: [...new Set([...otherProductPermissionIds, ...selectedPermissionIds])],
    };

    setSubmitting(true);
    try {
      const body = await patchData(Endpoints.roleById(roleId), payload);
      toast.success("Role updated successfully.");
      onSave?.(body?.data ?? { ...payload, id: roleId });
      onClose?.();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update role."));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <p className="py-8 text-center text-sm text-slate-500">Loading role…</p>;
  }

  return (
    <div className="flex flex-col">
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

        <FormInput
          size="sm"
          label="Description"
          placeholder="Security Operations Analyst"
          value={form.description}
          onChange={update("description")}
        />

        <PermissionPicker
          required
          productCodeFilter={IAM_PRODUCT_CODE}
          value={selectedPermissionIds}
          onChange={(ids) => {
            clearFieldError(setErrors, "permissionIds");
            setSelectedPermissionIds(ids);
          }}
          disabled={submitting}
          error={errors.permissionIds}
        />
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
