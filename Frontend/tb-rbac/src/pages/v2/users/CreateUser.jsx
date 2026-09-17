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
            <div className="grid gap-4 sm:grid-cols-2">
                <FormInput label="Full Name" required placeholder="John Smith" value={form.name} onChange={update("name")} />
                <FormInput label="Email" required placeholder="john@company.com" value={form.email} onChange={update("email")} />
                <FormSelect label="Tenant" value={form.tenant} options={tenants} onChange={update("tenant")} />
                <FormSelect label="Identity Source" value={form.source} options={sources} onChange={update("source")} />
                <FormInput label="Department" icon={Building2} placeholder="Security" value={form.department} onChange={update("department")} />
                <FormInput label="Location" icon={MapPin} placeholder="Delhi" value={form.location} onChange={update("location")} />
            </div>
            <div className="mt-5 flex justify-end gap-3 border-t border-slate-800 pt-5">
                <button onClick={onClose} className="px-4 py-2 text-slate-400">Cancel</button>
                <button onClick={() => onSave(form)} className="btn-primary">Create User</button>
            </div>
        </div>
    );
}