import React, { useMemo, useState } from "react";
import {
  DetailsDrawer,
  FormInput,
  FormSelect,
  Modal,
  Table,
} from "@tb/cybersio-platform-shared";
import { Plus, Users as UsersIcon } from "lucide-react";
import PageHeader from "../common/PageHeader";
import { useRbacMock } from "../../../mock/RbacMockContext";
import { filterBySearch } from "../../../mock/filters.mjs";

const Status = ({ value }) => (
  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
    <span className="h-1.5 w-1.5 rounded-full bg-current" />
    {value}
  </span>
);

export default function Groups() {
  const { groups, roles, addGroup, updateGroup } = useRbacMock();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", source: "Local DB" });
  const [assignRole, setAssignRole] = useState("");

  const filtered = useMemo(
    () => filterBySearch(groups, query, ["name", "description"]),
    [groups, query]
  );

  const columns = [
    {
      key: "name",
      header: "Group Name",
      renderCell: ({ row }) => (
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800">
            <UsersIcon size={15} className="text-slate-500" />
          </span>
          <span>
            <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">{row.name}</span>
            <span className="block text-xs text-slate-500">{row.description}</span>
          </span>
        </div>
      ),
    },
    {
      key: "members",
      header: "Members",
      renderCell: ({ row }) => row.members?.length ?? 0,
    },
    {
      key: "roles",
      header: "Assigned Roles",
      renderCell: ({ row }) => (
        <div className="flex flex-wrap gap-1">
          {(row.roles || []).map((role) => (
            <span key={role} className="rounded-md border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 text-[10px] text-blue-700 dark:text-blue-400">
              {role}
            </span>
          ))}
        </div>
      ),
    },
    { key: "source", header: "Source" },
    {
      key: "status",
      header: "Status",
      renderCell: ({ value }) => <Status value={value} />,
    },
  ];

  const saveGroup = () => {
    if (!form.name.trim()) return;
    addGroup({
      name: form.name.trim(),
      description: form.description.trim(),
      source: form.source,
    });
    setForm({ name: "", description: "", source: "Local DB" });
    setShowCreate(false);
  };

  const onAssignRole = () => {
    if (!selected || !assignRole) return;
    if ((selected.roles || []).includes(assignRole)) return;
    const nextRoles = [...(selected.roles || []), assignRole];
    updateGroup(selected.id, { roles: nextRoles });
    setSelected({ ...selected, roles: nextRoles });
    setAssignRole("");
  };

  return (
    <div>
      <PageHeader
        title="Groups"
        description="Manage user groups that map to roles through profiles and attributes"
        action={
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="btn-primary flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm"
          >
            <Plus size={17} />
            Create Group
          </button>
        }
      />

      <div className="mb-6 max-w-md">
        <FormInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search groups..."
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
          title={`${selected.name} · Group`}
          width="40vw"
          minWidth="420px"
        >
          <div className="space-y-4 text-sm">
            <p className="text-slate-600 dark:text-slate-400">{selected.description}</p>
            <Status value={selected.status} />
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Members</h4>
              <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                {(selected.members || []).map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Roles</h4>
              <div className="mb-2 flex flex-wrap gap-1">
                {(selected.roles || []).map((role) => (
                  <span key={role} className="rounded-md border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 text-[10px] text-blue-700 dark:text-blue-400">
                    {role}
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <FormSelect
                  value={assignRole}
                  onChange={(e) => setAssignRole(e.target.value)}
                  options={[
                    { value: "", label: "Select role" },
                    ...roles.map((r) => ({ value: r.name, label: r.name })),
                  ]}
                  size="sm"
                  className="h-9 flex-1 border-slate-300 dark:border-slate-700 dark:bg-slate-800/80"
                />
                <button type="button" onClick={onAssignRole} className="btn-primary rounded-lg px-3 text-sm font-semibold">
                  Assign
                </button>
              </div>
            </div>
          </div>
        </DetailsDrawer>
      )}

      {showCreate && (
        <Modal isOpen onClose={() => setShowCreate(false)} title="Create Group" size="md">
          <div className="space-y-3">
            <FormInput
              label="Name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Group name"
            />
            <FormInput
              label="Description"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Short description"
            />
            <FormSelect
              label="Source"
              value={form.source}
              onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
              options={[
                { value: "Local DB", label: "Local DB" },
                { value: "AD/LDAP", label: "AD/LDAP" },
                { value: "OIDC", label: "OIDC" },
                { value: "SAML", label: "SAML" },
              ]}
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="rounded-lg px-3 py-2 text-sm text-slate-600 dark:text-slate-300">
                Cancel
              </button>
              <button type="button" onClick={saveGroup} className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold">
                Create
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
