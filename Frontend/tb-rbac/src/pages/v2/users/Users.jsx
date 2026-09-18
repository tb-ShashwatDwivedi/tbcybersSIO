import React, { useMemo, useState } from "react";
import {
    DetailsDrawer,
    Modal,
    FormSelect,
    Table,
    FormInput,
} from "@tb/cybersio-platform-shared";

import {
    Plus,
    Search,
} from "lucide-react";

import CreateUser from "./CreateUser";
import UserDetails, { Badge, StatusBadge } from "./UserDetails";
import ManageAccessModal, { availableRoles } from "./ManageAccessModal";
import { usersTableColumns } from "./UsersTableCoulms";
import PageHeader from "../common/PageHeader";

const initialUsers = [
    {
        id: "USR-004",
        name: "Sarah Chen",
        email: "sarah.chen@company.com",
        source: "SAML",
        groups: "IT-Admins",
        role: "IT_ADMIN",
        tenant: "Globex Inc",
        status: "Active",
        lastActivity: "2026-09-17 09:15",
    },
];

const tenants = [
    { value: "all", label: "All Tenants" },
    { value: "Globex Inc", label: "Globex Inc" },
    { value: "Acme Corp", label: "Acme Corp" },
];

const sources = [
    { value: "all", label: "All Sources" },
    { value: "Local DB", label: "Local DB" },
    { value: "SAML", label: "SAML" },
    { value: "OIDC", label: "OIDC" },
];

export default function Users() {
    const [users, setUsers] = useState(initialUsers);
    const [query, setQuery] = useState("");
    const [tenant, setTenant] = useState("all");
    const [status, setStatus] = useState("all");
    const [source, setSource] = useState("all");
    const [drawer, setDrawer] = useState(null);
    const [accessUser, setAccessUser] = useState(null);
    const filteredUsers = useMemo(() => {
        const search = query.trim().toLowerCase();

        return users.filter((user) => {

            const searchableText = `
        ${user.name}
        ${user.email}
        ${user.id}
        ${user.groups}
        ${user.role}
      `.toLowerCase();

            const matchesSearch =
                !search || searchableText.includes(search);

            const matchesTenant =
                tenant === "all" || user.tenant === tenant;

            const matchesStatus =
                status === "all" || user.status === status;

            const matchesSource =
                source === "all" || user.source === source;

            return (
                matchesSearch &&
                matchesTenant &&
                matchesStatus &&
                matchesSource
            );
        });

    }, [
        users,
        query,
        tenant,
        status,
        source,
    ]);
    const saveUser = (form) => {

        if (!form.name || !form.email) {
            return;
        }

        setUsers((current) => [
            ...current,
            {
                ...form,

                id: `USR-${String(
                    current.length + 4
                ).padStart(3, "0")}`,

                groups: "Unassigned",
                role: "Viewer",
                status: "Active",
                lastActivity: "Never",
            },
        ]);

        setDrawer(null);
    };

    const saveAccess = (roles) => {
        const roleLabels = roles.map((role) =>
            availableRoles.find((item) => item.value === role)?.label || role
        );
        const updatedRole = roleLabels.join(", ") || "Unassigned";

        setUsers((current) => current.map((user) =>
            user.id === accessUser.id ? { ...user, role: updatedRole, roles } : user
        ));
        setDrawer((current) =>
            current && typeof current === "object" && current.id === accessUser.id
                ? { ...current, role: updatedRole, roles }
                : current
        );
    };



    const columns = usersTableColumns;



    return (
        <div className="min-h-full text-slate-700 dark:text-slate-300">
            <PageHeader
                title="Users"
                description="Create and manage user identities, roles, groups, and access status."
                action={(
                    <button
                        onClick={() => setDrawer("create")}
                        className="btn-primary flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm"
                    >
                        <Plus size={17} />
                        Create User
                    </button>
                )}
            />


            <div className="users-filter-toolbar mb-6">

                {/* Search */}
                <div className="min-w-0">
                    <FormInput
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Search users..."
                        size="sm"
                        // icon={Search}
                        className="h-10 rounded-lg border-slate-300 bg-white text-sm shadow-sm dark:border-slate-700 dark:bg-slate-800/80"

                    />
                </div>

                <div className="users-filter-selects mt-2">
                    {/* Tenant */}
                    <FormSelect
                        className="h-10 w-full rounded-lg border-slate-300 bg-white text-sm shadow-sm transition-colors focus:border-primary focus:ring-1 focus:ring-primary dark:border-slate-700 dark:bg-slate-800/80"
                        value={tenant}
                        options={tenants}
                        size="sm"
                        onChange={(event) => setTenant(event.target.value)}
                    />

                    {/* Status */}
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

                    {/* Source */}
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
                columns={columns}
                total={filteredUsers.length}
                max={20}
                pagination={true}
                showColumnSelector={false}
                onRowClick={(user) =>
                    setDrawer(user)
                }
            />

            {drawer &&
                typeof drawer === "object" && (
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
                            onClose={() =>
                                setDrawer(null)
                            }
                        />
                    </DetailsDrawer>
                )}

            {drawer === "create" && (
                <Modal
                    isOpen
                    onClose={() => setDrawer(null)}
                    title="Create User"
                    size="lg"
                >
                    <CreateUser
                        onClose={() =>
                            setDrawer(null)
                        }
                        onSave={saveUser}
                    />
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
