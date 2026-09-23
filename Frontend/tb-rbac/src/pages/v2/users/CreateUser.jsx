import React, { useState } from "react";
import toast from "react-hot-toast";
import { FormInput, FormSelect, MultiSelectWithApiSearch } from "@tb/cybersio-platform-shared";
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
    return err?.message || "Failed to create user.";
}

const identitySources = [
    { value: "local", label: "Local DB" },
    { value: "AD/LDAP", label: "AD/LDAP" },
    { value: "SAML", label: "SAML" },
    { value: "OIDC", label: "OIDC" },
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

export default function CreateUser({ onClose, onSave }) {
    const [form, setForm] = useState(emptyForm);
    const [selectedRoles, setSelectedRoles] = useState([]);
    const [error, setError] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const update = (key) => (event) => {
        setError("");
        setForm((current) => ({ ...current, [key]: event.target.value }));
    };

    const validate = () => {
        if (!form.username.trim()) return "Username is required.";
        if (!form.email.trim()) return "Email is required.";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
            return "Enter a valid email address.";
        }
        if (form.identitySource === "local" && !form.password.trim()) {
            return "Password is required for Local DB users.";
        }
        if (form.password && form.password.length < 8) {
            return "Password must be at least 8 characters.";
        }
        if (!selectedRoles.length) {
            return "Select at least one role.";
        }
        return "";
    };

    const submit = async () => {
        const message = validate();
        if (message) {
            setError(message);
            return;
        }

        const payload = {
            username: form.username.trim(),
            password: form.password,
            email: form.email.trim(),
            displayName: form.displayName.trim() || form.username.trim(),
            status: form.status,
            roleIds: selectedRoles.map((role) => role.value),
            identitySource: form.identitySource,
        };

        setSubmitting(true);
        try {
            await postData(Endpoints.CREATE_USER, payload);
            toast.success("User created successfully.");
            onSave?.(payload);
            setForm(emptyForm());
            setSelectedRoles([]);
            setError("");
            onClose?.();
        } catch (err) {
            toast.error(getApiErrorMessage(err));
        } finally {
            setSubmitting(false);
        }
    };

    const localAccount = form.identitySource === "local";

    return (
        <div className="flex flex-col">
            <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                    <FormInput
                        size="sm"
                        label="Full name"
                        placeholder="John Smith"
                        required
                        value={form.displayName}
                        onChange={update("displayName")}
                        autoComplete="off"
                    />
                    <FormInput
                        size="sm"
                        label="Username"
                        required
                        placeholder="john.smith"
                        value={form.username}
                        onChange={update("username")}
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
                        placeholder={localAccount ? "Minimum 8 characters" : "Not required for federated users"}
                        value={form.password}
                        onChange={update("password")}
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
                    error={error === "Select at least one role." ? error : ""}
                />
            </div>

            {error && error !== "Select at least one role." ? (
                <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-400">
                    {error}
                </p>
            ) : null}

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
