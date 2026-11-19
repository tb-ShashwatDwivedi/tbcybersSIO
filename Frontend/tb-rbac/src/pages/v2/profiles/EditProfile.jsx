import React, { useEffect, useState } from "react";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import toast from "react-hot-toast";
import { FormInput, FormSelect, MultiSelectWithApiSearch } from "@tb/cybersio-platform-shared";
import { getData, patchData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { clearFieldError, editProfileSchema, validateForm } from "../../../validation";
import { buildProfileProductOptions } from "../../../utils/profileProductOptions";
import { useListEndpointNotice } from "../../../hooks/useListEndpointNotice";

function getApiErrorMessage(err, fallback) {
  const data = err?.response?.data;
  if (data?.message) return data.message;
  return err?.message || fallback;
}

function mapEntities(list, labelKey = "name") {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => {
      const value = item?.id ?? item?.value;
      if (!value) return null;
      return {
        value,
        label: item[labelKey] || item.name || item.display_name || String(value),
      };
    })
    .filter(Boolean);
}

export default function EditProfile({
  profileId, onClose, onSave, productCode }) {
  const [apiNotice, setApiNotice] = useState("");
  const [form, setForm] = useState({ name: "", description: "", productId: "" });
  const [productOptions, setProductOptions] = useState([]);
  const [selectedRoles, setSelectedRoles] = useState([]);
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const rolesHelp = useListEndpointNotice(
    Endpoints.ROLES,
    "Could not load roles. You may need cybersio.role.read to assign roles."
  );
  const usersHelp = useListEndpointNotice(
    Endpoints.USERS,
    "Could not load users. You may need cybersio.user.read to assign users."
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [productsBody, profileBody] = await Promise.all([
          getData(Endpoints.PERMISSION_PRODUCTS),
          getData(Endpoints.profileById(profileId)),
        ]);
        if (cancelled) return;

        const products = productsBody?.data?.items ?? productsBody?.data ?? productsBody?.items ?? [];
        if (Array.isArray(products)) {
          setProductOptions(buildProfileProductOptions(products, { productCode }));
        }

        const profile = profileBody?.data ?? profileBody;
        setForm({
          name: profile.name || "",
          description: profile.description || "",
          productId: profile.product_id || "",
        });
        setSelectedRoles(mapEntities(profile.roles));
        setSelectedUsers(mapEntities(profile.users, "display_name"));
      } catch (err) {
        if (!cancelled) recordApiError(setApiNotice, err, "Failed to load profile.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId, productCode]);

  const update = (key) => (event) => {
    clearFieldError(setErrors, key);
    setForm((current) => ({ ...current, [key]: event.target.value }));
  };

  const submit = async () => {
    const validation = validateForm(editProfileSchema, {
      ...form,
      roleIds: selectedRoles.map((r) => r.value),
      userIds: selectedUsers.map((u) => u.value),
    });
    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      productId: form.productId || null,
      roleIds: selectedRoles.map((r) => r.value),
      userIds: selectedUsers.map((u) => u.value),
    };

    setSubmitting(true);
    try {
      await patchData(Endpoints.profileById(profileId), payload);
      toast.success("Profile updated.");
      onSave?.();
      onClose?.();
    } catch (err) {
      recordApiError(setApiNotice, err, "Failed to update profile.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <p className="py-8 text-center text-sm text-slate-500">Loading…</p>;
  }

  return (
    <div className="flex flex-col">
      <FormApiNotice message={apiNotice} className="mb-3" />
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormInput
            size="sm"
            label="Name"
            required
            value={form.name}
            onChange={update("name")}
            error={errors.name}
          />
          {productOptions.length > 1 ? (
            <FormSelect
              size="sm"
              label="Product"
              value={form.productId}
              options={productOptions}
              onChange={update("productId")}
            />
          ) : productOptions.length === 1 ? (
            <FormInput size="sm" label="Product" value={productOptions[0].label} disabled />
          ) : (
            <FormSelect
              size="sm"
              label="Product"
              value={form.productId}
              options={productOptions}
              onChange={update("productId")}
            />
          )}
        </div>
        <FormInput
          size="sm"
          label="Description"
          value={form.description}
          onChange={update("description")}
        />

        <MultiSelectWithApiSearch
          label="Roles"
          size="sm"
          apiUrl={Endpoints.ROLES}
          optionLabel="name"
          optionValue="id"
          value={selectedRoles}
          onChange={setSelectedRoles}
          placeholder="Search roles to include…"
          disabled={submitting}
          helpText={rolesHelp || undefined}
        />

        <MultiSelectWithApiSearch
          label="Users"
          size="sm"
          apiUrl={Endpoints.USERS}
          optionLabel="display_name"
          optionValue="id"
          value={selectedUsers}
          onChange={setSelectedUsers}
          placeholder="Assign users (optional)…"
          disabled={submitting}
          helpText={usersHelp || undefined}
        />
      </div>

      <div className="mt-5 flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="rounded-lg px-3 py-2 text-sm text-slate-600 dark:text-slate-400"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={submitting}
          className="btn-primary px-4 py-2 text-sm disabled:opacity-60"
        >
          {submitting ? "Saving…" : "Save changes"}
        </button>
      </div>
    </div>
  );
}
