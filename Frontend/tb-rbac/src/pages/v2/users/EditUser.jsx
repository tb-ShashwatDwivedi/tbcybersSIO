import React, { useEffect, useState } from "react";
import { recordApiError, recordFormApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import toast from "react-hot-toast";
import { FormInput, FormSelect, MultiSelectWithApiSearch, encrypt_Password } from "@tb/cybersio-platform-shared";
import { requestPasswordReset } from "@tb/cybersio-platform-shared";
import { getData, patchData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { clearFieldError, editUserSchema, validateForm } from "../../../validation";
import { useListEndpointNotice } from "../../../hooks/useListEndpointNotice";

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

function mapEntities(list, labelKey = "name") {
    if (!Array.isArray(list)) return [];
    return list
        .map((item) => {
            const value = item?.id ?? item?.value;
            if (!value) return null;
            return { value, label: item[labelKey] || item.name || item.label || String(value) };
        })
        .filter(Boolean);
}

export default function EditUser({
  userId, onClose, onSave }) {
  const [apiNotice, setApiNotice] = useState("");
    const [passwordHelp, setPasswordHelp] = useState("");
    const [emailHelp, setEmailHelp] = useState("");
    const [usernameHelp, setUsernameHelp] = useState("");
    const [form, setForm] = useState({
        username: "",
        password: "",
        email: "",
        displayName: "",
        status: "active",
        identitySource: "local",
    });
    const [selectedProfiles, setSelectedProfiles] = useState([]);
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [sendingReset, setSendingReset] = useState(false);
    const profilesHelp = useListEndpointNotice(
        Endpoints.PROFILES,
        "Could not load profiles. You may need cybersio.profile.read to assign profiles."
    );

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
                setSelectedProfiles(mapEntities(user.profiles));
            } catch (err) {
                if (!cancelled) {
                    recordApiError(setApiNotice, err, "Failed to load user.");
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
        if (key === "password" && passwordHelp) setPasswordHelp("");
        if (key === "email" && emailHelp) setEmailHelp("");
        if (key === "username" && usernameHelp) setUsernameHelp("");
        setForm((current) => ({ ...current, [key]: event.target.value }));
    };

    const submit = async () => {
        setApiNotice("");
        setPasswordHelp("");
        setEmailHelp("");
        setUsernameHelp("");
        const validation = validateForm(editUserSchema, {
            ...form,
        });
        if (!validation.success) {
            setErrors(validation.errors);
            return;
        }

        const payload = {
            username: form.username.trim(),
            email: form.email.trim(),
            displayName: form.displayName.trim(),
            profileIds: selectedProfiles.map((p) => p.value),
        };
        if (!ldapAccount) {
            payload.status = form.status;
        }
        if (localAccount && form.password.trim()) payload.password = encrypt_Password(form.password);

        setSubmitting(true);
        try {
            const body = await patchData(Endpoints.userById(userId), payload);
            toast.success("User updated successfully.");
            onSave?.(body?.data ?? { ...payload, id: userId });
            onClose?.();
        } catch (err) {
            recordFormApiError(err, "Failed to update user.", {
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

    const localAccount =
        form.identitySource === "local" ||
        form.identitySource === "Local DB" ||
        !form.identitySource;
    const ldapAccount = String(form.identitySource || "").toLowerCase() === "ldap";

    const sendResetEmail = async () => {
        const email = form.email?.trim();
        if (!email) {
            toast.error("User has no email.");
            return;
        }
        setSendingReset(true);
        try {
            const res = await requestPasswordReset({ email });
            const body = res.data?.data ?? res.data;
            toast.success(body?.message || "Reset email sent if the account is eligible.");
        } catch (err) {
            recordApiError(setApiNotice, err, "Failed to send reset email.");
        } finally {
            setSendingReset(false);
        }
    };

    if (loading) {
        return <p className="py-8 text-center text-sm text-slate-500">Loading user…</p>;
    }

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
                    <FormInput
                        size="sm"
                        label="Identity source"
                        value={localAccount ? "Local DB" : form.identitySource}
                        disabled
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
                        helpText={passwordHelp || undefined}
                        autoComplete="new-password"
                        disabled={!localAccount}
                    />
                    <FormSelect
                        size="sm"
                        label={ldapAccount ? "Status (from AD)" : "Status"}
                        value={form.status}
                        options={statusOptions}
                        onChange={update("status")}
                        disabled={ldapAccount || submitting}
                    />
                </div>

                <MultiSelectWithApiSearch
                    label="Profiles"
                    size="sm"
                    apiUrl={Endpoints.PROFILES}
                    optionLabel="name"
                    optionValue="id"
                    value={selectedProfiles}
                    onChange={setSelectedProfiles}
                    placeholder="Profile role bundles…"
                    disabled={submitting}
                    helpText={profilesHelp || undefined}
                />
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                {localAccount ? (
                    <button
                        type="button"
                        onClick={sendResetEmail}
                        disabled={sendingReset}
                        className="rounded-lg px-3 py-2 text-sm text-sky-700 hover:bg-sky-50 disabled:opacity-60 dark:text-sky-400 dark:hover:bg-sky-950/40"
                    >
                        {sendingReset ? "Sending…" : "Send password reset email"}
                    </button>
                ) : (
                    <span />
                )}
                <div className="flex gap-2">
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
        </div>
    );
}
