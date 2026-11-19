import React, { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import RbacConfirmDialog from "../../../components/RbacConfirmDialog";
import {
  DetailsDrawer,
  Modal,
  Table,
  SearchInput,
  useSharedUser as useUser,
  hasAnyCybersioPermission,
} from "@tb/cybersio-platform-shared";
import { Plus, ShieldCheck } from "lucide-react";
import PageHeader from "../common/PageHeader";
import CreateRole from "./CreateRole";
import EditRole from "./EditRole";
import RoleDetails from "./RoleDetails";
import { deleteData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { useRbacTenant } from "../../../context/RbacTenantContext";
import { statusQueryParam } from "../../../utils/listQueryParams";
import ListStatusFilter from "../../../components/ListStatusFilter";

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
  const [apiNotice, setApiNotice] = useState("");
  const { tenantRevision } = useRbacTenant();
  const { user_info, user } = useUser();
  const sessionUser = user || user_info;

  const canCreate = hasAnyCybersioPermission(sessionUser, ["cybersio.role.create"]);
  const canUpdate = hasAnyCybersioPermission(sessionUser, ["cybersio.role.update"]);
  const canDelete = hasAnyCybersioPermission(sessionUser, ["cybersio.role.delete"]);

  const canEditRole = (row) => canUpdate && !row?.is_system;
  const canDeleteRole = (row) => canDelete && !row?.is_system;
  const [inputValue, setInputValue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [selectedRole, setSelectedRole] = useState(null);
  const [editRole, setEditRole] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteNotice, setDeleteNotice] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [refreshTable, setRefreshTable] = useState(false);

  const tableFilters = useMemo(() => statusQueryParam(status), [status]);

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
      recordApiError(setDeleteNotice, err, "Failed to delete role.");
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
      key: "product_name",
      header: "Product",
      renderCell: ({ row }) => (
        <span className="text-sm text-slate-700 dark:text-slate-300">
          {row.product_name || row.product_code || "—"}
        </span>
      ),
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
      <FormApiNotice message={apiNotice} className="mb-3" />
      <PageHeader
        title="Roles"
        description="View all roles. When creating or editing, assign CyberSIO permissions only from IAM; other product permissions stay on roles but are managed per tool."
        action={
          canCreate ? (
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="btn-primary flex min-h-[38px] items-center gap-2 px-4 py-2 text-sm font-semibold shadow-sm"
            >
              <Plus size={18} />
              Create Role
            </button>
          ) : null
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
          <ListStatusFilter value={status} onChange={setStatus} />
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
            onEdit={
              canEditRole(selectedRole)
                ? () => {
                    setEditRole(selectedRole);
                    setSelectedRole(null);
                  }
                : undefined
            }
            onDelete={
              canDeleteRole(selectedRole)
                ? () => {
                    setDeleteTarget(selectedRole);
                    setDeleteNotice("");
                    setSelectedRole(null);
                  }
                : undefined
            }
          />
        </DetailsDrawer>
      )}

      {editRole && canEditRole(editRole) && (
        <Modal
          isOpen
          onClose={() => setEditRole(null)}
          title={`Edit ${editRole.name || "role"}`}
          size="lg"
          closeOnBackdropClick={false}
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

      <RbacConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete role"
        message={`Delete ${deleteTarget?.name || "this role"}? This cannot be undone.`}
        buttonText="Delete"
        loading={deleting}
        loadingText="Deleting..."
        onCancel={() => {
          if (!deleting) {
            setDeleteTarget(null);
            setDeleteNotice("");
          }
        }}
        notice={deleteNotice}
        onConfirm={confirmDelete}
      />

      {isCreateOpen && canCreate && (
        <Modal isOpen onClose={() => setIsCreateOpen(false)} title="Create Role" size="lg" closeOnBackdropClick={false}>
          <CreateRole onClose={() => setIsCreateOpen(false)} onSave={saveRole} />
        </Modal>
      )}
    </div>
  );
}
