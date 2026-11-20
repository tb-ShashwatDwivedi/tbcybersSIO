import React, { useEffect, useState } from "react";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import toast from "react-hot-toast";
import { FormInput, FormSelect, MultiSelectWithApiSearch } from "@tb/cybersio-platform-shared";
import { getData, postData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { clearFieldError, createProfileSchema, validateForm } from "../../../validation";
import { buildProfileProductOptions } from "../../../utils/profileProductOptions";
import { useListEndpointNotice } from "../../../hooks/useListEndpointNotice";

function getApiErrorMessage(err) {
  const data = err?.response?.data;
  if (data?.message) return data.message;
  if (data?.error) return data.error;
  return err?.message || "Failed to create profile.";
}

const emptyForm = () => ({
  name: "",
  description: "",
  productId: "",
});

export default function CreateProfile({
  onClose, onSave, productCode }) {
  const [apiNotice, setApiNotice] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [productOptions, setProductOptions] = useState([]);
  const [selectedRoles, setSelectedRoles] = useState([]);
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [errors, setErrors] = useState({});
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
        const body = await getData(Endpoints.PERMISSION_PRODUCTS);
        const items = body?.data?.items ?? body?.data ?? body?.items ?? body ?? [];
        if (cancelled || !Array.isArray(items)) return;
        const options = buildProfileProductOptions(items, { productCode });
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
  }, [productCode]);

  const update = (key) => (event) => {
    clearFieldError(setErrors, key);
    setForm((current) => ({ ...current, [key]: event.target.value }));
  };

  const submit = async () => {
    setApiNotice("");
    const validation = validateForm(createProfileSchema, {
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
      description: form.description.trim() || undefined,
      productId: form.productId || null,
      roleIds: selectedRoles.map((r) => r.value),
      userIds: selectedUsers.map((u) => u.value),
    };

    setSubmitting(true);
    try {
      await postData(Endpoints.PROFILES, payload);
      toast.success("Profile created.");
      onSave?.();
      onClose?.();
    } catch (err) {
      recordApiError(setApiNotice, err, "Failed to create profile.");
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
            label="Name"
            required
            placeholder="CyberSIO admin kit"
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
          ) : null}
        </div>
        <FormInput
          size="sm"
          label="Description"
          placeholder="Role bundle for CyberSIO IAM users"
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
          placeholder="Assign users now (optional)…"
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
          {submitting ? "Creating…" : "Create profile"}
        </button>
      </div>
    </div>
  );
}
