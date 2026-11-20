import React, { useMemo, useState } from "react";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import RbacConfirmDialog from "../../../components/RbacConfirmDialog";
import toast from "react-hot-toast";
import {
  DetailsDrawer,
  Modal,
  Table,
  SearchInput,
} from "@tb/cybersio-platform-shared";
import { Building2, Plus } from "lucide-react";
import PageHeader from "../common/PageHeader";
import CreateTenant from "./CreateTenant";
import EditTenant from "./EditTenant";
import TenantDetails from "./TenantDetails";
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

export default function Tenants() {
  const [apiNotice, setApiNotice] = useState("");
  const { tenantRevision } = useRbacTenant();
  const [inputValue, setInputValue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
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

  const saveTenant = () => {
    setRefreshTable((current) => !current);
  };

  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await deleteData(Endpoints.tenantById(deleteTarget.id));
      toast.success("Tenant deleted.");
      setRefreshTable((current) => !current);
      setDeleteTarget(null);
      setSelected(null);
      setEditTarget(null);
    } catch (err) {
      const data = err?.response?.data;
      recordApiError(setDeleteNotice, err, "Failed to delete tenant.");
    } finally {
      setDeleting(false);
    }
  };

  const columns = [
    {
      key: "name",
      header: "Tenant",
      renderCell: ({ row }) => (
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <Building2 size={20} />
          </span>
          <span>
            <span className="block font-semibold text-slate-900 dark:text-slate-100">
              {row.name || "—"}
            </span>
            <span className="mt-0.5 block font-mono text-sm text-slate-600 dark:text-slate-400">
              {row.slug || "—"}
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
      key: "settings",
      header: "Type",
      renderCell: ({ row }) =>
        row.settings?.is_platform ? (
          <span className="text-xs font-medium text-blue-600 dark:text-blue-400">Platform</span>
        ) : (
          <span className="text-xs text-slate-500">Organization</span>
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
        title="Tenants"
        description="Create and manage organizations, slugs, and tenant-level settings."
        action={
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="btn-primary flex min-h-[38px] items-center gap-2 px-4 py-2 text-sm font-semibold shadow-sm"
          >
            <Plus size={18} />
            Create tenant
          </button>
        }
      />

      <div className="roles-filter-toolbar mb-6">
        <div className="min-w-0 max-w-md">
          <SearchInput
            value={inputValue}
            onChange={setInputValue}
            onSearch={handleSearch}
            placeholder="Search tenants..."
            dynamicButton={false}
            searchHistory="rbacTenantsRecentSearches"
          />
        </div>
        <div className="roles-filter-selects">
          <ListStatusFilter value={status} onChange={setStatus} />
        </div>
      </div>

      <Table
        apiEndpoint={Endpoints.TENANTS}
        columns={columns}
        max={15}
        pagination
        externalPagination
        showColumnSelector={false}
        searchQuery={searchQuery}
        extraParams={tableFilters}
        refreshTrigger={`${refreshTable}-${tenantRevision}`}
        onRowClick={setSelected}
      />

      {selected && (
        <DetailsDrawer
          isOpen
          onClose={() => setSelected(null)}
          title={`${selected.name || selected.slug} · Tenant`}
          width="50vw"
          minWidth="480px"
        >
          <TenantDetails
            tenant={selected}
            onEdit={() => {
              setEditTarget(selected);
              setSelected(null);
            }}
            onDelete={() => {
              setDeleteTarget(selected);
                    setDeleteNotice("");
              setSelected(null);
            }}
          />
        </DetailsDrawer>
      )}

      {editTarget && (
        <Modal
          isOpen
          onClose={() => setEditTarget(null)}
          title={`Edit ${editTarget.name || "tenant"}`}
          size="lg"
          closeOnBackdropClick={false}
        >
          <EditTenant
            tenantId={editTarget.id}
            onClose={() => setEditTarget(null)}
            onSave={saveTenant}
          />
        </Modal>
      )}

      <RbacConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete tenant"
        message={`Delete ${deleteTarget?.name || deleteTarget?.slug || "this tenant"}? This cannot be undone.`}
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

      {isCreateOpen && (
        <Modal isOpen onClose={() => setIsCreateOpen(false)} title="Create tenant" size="lg" closeOnBackdropClick={false}>
          <CreateTenant onClose={() => setIsCreateOpen(false)} onSave={saveTenant} />
        </Modal>
      )}
    </div>
  );
}
