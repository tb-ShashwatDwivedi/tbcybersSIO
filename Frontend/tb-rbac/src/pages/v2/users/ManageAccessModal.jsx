import React, { useEffect, useRef, useState } from "react";
import { Check, Shield, X } from "lucide-react";

export const availableRoles = [
    { value: "super_admin", label: "Super Administrator", description: "Full platform and tenant administration" },
    { value: "admin", label: "Administrator", description: "Manage users, roles, and platform configuration" },
    { value: "IT_ADMIN", label: "IT Administrator", description: "Administer identity and IT operations" },
    { value: "security_analyst", label: "Security Analyst", description: "Investigate alerts and security events" },
    { value: "operator", label: "Operator", description: "Operate approved services and workflows" },
    { value: "auditor", label: "Auditor", description: "View audit data and reports" },
    { value: "read_only", label: "Viewer", description: "Read-only access to assigned resources" },
];

const getRoleValues = (role) => {
    if (Array.isArray(role)) return role;
    if (!role) return [];

    const matchingRole = availableRoles.find(
        (item) => item.value === role || item.label === role
    );

    return [matchingRole?.value || role];
};

export default function ManageAccessModal({ user, onClose, onSave }) {
    const [selectedRoles, setSelectedRoles] = useState(() => getRoleValues(user.roles || user.role));
    const [isClosing, setIsClosing] = useState(false);
    const closeTimer = useRef(null);

    useEffect(() => {
        const handleEscape = (event) => {
            if (event.key === "Escape") requestClose();
        };

        document.addEventListener("keydown", handleEscape);
        return () => {
            document.removeEventListener("keydown", handleEscape);
            window.clearTimeout(closeTimer.current);
        };
    }, []);

    const requestClose = () => {
        if (isClosing) return;
        setIsClosing(true);
        closeTimer.current = window.setTimeout(onClose, 180);
    };

    const toggleRole = (role) => {
        setSelectedRoles((current) =>
            current.includes(role)
                ? current.filter((value) => value !== role)
                : [...current, role]
        );
    };

    const save = () => {
        onSave(selectedRoles);
        requestClose();
    };

    return (
        <div
            className={`fixed inset-0 z-[110] flex items-center justify-center p-4 transition-opacity duration-200 ${isClosing ? "opacity-0" : "opacity-100"}`}
            role="presentation"
        >
            <button
                aria-label="Close manage access dialog"
                className="absolute inset-0 cursor-default bg-slate-950/45 backdrop-blur-sm dark:bg-slate-950/70"
                onClick={requestClose}
            />

            <section
                aria-labelledby="manage-access-title"
                aria-modal="true"
                role="dialog"
                className={`relative w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl transition duration-200 ease-out dark:border-slate-700 dark:bg-slate-900 ${isClosing ? "translate-y-3 scale-[0.98] opacity-0" : "translate-y-0 scale-100 opacity-100"}`}
            >
                <header className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                    <div className="flex gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/15 text-blue-700 dark:text-blue-400">
                            <Shield size={20} />
                        </div>
                        <div>
                            <h2 id="manage-access-title" className="text-base font-semibold text-slate-900 dark:text-white">
                                Manage access
                            </h2>
                            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                                Assign one or more roles to {user.name}.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        aria-label="Close"
                        onClick={requestClose}
                        className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                        <X size={19} />
                    </button>
                </header>

                <div className="max-h-[52vh] space-y-2 overflow-y-auto p-4">
                    {availableRoles.map((role) => {
                        const selected = selectedRoles.includes(role.value);
                        return (
                            <button
                                key={role.value}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => toggleRole(role.value)}
                                className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition focus:outline-none focus:ring-2 focus:ring-blue-500 ${selected ? "border-blue-500/70 bg-blue-500/10" : "border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/30 dark:hover:border-slate-600 dark:hover:bg-slate-800/70"}`}
                            >
                                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition ${selected ? "border-blue-500 bg-blue-500 text-white" : "border-slate-400 bg-white dark:border-slate-600 dark:bg-slate-900"}`}>
                                    {selected && <Check size={14} strokeWidth={3} />}
                                </span>
                                <span className="min-w-0">
                                    <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">{role.label}</span>
                                    <span className="mt-0.5 block text-xs text-slate-600 dark:text-slate-400">{role.description}</span>
                                </span>
                            </button>
                        );
                    })}
                </div>

                <footer className="flex items-center justify-between border-t border-slate-200 px-5 py-3 dark:border-slate-800">
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                        {selectedRoles.length} {selectedRoles.length === 1 ? "role" : "roles"} selected
                    </p>
                    <div className="flex items-center gap-3">
                        <button type="button" onClick={requestClose} className="rounded-lg px-3 py-2 text-sm text-slate-600 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
                            Cancel
                        </button>
                        <button type="button" onClick={save} className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold">
                            Save access
                        </button>
                    </div>
                </footer>
            </section>
        </div>
    );
}
