import React, { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { FormInput, FormSelect } from "@tb/cybersio-platform-shared";

const permissionGroups = [
  {
    product: "tbSIEM",
    permissions: [
      "tbsiem.alert.read",
      "tbsiem.alert.update",
      "tbsiem.alert.delete",
    ],
  },
  {
    product: "tbSOAR",
    permissions: [
      "tbsoar.incident.read",
      "tbsoar.incident.update",
      "tbsoar.playbook.execute",
    ],
  },
  {
    product: "tbPAM",
    permissions: ["tbpam.session.read", "tbpam.connection.manage"],
  },
];

const labelForPermission = (permission) => {
  const action = permission.split(".").at(-1);
  return action.charAt(0).toUpperCase() + action.slice(1);
};

export default function CreateRoleModal({ onClose, onSave }) {
  const [form, setForm] = useState({
    name: "",
    product: "tbSIEM",
    description: "",
  });
  const [permissions, setPermissions] = useState([]);
  const [isClosing, setIsClosing] = useState(false);
  const timerRef = useRef(null);

  const close = () => {
    if (isClosing) return;
    setIsClosing(true);
    timerRef.current = window.setTimeout(onClose, 160);
  };

  useEffect(() => {
    const escape = (event) => event.key === "Escape" && close();
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("keydown", escape);
      window.clearTimeout(timerRef.current);
    };
  }, []);

  const togglePermission = (permission) =>
    setPermissions((current) =>
      current.includes(permission)
        ? current.filter((item) => item !== permission)
        : [...current, permission]
    );

  const submit = () => {
    if (!form.name.trim()) return;
    onSave({
      ...form,
      name: form.name.trim().toUpperCase(),
      permissions: permissions.length,
    });
    close();
  };

  return (
    <div
      className={`fixed inset-0 z-[120] flex items-center justify-center p-4 transition-opacity duration-200 ${
        isClosing ? "opacity-0" : "opacity-100"
      }`}
    >
      <button
        type="button"
        aria-label="Close create role dialog"
        onClick={close}
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm dark:bg-slate-950/70"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-role-title"
        className={`relative flex max-h-[calc(100vh-2rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl transition duration-200 dark:border-slate-700 dark:bg-slate-900 ${
          isClosing
            ? "translate-y-3 scale-[0.98] opacity-0"
            : "translate-y-0 opacity-100"
        }`}
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2
              id="create-role-title"
              className="text-lg font-semibold text-slate-900 dark:text-white"
            >
              Create Role
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Aggregate permissions into a role
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={close}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X size={19} />
          </button>
        </header>
        <div className="min-h-0 space-y-5 overflow-y-auto p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormInput
              label="Role Name"
              required
              value={form.name}
              onChange={(event) =>
                setForm((current) => ({ ...current, name: event.target.value }))
              }
              placeholder="SOC_ANALYST"
              size="sm"
            />
            <FormSelect
              label="Product"
              value={form.product}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  product: event.target.value,
                }))
              }
              options={[
                { value: "tbSIEM", label: "tbSIEM" },
                { value: "tbSOAR", label: "tbSOAR" },
                { value: "tbPAM", label: "tbPAM" },
              ]}
              size="sm"
            />
          </div>
          <FormInput
            label="Description"
            value={form.description}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                description: event.target.value,
              }))
            }
            placeholder="Security Operations Analyst"
            size="sm"
          />
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Permissions
              </p>
              <p className="text-xs text-slate-500">
                {permissions.length} selected
              </p>
            </div>
            <div className="max-h-64 space-y-3 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              {permissionGroups.map((group) => (
                <div key={group.product}>
                  <div className="mb-1.5 flex items-center gap-3">
                    <span className="rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-400">
                      {group.product}
                    </span>
                    <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  </div>
                  <div className="space-y-1">
                    {group.permissions.map((permission) => {
                      const selected = permissions.includes(permission);
                      return (
                        <button
                          key={permission}
                          type="button"
                          onClick={() => togglePermission(permission)}
                          className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded border ${
                              selected
                                ? "border-blue-600 bg-blue-600 text-white"
                                : "border-slate-400 dark:border-slate-600"
                            }`}
                          >
                            {selected && <Check size={14} strokeWidth={3} />}
                          </span>
                          <span className="min-w-0 flex-1 text-sm font-medium text-slate-800 dark:text-slate-200">
                            {labelForPermission(permission)}
                          </span>
                          <code className="text-xs text-slate-500 dark:text-slate-400">
                            {permission}
                          </code>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <footer className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-slate-800">
          <button
            type="button"
            onClick={close}
            className="rounded-lg px-3 py-2 text-sm text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!form.name.trim()}
            className="btn-primary px-4 py-2 text-sm"
          >
            Create Role
          </button>
        </footer>
      </section>
    </div>
  );
}
