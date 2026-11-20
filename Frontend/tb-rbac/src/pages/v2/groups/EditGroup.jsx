import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FormInput, FormSelect, MultiSelectWithApiSearch, Loader } from "@tb/cybersio-platform-shared";
import { getData, patchData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { clearFieldError, editGroupSchema, validateForm } from "../../../validation";
import { isDirectoryManagedGroup, unwrapEntity } from "./groupUtils";
import { API_NOTICE_TEXT_CLASS, parseApiErrorMessage, recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import { useListEndpointNotice } from "../../../hooks/useListEndpointNotice";

const enabledOptions = [
  { value: "true", label: "Enabled" },
  { value: "false", label: "Disabled" },
];

function mapMembers(members = []) {
  return members.map((m) => ({
    value: m.id,
    label: m.display_name || m.username || m.email || m.id,
  }));
}

function mapRoles(roles = []) {
  return roles.map((r) => ({
    value: r.id,
    label: r.name || r.id,
  }));
}

export default function EditGroup({ groupId, onClose, onSave }) {
  const [apiNotice, setApiNotice] = useState("");
  const [form, setForm] = useState({ name: "", description: "", isEnabled: true });
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [selectedRoles, setSelectedRoles] = useState([]);
  const [directoryManaged, setDirectoryManaged] = useState(false);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadNotice, setLoadNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const membersHelp = useListEndpointNotice(
    Endpoints.USERS,
    "Could not load users. You may need cybersio.user.read to pick members."
  );
  const rolesHelp = useListEndpointNotice(
    Endpoints.ROLES,
    "Could not load roles. You may need cybersio.role.read to assign roles."
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const body = await getData(Endpoints.groupById(groupId));
        const group = unwrapEntity(body);
        if (cancelled || !group) return;
        setDirectoryManaged(isDirectoryManagedGroup(group));
        setForm({
          name: group.name || "",
          description: group.description || "",
          isEnabled: group.is_enabled !== false,
        });
        setSelectedMembers(mapMembers(group.members));
        setSelectedRoles(mapRoles(group.roles));
      } catch (err) {
        if (!cancelled) {
          setLoadNotice(parseApiErrorMessage(err, "Failed to load group."));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [groupId]);

  const update = (key) => (event) => {
    clearFieldError(setErrors, key);
    setForm((current) => ({ ...current, [key]: event.target.value }));
  };

  const submit = async () => {
    setApiNotice("");
    const validation = validateForm(editGroupSchema, {
      ...form,
      isEnabled: form.isEnabled === true || form.isEnabled === "true",
      memberIds: selectedMembers.map((m) => m.value),
      roleIds: selectedRoles.map((r) => r.value),
    });
    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      isEnabled: form.isEnabled === true || form.isEnabled === "true",
      memberIds: selectedMembers.map((m) => m.value),
      roleIds: selectedRoles.map((r) => r.value),
    };

    setSubmitting(true);
    try {
      await patchData(Endpoints.groupById(groupId), payload);
      toast.success("Group updated.");
      onSave?.();
      onClose?.();
    } catch (err) {
      recordApiError(setApiNotice, err, "Failed to update group.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader />
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <FormApiNotice message={loadNotice || apiNotice} className="mb-3" />
      {directoryManaged ? (
        <p className="mb-4 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
          This group is synced from a directory. You can adjust members and role mappings; name and
          description are managed upstream.
        </p>
      ) : null}

      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormInput
            size="sm"
            label="Name"
            required
            value={form.name}
            onChange={update("name")}
            error={errors.name}
            disabled={directoryManaged || submitting}
          />
          <FormSelect
            size="sm"
            label="Status"
            value={String(form.isEnabled)}
            options={enabledOptions}
            onChange={(e) => {
              clearFieldError(setErrors, "isEnabled");
              setForm((c) => ({ ...c, isEnabled: e.target.value === "true" }));
            }}
          />
        </div>
        <FormInput
          size="sm"
          label="Description"
          value={form.description}
          onChange={update("description")}
          disabled={directoryManaged || submitting}
        />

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
          {submitting ? "Saving…" : "Save changes"}
        </button>
      </div>
    </div>
  );
}