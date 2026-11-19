import React, { useState } from "react";
import toast from "react-hot-toast";
import { FormInput, MultiSelectWithApiSearch } from "@tb/cybersio-platform-shared";
import { postData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { clearFieldError, createGroupSchema, validateForm } from "../../../validation";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import { useListEndpointNotice } from "../../../hooks/useListEndpointNotice";

const emptyForm = () => ({
  name: "",
  description: "",
});

export default function CreateGroup({ onClose, onSave }) {
  const [form, setForm] = useState(emptyForm);
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [selectedRoles, setSelectedRoles] = useState([]);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [apiNotice, setApiNotice] = useState("");

  const membersHelp = useListEndpointNotice(
    Endpoints.USERS,
    "Could not load users. You may need cybersio.user.read to pick members."
  );
  const rolesHelp = useListEndpointNotice(
    Endpoints.ROLES,
    "Could not load roles. You may need cybersio.role.read to assign roles."
  );

  const update = (key) => (event) => {
    clearFieldError(setErrors, key);
    setForm((current) => ({ ...current, [key]: event.target.value }));
  };

  const submit = async () => {
    setApiNotice("");
    const validation = validateForm(createGroupSchema, {
      ...form,
      memberIds: selectedMembers.map((member) => member.value),
      roleIds: selectedRoles.map((role) => role.value),
    });
    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      memberIds: selectedMembers.map((member) => member.value),
      roleIds: selectedRoles.map((role) => role.value),
    };

    setSubmitting(true);
    try {
      await postData(Endpoints.GROUPS, payload);
      toast.success("Group created successfully.");
      onSave?.(payload);
      setForm(emptyForm());
      setSelectedMembers([]);
      setSelectedRoles([]);
      setErrors({});
      onClose?.();
    } catch (err) {
      recordApiError(setApiNotice, err, "Failed to create group.");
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
            placeholder="SOC-Analysts"
            value={form.name}
            onChange={update("name")}
            error={errors.name}
          />
          <FormInput
            size="sm"
            label="Description"
            placeholder="Security Operations Center analysts"
            value={form.description}
            onChange={update("description")}
          />
        </div>

        <MultiSelectWithApiSearch
          label="Members"
          required
          size="sm"
          apiUrl={Endpoints.USERS}
          optionLabel="display_name"
          optionValue="id"
          value={selectedMembers}
          onChange={(selected) => {
            clearFieldError(setErrors, "memberIds");
            setSelectedMembers(selected);
          }}
          placeholder="Search users…"
          disabled={submitting}
          error={errors.memberIds}
          helpText={membersHelp || undefined}
        />

        <MultiSelectWithApiSearch
          label="Roles"
          required
          size="sm"
          apiUrl={Endpoints.ROLES}
          optionLabel="name"
          optionValue="id"
          value={selectedRoles}
          onChange={(selected) => {
            clearFieldError(setErrors, "roleIds");
            setSelectedRoles(selected);
          }}
          placeholder="Search roles…"
          disabled={submitting}
          error={errors.roleIds}
          helpText={rolesHelp || undefined}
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
          {submitting ? "Creating…" : "Create Group"}
        </button>
      </div>
    </div>
  );
}