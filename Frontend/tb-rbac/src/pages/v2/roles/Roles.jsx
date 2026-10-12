import React, { useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  ConfirmDialog,
  DetailsDrawer,
  FormSelect,
  Modal,
  Table,
  SearchInput,
} from "@tb/cybersio-platform-shared";
import { Plus, ShieldCheck } from "lucide-react";
import PageHeader from "../common/PageHeader";
import CreateRole from "./CreateRole";
import EditRole from "./EditRole";
import RoleDetails from "./RoleDetails";
import { deleteData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { useRbacTenant } from "../../../context/RbacTenantContext";

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
};

const StatusBadge = ({ status }) => {
  const normalized = String(status || "").toLowerCase();
  const isActive = normalized === "active";
  const label = status
    ? String(status).charAt(0).toUpperCase() + String(status).slice(1).toLowerCase()
    : "—";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${
        isActive
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          : "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-700/30 dark:text-slate-400"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
};

const SystemBadge = ({ isSystem }) => (
  <span
    className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${
      isSystem
        ? "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400"
        : "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
    }`}
  >
    {isSystem ? "System" : "Custom"}
  </span>
);

export default function Roles() {
  const { tenantRevision } = useRbacTenant();
  const [inputValue, setInputValue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [selectedRole, setSelectedRole] = useState(null);
  const [editRole, setEditRole] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [refreshTable, setRefreshTable] = useState(false);

  const tableFilters = useMemo(() => {
    const params = {};
    if (status !== "all") params.status = status;
    return params;
  }, [status]);

  const handleSearch = (term) => {
    setSearchQuery(term || "");
    setInputValue(term || "");
  };

  const saveRole = () => {
    setRefreshTable((current) => !current);
  };

  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await deleteData(Endpoints.roleById(deleteTarget.id));
      toast.success("Role deleted.");
      setRefreshTable((current) => !current);
      setDeleteTarget(null);
      setSelectedRole(null);
      setEditRole(null);
    } catch (err) {
      const data = err?.response?.data;
      toast.error(data?.message || data?.error || err?.message || "Failed to delete role.");
    } finally {
      setDeleting(false);
    }
  };

  const columns = [
    {
      key: "name",
      header: "Role",
      renderCell: ({ row }) => (
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <ShieldCheck size={20} />
          </span>
          <span>
            <span className="block font-semibold text-slate-900 dark:text-slate-100">
              {row.name || "—"}
            </span>
            <span className="mt-0.5 block text-sm text-slate-600 dark:text-slate-400">
              {row.description || "—"}
            </span>
          </span>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      renderCell: ({ value }) => <StatusBadge status={value} />,
    },
    {
      key: "is_system",
      header: "Type",
      renderCell: ({ row }) => <SystemBadge isSystem={row.is_system} />,
    },
    {
      key: "tenant_id",
      header: "Tenant ID",
      renderCell: ({ value }) => (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-400">{value || "—"}</span>
      ),
    },
    {
      key: "created_at",
      header: "Created",
      renderCell: ({ value }) => (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
          {formatDateTime(value)}
        </span>
      ),
    },
    {
      key: "updated_at",
      header: "Updated",
      renderCell: ({ value }) => (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
          {formatDateTime(value)}
        </span>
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
        <div className="min-w-0 max-w-md">
          <SearchInput
            value={inputValue}
            onChange={setInputValue}
            onSearch={handleSearch}
            placeholder="Search roles..."
            dynamicButton={false}
            searchHistory="rbacRolesRecentSearches"
          />
        </div>
        <div className="roles-filter-selects ">
          <FormSelect
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            options={[
              { value: "all", label: "All Status" },
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
            ]}
            size="sm"
            className="h-10 border-slate-300 bg-white text-sm shadow-sm dark:border-slate-700 dark:bg-slate-800/80"
          />
        </div>
      </div>

      <Table
        apiEndpoint={Endpoints.ROLES}
        columns={columns}
        max={20}
        pagination
        externalPagination
        showColumnSelector={false}
        searchQuery={searchQuery}
        extraParams={tableFilters}
        refreshTrigger={`${refreshTable}-${tenantRevision}`}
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
          <RoleDetails
            role={selectedRole}
            onEdit={() => {
              setEditRole(selectedRole);
              setSelectedRole(null);
            }}
            onDelete={() => {
              setDeleteTarget(selectedRole);
              setSelectedRole(null);
            }}
          />
        </DetailsDrawer>
      )}

      {editRole && (
        <Modal
          isOpen
          onClose={() => setEditRole(null)}
          title={`Edit ${editRole.name || "role"}`}
          size="lg"
        >
          <EditRole
            roleId={editRole.id}
            onClose={() => setEditRole(null)}
            onSave={() => {
              setRefreshTable((current) => !current);
              setEditRole(null);
            }}
          />
        </Modal>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete role"
        message={`Delete ${deleteTarget?.name || "this role"}? This cannot be undone.`}
        buttonText="Delete"
        loading={deleting}
        loadingText="Deleting..."
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={confirmDelete}
      />

      {isCreateOpen && (
        <Modal isOpen onClose={() => setIsCreateOpen(false)} title="Create Role" size="lg">
          <CreateRole onClose={() => setIsCreateOpen(false)} onSave={saveRole} />
        </Modal>
      )}
    </div>
  );
}
