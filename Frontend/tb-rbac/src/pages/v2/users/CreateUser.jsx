import React, { useState } from "react";
import { recordFormApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import toast from "react-hot-toast";
import { FormInput, FormSelect, MultiSelectWithApiSearch, encrypt_Password } from "@tb/cybersio-platform-shared";
import { postData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { clearFieldError, createUserSchema, validateForm } from "../../../validation";
import { useListEndpointNotice } from "../../../hooks/useListEndpointNotice";

function getApiErrorMessage(err) {
    const data = err?.response?.data;
    if (typeof data === "string" && data.trim()) return data;
    if (data?.message) return data.message;
    if (data?.error) return data.error;
    if (Array.isArray(data?.errors) && data.errors.length) {
        return data.errors.map((e) => e.message || e).join(", ");
    }
    return err?.message || "Failed to create user.";
}

const identitySources = [
    { value: "local", label: "Local DB" },
    // { value: "AD/LDAP", label: "AD/LDAP" },
    // { value: "SAML", label: "SAML" },
    // { value: "OIDC", label: "OIDC" },
];

const statusOptions = [
    { value: "active", label: "Active" },
    { value: "inactive", label: "Inactive" },
];

const emptyForm = () => ({
    username: "",
    password: "",
    email: "",
    displayName: "",
    status: "active",
    identitySource: "local",
});

export default function CreateUser({
  onClose, onSave }) {
  const [apiNotice, setApiNotice] = useState("");
    const [passwordHelp, setPasswordHelp] = useState("");
    const [emailHelp, setEmailHelp] = useState("");
    const [usernameHelp, setUsernameHelp] = useState("");
    const [form, setForm] = useState(emptyForm);
    const [selectedRoles, setSelectedRoles] = useState([]);
    const [selectedProfiles, setSelectedProfiles] = useState([]);
    const [errors, setErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);
    const profilesHelp = useListEndpointNotice(
        Endpoints.PROFILES,
        "Could not load profiles. You may need cybersio.profile.read to assign profiles."
    );

    const update = (key) => (event) => {
        clearFieldError(setErrors, key);
        if (key === "password" && passwordHelp) setPasswordHelp("");
        if (key === "email" && emailHelp) setEmailHelp("");
        if (key === "username" && usernameHelp) setUsernameHelp("");
        if (apiNotice) setApiNotice("");
        setForm((current) => ({ ...current, [key]: event.target.value }));
    };

    const submit = async () => {
        setApiNotice("");
        setPasswordHelp("");
        setEmailHelp("");
        setUsernameHelp("");
        const validation = validateForm(createUserSchema, {
            ...form,
            roleIds: selectedRoles.map((role) => role.value),
        });
        if (!validation.success) {
            setErrors(validation.errors);
            return;
        }

        const payload = {
            username: form.username.trim(),
            password: encrypt_Password(form.password),
            email: form.email.trim(),
            displayName: form.displayName.trim() || form.username.trim(),
            status: form.status,
            roleIds: selectedRoles.map((role) => role.value),
            profileIds: selectedProfiles.map((p) => p.value),
            identitySource: form.identitySource,
        };

        setSubmitting(true);
        try {
            await postData(Endpoints.CREATE_USER, payload);
            toast.success("User created successfully.");
            onSave?.(payload);
            setForm(emptyForm());
            setSelectedRoles([]);
            setSelectedProfiles([]);
            setErrors({});
            onClose?.();
        } catch (err) {
            recordFormApiError(err, "Failed to create user.", {
                setNotice: setApiNotice,
                fieldHelps: {
                    password: setPasswordHelp,
                    email: setEmailHelp,
                    username: setUsernameHelp,
                },
            });
        } finally {
            setSubmitting(false);
        }
    };

    const localAccount = form.identitySource === "local";

    return (
        <div className="flex flex-col">
      <FormApiNotice message={apiNotice} className="mb-3" />
            <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                    <FormInput
                        size="sm"
                        label="Full name"
                        placeholder="John Smith"
                        required
                        value={form.displayName}
                        onChange={update("displayName")}
                        error={errors.displayName}
                        autoComplete="off"
                    />
                    <FormInput
                        size="sm"
                        label="Username"
                        required
                        placeholder="john.smith"
                        value={form.username}
                        onChange={update("username")}
                        error={errors.username}
                        helpText={usernameHelp || undefined}
                        autoComplete="off"
                    />
                    <FormInput
                        size="sm"
                        label="Email"
                        required
                        type="email"
                        placeholder="john@company.com"
                        value={form.email}
                        onChange={update("email")}
                        error={errors.email}
                        helpText={emailHelp || undefined}
                    />
                    <FormSelect
                        size="sm"
                        label="Identity source"
                        value={form.identitySource}
                        options={identitySources}
                        onChange={update("identitySource")}
                    />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                    <FormInput
                        size="sm"
                        label="Password"
                        required={localAccount}
                        type="password"
                        placeholder={localAccount ? "Per tenant password policy" : "Not required for federated users"}
                        value={form.password}
                        onChange={update("password")}
                        error={errors.password}
                        helpText={passwordHelp || undefined}
                        autoComplete="new-password"
                        disabled={!localAccount}
                    />
                    <FormSelect
                        size="sm"
                        label="Status"
                        value={form.status}
                        options={statusOptions}
                        onChange={update("status")}
                    />
                </div>

                {/* <MultiSelectWithApiSearch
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
                    error={errors.roleIds}
                /> */}

                <MultiSelectWithApiSearch
                    label="Profiles"
                    size="sm"
                    apiUrl={Endpoints.PROFILES}
                    optionLabel="name"
                    optionValue="id"
                    value={selectedProfiles}
                    onChange={setSelectedProfiles}
                    placeholder="Optional profile bundles…"
                    disabled={submitting}
                    helpText={profilesHelp || undefined}
                />
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg px-3 py-2 text-sm text-slate-600 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                    Cancel
                </button>
                <button
                    type="button"
                    onClick={submit}
                    disabled={submitting}
                    className="btn-primary px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {submitting ? "Creating…" : "Create User"}
                </button>
            </div>
        </div>
    );
}
