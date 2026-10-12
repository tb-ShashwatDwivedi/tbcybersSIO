import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FormInput, FormSelect, MultiSelectWithApiSearch } from "@tb/cybersio-platform-shared";
import { getData, patchData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { clearFieldError, editUserSchema, validateForm } from "../../../validation";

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

function mapRoles(roles) {
    if (!Array.isArray(roles)) return [];
    return roles
        .map((role) => {
            const value = role?.id ?? role?.value;
            if (!value) return null;
            return { value, label: role.name || role.label || String(value) };
        })
        .filter(Boolean);
}

export default function EditUser({ userId, onClose, onSave }) {
    const [form, setForm] = useState({
        username: "",
        password: "",
        email: "",
        displayName: "",
        status: "active",
        identitySource: "local",
    });
    const [selectedRoles, setSelectedRoles] = useState([]);
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setLoading(true);
            try {
                const body = await getData(Endpoints.userById(userId));
                const user = body?.data ?? body;
                if (cancelled || !user) return;
                setForm({
                    username: user.username || "",
                    password: "",
                    email: user.email || "",
                    displayName: user.display_name || user.displayName || "",
                    status: user.status || "active",
                    identitySource: user.identity_source || user.identitySource || "local",
                });
                setSelectedRoles(mapRoles(user.roles));
            } catch (err) {
                if (!cancelled) {
                    toast.error(getApiErrorMessage(err, "Failed to load user."));
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [userId]);

    const update = (key) => (event) => {
        clearFieldError(setErrors, key);
        setForm((current) => ({ ...current, [key]: event.target.value }));
    };

    const submit = async () => {
        const validation = validateForm(editUserSchema, {
            ...form,
            roleIds: selectedRoles.map((role) => role.value),
        });
        if (!validation.success) {
            setErrors(validation.errors);
            return;
        }

        const payload = {
            username: form.username.trim(),
            email: form.email.trim(),
            displayName: form.displayName.trim(),
            status: form.status,
            identitySource: form.identitySource,
            roleIds: selectedRoles.map((role) => role.value),
        };
        if (form.password.trim()) payload.password = form.password;

        setSubmitting(true);
        try {
            const body = await patchData(Endpoints.userById(userId), payload);
            toast.success("User updated successfully.");
            onSave?.(body?.data ?? { ...payload, id: userId });
            onClose?.();
        } catch (err) {
            toast.error(getApiErrorMessage(err, "Failed to update user."));
        } finally {
            setSubmitting(false);
        }
    };

    const localAccount = form.identitySource === "local";

    if (loading) {
        return <p className="py-8 text-center text-sm text-slate-500">Loading user…</p>;
    }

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
                        type="password"
                        placeholder={localAccount ? "Leave blank to keep current password" : "Not required for federated users"}
                        value={form.password}
                        onChange={update("password")}
                        error={errors.password}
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
                        clearFieldError(setErrors, "roleIds");
                        setSelectedRoles(selected);
                    }}
                    placeholder="Search roles…"
                    error={errors.roleIds}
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
                    {submitting ? "Saving…" : "Save changes"}
                </button>
            </div>
        </div>
    );
}
