import React, { useMemo, useState } from "react";
import {
  DetailsDrawer,
  Modal,
  FormSelect,
  Table,
  FormInput,
} from "@tb/cybersio-platform-shared";
import { Plus } from "lucide-react";
import CreateUser from "./CreateUser";
import UserDetails from "./UserDetails";
import ManageAccessModal, { availableRoles } from "./ManageAccessModal";
import { usersTableColumns } from "./UsersTableCoulms";
import PageHeader from "../common/PageHeader";
import { useRbacMock } from "../../../mock/RbacMockContext";
import { filterUsers } from "../../../mock/filters.mjs";

const sources = [
  { value: "all", label: "All Sources" },
  { value: "Local DB", label: "Local DB" },
  { value: "AD/LDAP", label: "AD/LDAP" },
  { value: "SAML", label: "SAML" },
  { value: "OIDC", label: "OIDC" },
];

export default function Users() {
  const { users, addUser, setUserRoles, tenants } = useRbacMock();
  const [query, setQuery] = useState("");
  const [tenant, setTenant] = useState("all");
  const [status, setStatus] = useState("all");
  const [source, setSource] = useState("all");
  const [drawer, setDrawer] = useState(null);
  const [accessUser, setAccessUser] = useState(null);

  const tenantOptions = useMemo(
    () => [{ value: "all", label: "All Tenants" }, ...tenants.map((t) => ({ value: t, label: t }))],
    [tenants]
  );

  const filteredUsers = useMemo(
    () =>
      filterUsers(users, { query, tenant, status, source }).map((user) => ({
        ...user,
        groups: Array.isArray(user.groups) ? user.groups.join(", ") : user.groups,
      })),
    [users, query, tenant, status, source]
  );

  const saveUser = (form) => {
    if (!form.name || !form.email) return;
    addUser(form);
    setDrawer(null);
  };

  const saveAccess = (roles) => {
    const roleLabels = roles.map(
      (role) => availableRoles.find((item) => item.value === role)?.label || role
    );
    setUserRoles(accessUser.id, roleLabels);
    setDrawer((current) =>
      current && typeof current === "object" && current.id === accessUser.id
        ? { ...current, role: roleLabels.join(", ") || "Unassigned", roles: roleLabels }
        : current
    );
    setAccessUser(null);
  };

  return (
    <div>
      <PageHeader
        title="Users"
        description="Create and manage user identities, roles, groups, and access status."
        action={
          <button
            onClick={() => setDrawer("create")}
            className="btn-primary flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm"
          >
            <Plus size={17} />
            Create User
          </button>
        }
      />

      <div className="users-filter-toolbar mb-6">
        <div className="min-w-0">
          <FormInput
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search users..."
            size="sm"
            className="h-10 rounded-lg border-slate-300 bg-white text-sm shadow-sm dark:border-slate-700 dark:bg-slate-800/80"
          />
        </div>

        <div className="users-filter-selects mt-2">
          <FormSelect
            className="h-10 w-full rounded-lg border-slate-300 bg-white text-sm shadow-sm transition-colors focus:border-primary focus:ring-1 focus:ring-primary dark:border-slate-700 dark:bg-slate-800/80"
            value={tenant}
            options={tenantOptions}
            size="sm"
            onChange={(event) => setTenant(event.target.value)}
          />
          <FormSelect
            className="h-10 w-full rounded-lg border-slate-300 bg-white text-sm shadow-sm transition-colors focus:border-primary focus:ring-1 focus:ring-primary dark:border-slate-700 dark:bg-slate-800/80"
            value={status}
            options={[
              { value: "all", label: "All Status" },
              { value: "Active", label: "Active" },
              { value: "Inactive", label: "Inactive" },
            ]}
            size="sm"
            onChange={(event) => setStatus(event.target.value)}
          />
          <FormSelect
            className="h-10 w-full rounded-lg border-slate-300 bg-white text-sm shadow-sm transition-colors focus:border-primary focus:ring-1 focus:ring-primary dark:border-slate-700 dark:bg-slate-800/80"
            value={source}
            options={sources}
            size="sm"
            onChange={(event) => setSource(event.target.value)}
          />
        </div>
      </div>

      <Table
        data={filteredUsers}
        columns={usersTableColumns}
        total={filteredUsers.length}
        max={20}
        pagination={true}
        showColumnSelector={false}
        onRowClick={(user) => setDrawer(user)}
      />

      {drawer && typeof drawer === "object" && (
        <DetailsDrawer
          isOpen
          onClose={() => setDrawer(null)}
          title={`${drawer.name} · User`}
          width="40vw"
          minWidth="420px"
        >
          <UserDetails
            user={drawer}
            onManageAccess={() => setAccessUser(drawer)}
            onClose={() => setDrawer(null)}
          />
        </DetailsDrawer>
      )}

      {drawer === "create" && (
        <Modal isOpen onClose={() => setDrawer(null)} title="Create User" size="lg">
          <CreateUser onClose={() => setDrawer(null)} onSave={saveUser} />
        </Modal>
      )}

      {accessUser && (
        <ManageAccessModal
          user={accessUser}
          onClose={() => setAccessUser(null)}
          onSave={saveAccess}
        />
      )}
    </div>
  );
}
