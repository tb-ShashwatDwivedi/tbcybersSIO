import React, { useState } from "react";
import toast from "react-hot-toast";
import { FormInput, MultiSelectWithApiSearch } from "@tb/cybersio-platform-shared";
import { postData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";

function getApiErrorMessage(err) {
  const data = err?.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  if (data?.message) return data.message;
  if (data?.error) return data.error;
  if (Array.isArray(data?.errors) && data.errors.length) {
    return data.errors.map((e) => e.message || e).join(", ");
  }
  return err?.message || "Failed to create group.";
}

const emptyForm = () => ({
  name: "",
  description: "",
});

export default function CreateGroup({ onClose, onSave }) {
  const [form, setForm] = useState(emptyForm);
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [selectedRoles, setSelectedRoles] = useState([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const update = (key) => (event) => {
    setError("");
    setForm((current) => ({ ...current, [key]: event.target.value }));
  };

  const validate = () => {
    if (!form.name.trim()) return "Group name is required.";
    if (!selectedMembers.length) return "Select at least one member.";
    if (!selectedRoles.length) return "Select at least one role.";
    return "";
  };

  const submit = async () => {
    const message = validate();
    if (message) {
      setError(message);
      toast.error(message);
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
      setError("");
      onClose?.();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const inlineErrors = ["Select at least one member.", "Select at least one role."];

  return (
    <div className="flex flex-col">
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormInput
            size="sm"
            label="Name"
            required
            placeholder="SOC-Analysts"
            value={form.name}
            onChange={update("name")}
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
            setError("");
            setSelectedMembers(selected);
          }}
          placeholder="Search users…"
          disabled={submitting}
          error={error === "Select at least one member." ? error : ""}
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
            setError("");
            setSelectedRoles(selected);
          }}
          placeholder="Search roles…"
          disabled={submitting}
          error={error === "Select at least one role." ? error : ""}
        />
      </div>

      {error && !inlineErrors.includes(error) ? (
        <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      ) : null}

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
