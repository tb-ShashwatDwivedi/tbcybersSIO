import React, { useMemo, useState } from "react";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import RbacConfirmDialog from "../../../components/RbacConfirmDialog";
import toast from "react-hot-toast";
import {
  Modal,
  Table,
  SearchInput,
  useSharedUser as useUser,
} from "@tb/cybersio-platform-shared";
import { KeyRound, Plus } from "lucide-react";
import PageHeader from "../common/PageHeader";
import { Endpoints } from "../../../utils/api/Endpoints";
import { useRbacTenant } from "../../../context/RbacTenantContext";
import { canMutateIamCatalog, isIamCatalogProduct } from "../../../utils/productCatalogAccess";
import CreatePermission from "./CreatePermission";
import EditPermission from "./EditPermission";
import { deleteData } from "../../../utils/api/apiHelper";
import ListStatusFilter from "../../../components/ListStatusFilter";
import { IAM_PRODUCT_CODE } from "../../../constants/iam";

const Product = ({ name, code }) => (
  <span className="inline-flex flex-col gap-0.5">
    <span className="inline-flex rounded-md border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:text-blue-400">
      {name || code || "—"}
    </span>
    {code && name ? (
      <span className="font-mono text-[10px] text-slate-500">{code}</span>
    ) : null}
  </span>
);

const Action = ({ value }) => (
  <span className="inline-flex rounded-md border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
    {value || "—"}
  </span>
);

const EnabledBadge = ({ enabled }) => {
  const isEnabled = enabled === true || enabled === "true";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${
        isEnabled
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          : "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-700/30 dark:text-slate-400"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {isEnabled ? "Active" : "Inactive"}
    </span>
  );
};

export default function Permissions() {
  const [apiNotice, setApiNotice] = useState("");
  const { tenantRevision } = useRbacTenant();
  const { user_info, user } = useUser();
  const sessionUser = user || user_info;

  const canCreate = canMutateIamCatalog(sessionUser, "permission", "create");

  const canEditPermission = (row) =>
    isIamCatalogProduct(row) && canMutateIamCatalog(sessionUser, "permission", "update");
  const canDeletePermission = (row) =>
    isIamCatalogProduct(row) && canMutateIamCatalog(sessionUser, "permission", "delete");

  const [inputValue, setInputValue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteNotice, setDeleteNotice] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [refreshTable, setRefreshTable] = useState(false);

  const tableFilters = useMemo(() => {
    const base = { productCode: IAM_PRODUCT_CODE };
    if (status === "all") return { ...base, status: "all" };
    return { ...base, status };
  }, [status]);

  const handleSearch = (term) => {
    setSearchQuery(term || "");
    setInputValue(term || "");
  };

  const savePermission = () => {
    setRefreshTable((current) => !current);
  };

  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await deleteData(Endpoints.permissionById(deleteTarget.id));
      toast.success("Permission deleted.");
      setDeleteTarget(null);
      setEditTarget(null);
      savePermission();
    } catch (err) {
      const data = err?.response?.data;
      recordApiError(setDeleteNotice, err, "Failed to delete permission.");
    } finally {
      setDeleting(false);
    }
  };

  const columns = [
    {
      key: "permission_key",
      header: "Permission",
      renderCell: ({ row }) => (
        <span className="flex min-w-0 items-center gap-3">
          <KeyRound size={18} className="shrink-0 text-cyan-600 dark:text-cyan-400" />
          <span className="min-w-0">
            <span className="block font-mono text-sm text-cyan-700 dark:text-cyan-400">
              {row.permission_key || "—"}
            </span>
          </span>
        </span>
      ),
    },
    {
      key: "product_name",
      header: "Product",
      renderCell: ({ row }) => <Product name={row.product_name} code={row.product_code} />,
    },
    {
      key: "resource_name",
      header: "Resource",
      renderCell: ({ row }) => (
        <span className="text-sm text-slate-700 dark:text-slate-300">
          {row.resource_name || row.resource_code || "—"}
        </span>
      ),
    },
    {
      key: "action_code",
      header: "Action",
      renderCell: ({ value }) => <Action value={value} />,
    },
    {
      key: "description",
      header: "Description",
      renderCell: ({ value }) => (
        <span className="text-sm text-slate-600 dark:text-slate-400">{value || "—"}</span>
      ),
    },
    {
      key: "is_enabled",
      header: "Status",
      renderCell: ({ row }) => <EnabledBadge enabled={row.is_enabled} />,
    },
  ];

  const selectClass =
    "h-10 border-slate-300 bg-white text-sm shadow-sm dark:border-slate-700 dark:bg-slate-800/80";

  return (
    <div className="min-h-full text-slate-700 dark:text-slate-300">
      <FormApiNotice message={apiNotice} className="mb-3" />
      <PageHeader
        title="Permissions"
        description="View the full permission catalog"
        // action={
        //   canCreate ? (
        //     <button
        //       type="button"
        //       onClick={() => setIsCreateOpen(true)}
        //       className="btn-primary flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm"
        //     >
        //       <Plus size={17} />
        //       Add permission
        //     </button>
        //   ) : null
        // }
      />

      <div className="permissions-filter-toolbar mb-6">
        <div className="min-w-0 max-w-md">
          <SearchInput
            value={inputValue}
            onChange={setInputValue}
            onSearch={handleSearch}
            placeholder="Search permissions..."
            dynamicButton={false}
            searchHistory="rbacPermissionsRecentSearches"
          />
        </div>
        <div className="permissions-filter-selects ">
          <ListStatusFilter value={status} onChange={setStatus} className={selectClass} />
        </div>
      </div>

      <Table
        apiEndpoint={Endpoints.PERMISSIONS}
        columns={columns}
        max={20}
        pagination
        externalPagination
        showColumnSelector={false}
        searchQuery={searchQuery}
        extraParams={tableFilters}
        refreshTrigger={`${tenantRevision}-${refreshTable}`}
        onRowClick={(row) => {
          if (canEditPermission(row)) setEditTarget(row);
        }}
      />

      {isCreateOpen && canCreate && (
        <Modal isOpen onClose={() => setIsCreateOpen(false)} title="Add permission" size="md" closeOnBackdropClick={false}>
          <CreatePermission onClose={() => setIsCreateOpen(false)} onSave={savePermission} />
        </Modal>
      )}

      {editTarget && canEditPermission(editTarget) && (
        <Modal
          isOpen
          onClose={() => setEditTarget(null)}
          title="Edit permission"
          size="md"
          closeOnBackdropClick={false}
        >
          <EditPermission
            permissionId={editTarget.id}
            onClose={() => setEditTarget(null)}
            onSave={savePermission}
            canDelete={canDeletePermission(editTarget)}
            onDelete={() => {
              setDeleteTarget(editTarget);
                    setDeleteNotice("");
              setEditTarget(null);
            }}
          />
        </Modal>
      )}

      <RbacConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete permission"
        message={`Delete ${deleteTarget?.permission_key || "this permission"}? It will be removed from all roles.`}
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
    </div>
  );
}
