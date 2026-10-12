import React, { useMemo, useState } from "react";
import {
  DetailsDrawer,
  FormInput,
  Modal,
  Table,
} from "@tb/cybersio-platform-shared";
import { Plus } from "lucide-react";
import PageHeader from "../common/PageHeader";
import { useRbacMock } from "../../../mock/RbacMockContext";
import { filterBySearch } from "../../../mock/filters.mjs";
import { clearFieldError, createProfileSchema, validateForm } from "../../../validation";

const Status = ({ value }) => (
  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
    <span className="h-1.5 w-1.5 rounded-full bg-current" />
    {value}
  </span>
);

export default function Profiles() {
  const { profiles, addProfile } = useRbacMock();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: "", description: "" });
  const [errors, setErrors] = useState({});

  const filtered = useMemo(
    () => filterBySearch(profiles, query, ["name", "description"]),
    [profiles, query]
  );

  const columns = [
    {
      key: "name",
      header: "Profile",
      renderCell: ({ row }) => (
        <div>
          <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{row.name}</div>
          <div className="text-xs text-slate-500">{row.description}</div>
        </div>
      ),
    },
    { key: "users", header: "Users" },
    {
      key: "groups",
      header: "Groups",
      renderCell: ({ row }) => (
        <div className="flex flex-wrap gap-1">
          {(row.groups || []).map((g) => (
            <span key={g} className="rounded-md border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 text-[10px] text-blue-700 dark:text-blue-400">
              {g}
            </span>
          ))}
        </div>
      ),
    },
    {
      key: "attributes",
      header: "Attributes",
      renderCell: ({ row }) => row.attributes?.length ?? 0,
    },
    {
      key: "status",
      header: "Status",
      renderCell: ({ value }) => <Status value={value} />,
    },
  ];

  const save = () => {
    const validation = validateForm(createProfileSchema, form);
    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }
    addProfile({ name: form.name.trim(), description: form.description.trim() });
    setForm({ name: "", description: "" });
    setErrors({});
    setShowCreate(false);
  };

  return (
    <div>
      <PageHeader
        title="Profiles"
        description="Authorization context that maps user attributes to roles and entitlements"
        action={
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="btn-primary flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm"
          >
            <Plus size={17} />
            Create Profile
          </button>
        }
      />

      <div className="mb-6 max-w-md">
        <FormInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search profiles..."
          size="sm"
          className="h-10 rounded-lg border-slate-300 bg-white text-sm shadow-sm dark:border-slate-700 dark:bg-slate-800/80"
        />
      </div>

      <Table
        data={filtered}
        columns={columns}
        total={filtered.length}
        max={20}
        pagination
        showColumnSelector={false}
        onRowClick={setSelected}
      />

      {selected && (
        <DetailsDrawer
          isOpen
          onClose={() => setSelected(null)}
          title={`${selected.name} · Profile`}
          width="40vw"
          minWidth="420px"
        >
          <div className="space-y-4 text-sm">
            <p className="text-slate-600 dark:text-slate-400">{selected.description}</p>
            <div className="flex gap-2">
              <Status value={selected.status} />
              <span className="rounded-md border border-slate-300 px-1.5 py-0.5 text-[10px] dark:border-slate-600">
                {selected.users} users
              </span>
            </div>
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Attributes</h4>
              <div className="grid grid-cols-2 gap-2">
                {(selected.attributes || []).map((a) => (
                  <div key={a.key} className="rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                    <div className="text-[10px] uppercase text-slate-500">{a.key}</div>
                    <div className="text-slate-800 dark:text-slate-200">{a.value}</div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Groups</h4>
              <div className="flex flex-wrap gap-1">
                {(selected.groups || []).map((g) => (
                  <span key={g} className="rounded-md border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 text-[10px] text-blue-700 dark:text-blue-400">
                    {g}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Roles</h4>
              <div className="flex flex-wrap gap-1">
                {(selected.roles || []).map((r) => (
                  <span key={r} className="rounded-md border border-slate-300 px-1.5 py-0.5 text-[10px] dark:border-slate-600">
                    {r}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </DetailsDrawer>
      )}

      {showCreate && (
        <Modal isOpen onClose={() => setShowCreate(false)} title="Create Profile" size="md">
          <div className="space-y-3">
            <FormInput
              label="Name"
              required
              value={form.name}
              onChange={(e) => {
                clearFieldError(setErrors, "name");
                setForm((f) => ({ ...f, name: e.target.value }));
              }}
              error={errors.name}
            />
            <FormInput
              label="Description"
              required
              value={form.description}
              onChange={(e) => {
                clearFieldError(setErrors, "description");
                setForm((f) => ({ ...f, description: e.target.value }));
              }}
              error={errors.description}
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="rounded-lg px-3 py-2 text-sm">
                Cancel
              </button>
              <button type="button" onClick={save} className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold">
                Create
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
