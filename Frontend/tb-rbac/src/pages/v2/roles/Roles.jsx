import React, { useMemo, useState } from "react";
import {
  DetailsDrawer,
  FormInput,
  FormSelect,
  Table,
} from "@tb/cybersio-platform-shared";
import { MoreHorizontal, Plus, Search, ShieldCheck } from "lucide-react";
import PageHeader from "../common/PageHeader";
import CreateRoleModal from "./CreateRoleModal";
import RoleDetails from "./RoleDetails";

const initialRoles = [
  {
    id: "role-1",
    name: "SUPER_ADMIN",
    description: "Full system access",
    permissions: 18,
    users: 1,
    groups: 0,
    scopes: 6,
    policies: 1,
    product: "All",
    status: "Active",
  },
  {
    id: "role-2",
    name: "SOC_ANALYST",
    description: "Security Operations Analyst",
    permissions: 5,
    users: 3,
    groups: 1,
    scopes: 2,
    policies: 1,
    product: "tbSOAR",
    status: "Active",
  },
  {
    id: "role-3",
    name: "AUDITOR",
    description: "Read-only audit access",
    permissions: 6,
    users: 2,
    groups: 0,
    scopes: 4,
    policies: 1,
    product: "All",
    status: "Active",
  },
  {
    id: "role-4",
    name: "PATCH_ADMIN",
    description: "Patch management administrator",
    permissions: 3,
    users: 1,
    groups: 0,
    scopes: 2,
    policies: 0,
    product: "tbPatchManager",
    status: "Active",
  },
  {
    id: "role-5",
    name: "IT_ADMIN",
    description: "IT Infrastructure Admin",
    permissions: 5,
    users: 2,
    groups: 1,
    scopes: 3,
    policies: 1,
    product: "tbPAM",
    status: "Active",
  },
];
const Status = ({ value }) => (
  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
    <span className="h-1.5 w-1.5 rounded-full bg-current" />
    {value}
  </span>
);
const Product = ({ value }) => (
  <span className="inline-flex rounded-md border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:text-blue-400">
    {value}
  </span>
);

export default function Roles() {
  const [query, setQuery] = useState("");
  const [product, setProduct] = useState("all");
  const [status, setStatus] = useState("all");
  const [selectedRole, setSelectedRole] = useState(null);
  const [roleList, setRoleList] = useState(initialRoles);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const filteredRoles = useMemo(
    () =>
      roleList.filter(
        (role) =>
          (!query ||
            `${role.name} ${role.description}`
              .toLowerCase()
              .includes(query.toLowerCase())) &&
          (product === "all" || role.product === product) &&
          (status === "all" || role.status === status)
      ),
    [roleList, query, product, status]
  );

  const createRole = (form) => {
    setRoleList((current) => [
      ...current,
      {
        id: `role-${current.length + 1}`,
        ...form,
        users: 0,
        groups: 0,
        scopes: 0,
        policies: 0,
        status: "Active",
      },
    ]);
  };
  const columns = [
    {
      key: "name",
      header: "Role",
      width: 360,
      renderCell: ({ row }) => (
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <ShieldCheck size={20} />
          </span>
          <span>
            <span className="block font-semibold text-slate-900 dark:text-slate-100">
              {row.name}
            </span>
            <span className="mt-0.5 block text-sm text-slate-600 dark:text-slate-400">
              {row.description}
            </span>
          </span>
        </div>
      ),
    },
    {
      key: "permissions",
      header: "Permissions",
      width: 145,
      renderCell: ({ value }) => (
        <span className="inline-flex rounded-md border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {value}
        </span>
      ),
    },
    { key: "users", header: "Users", width: 95 },
    {
      key: "product",
      header: "Product",
      width: 155,
      renderCell: ({ value }) => <Product value={value} />,
    },
    {
      key: "status",
      header: "Status",
      width: 130,
      renderCell: ({ value }) => <Status value={value} />,
    },
    {
      key: "actions",
      header: "",
      width: 56,
      renderCell: () => (
        <button
          type="button"
          aria-label="Role actions"
          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <MoreHorizontal size={19} />
        </button>
      ),
    },
  ];
  return (
    <div className="min-h-full text-slate-700 dark:text-slate-300">
      <PageHeader
        title="Roles"
        description="Define reusable access roles by combining permissions for users, groups, and scopes."
        action={
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="btn-primary flex min-h-[38px] items-center gap-2 px-4 py-2 text-sm font-semibold shadow-sm"
          >
            <Plus size={18} />
            Create Role
          </button>
        }
      />
      <div className="roles-filter-toolbar mb-6">
        <FormInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search roles..."
          // icon={Search}
          size="sm"
          className="h-10 border-slate-300 bg-white text-sm shadow-sm dark:border-slate-700 dark:bg-slate-800/80"
        />
        <div className="roles-filter-selects mt-2">
          <FormSelect
            value={product}
            onChange={(event) => setProduct(event.target.value)}
            options={[
              { value: "all", label: "All Products" },
              { value: "tbSOAR", label: "tbSOAR" },
              { value: "tbPAM", label: "tbPAM" },
              { value: "tbPatchManager", label: "tbPatchManager" },
            ]}
            size="sm"
            className="h-10 border-slate-300 bg-white text-sm shadow-sm dark:border-slate-700 dark:bg-slate-800/80"
          />
          <FormSelect
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            options={[
              { value: "all", label: "All Status" },
              { value: "Active", label: "Active" },
            ]}
            size="sm"
            className="h-10 border-slate-300 bg-white text-sm shadow-sm dark:border-slate-700 dark:bg-slate-800/80"
          />
        </div>
      </div>
      <Table
        data={filteredRoles}
        columns={columns}
        total={filteredRoles.length}
        max={20}
        pagination
        showColumnSelector={false}
        onRowClick={setSelectedRole}
      />
      {selectedRole && (
        <DetailsDrawer
          isOpen
          onClose={() => setSelectedRole(null)}
          title={`${selectedRole.name} · Role`}
          width="60vw"
          minWidth="640px"
        >
          <RoleDetails role={selectedRole} />
        </DetailsDrawer>
      )}
      {isCreateOpen && (
        <CreateRoleModal
          onClose={() => setIsCreateOpen(false)}
          onSave={createRole}
        />
      )}
    </div>
  );
}
