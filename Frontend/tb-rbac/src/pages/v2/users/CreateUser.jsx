import React, { useState } from "react";
import { Building2, MapPin } from "lucide-react";
import { FormInput, FormSelect } from "@tb/cybersio-platform-shared";

const tenants = [
    { value: "Globex Inc", label: "Globex Inc" },
    { value: "Acme Corp", label: "Acme Corp" },
];

const sources = [
    { value: "Local DB", label: "Local DB" },
    { value: "SAML", label: "SAML" },
    { value: "OIDC", label: "OIDC" },
];

export default function CreateUser({ onClose, onSave }) {
    const [form, setForm] = useState({
        name: "",
        email: "",
        tenant: "Acme Corp",
        source: "Local DB",
        department: "",
        location: "",
    });

    const update = (key) => (event) => {
        setForm((current) => ({ ...current, [key]: event.target.value }));
    };

    return (
        <div className="flex flex-col">
            <div className="grid gap-3 sm:grid-cols-2">
                <FormInput size="sm" label="Full Name" required placeholder="John Smith" value={form.name} onChange={update("name")} />
                <FormInput size="sm" label="Email" required placeholder="john@company.com" value={form.email} onChange={update("email")} />
                <FormSelect size="sm" label="Tenant" value={form.tenant} options={tenants} onChange={update("tenant")} />
                <FormSelect size="sm" label="Identity Source" value={form.source} options={sources} onChange={update("source")} />
                <FormInput size="sm" label="Department" icon={Building2} placeholder="Security" value={form.department} onChange={update("department")} />
                <FormInput size="sm" label="Location" icon={MapPin} placeholder="Delhi" value={form.location} onChange={update("location")} />
            </div>
            <div className="mt-4 flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <button onClick={onClose} className="rounded-lg px-3 py-2 text-sm text-slate-600 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">Cancel</button>
                <button onClick={() => onSave(form)} className="btn-primary px-4 py-2 text-sm">Create User</button>
            </div>
        </div>
    );
}
