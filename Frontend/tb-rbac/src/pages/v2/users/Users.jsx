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



    const columns = usersTableColumns;



    return (
        <div className="min-h-full text-slate-300">
            <PageHeader
                title="Users"
                description="Manage CyberSIO user identities and their authorization context"
                action={(
                    <button
                        onClick={() => setDrawer("create")}
                        className="btn-primary flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
                    >
                        <Plus size={17} />
                        Create User
                    </button>
                )}
            />


            <div className="mb-9 grid grid-cols-[1.7fr_1fr_.8fr_.9fr] items-center gap-3">

                {/* Search */}
                <div className="min-w-0">
                    <FormInput
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Search users..."
                        // icon={Search}
                        size="sm"
                        className="h-11 rounded-lg border-slate-700 bg-slate-800/80 pl-10 text-sm shadow-none"
                      
                    />
                </div>

                {/* Tenant */}

                <div className="min-w-0 mt-1">
                    <FormSelect
                        className="w-full h-11 rounded-lg border-slate-700 bg-slate-800/80 text-sm shadow-none"
                        value={tenant}
                        options={tenants}
                        size="sm"
                        onChange={(event) => setTenant(event.target.value)}
                    />
                </div>

                {/* Status */}
                <div className="min-w-0 mt-1">
                    <FormSelect
                        className="w-full h-11 rounded-lg border-slate-700 bg-slate-800/80 text-sm shadow-none"
                        value={status}
                        size="sm"
                        options={[
                            { value: "all", label: "All Status" },
                            { value: "Active", label: "Active" },
                            { value: "Inactive", label: "Inactive" },
                        ]}
                        onChange={(event) => setStatus(event.target.value)}
                    />
                </div>

                {/* Source */}
                <div className="min-w-0 mt-1">
                    <FormSelect
                        className="w-full h-11 rounded-lg border-slate-700 bg-slate-800/80 text-sm shadow-none"
                        value={source}
                        size="sm"
                        options={sources}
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

        </div>
    );
}