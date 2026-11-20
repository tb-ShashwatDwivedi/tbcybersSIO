import React, { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  ConfirmDialog,
  DetailsDrawer,
  Modal,
  Table,
  SearchInput,
  useSharedUser as useUser,
} from "@tb/cybersio-platform-shared";
import { IdCard, Plus } from "lucide-react";
import PageHeader from "../v2/common/PageHeader";
import CreateProfile from "../v2/profiles/CreateProfile";
import EditProfile from "../v2/profiles/EditProfile";
import ProfileDetails from "../v2/profiles/ProfileDetails";
import { deleteData, getData } from "../../utils/api/apiHelper";
import { Endpoints } from "../../utils/api/Endpoints";
import { useRbacTenant } from "../../context/RbacTenantContext";
import { canAdminProductCatalog } from "../../utils/productCatalogAccess";

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
};

function ProductCell({ row }) {
  if (!row.product_code && !row.product_name) {
    return <span className="text-sm text-slate-600 dark:text-slate-400">Platform</span>;
  }
  return (
    <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
      {row.product_name || row.product_code}
    </span>
  );
}

/**
 * Tool-local profile admin. Mount inside a product MFE settings area.
 */
export default function ProductProfilesAdmin({ productCode, title, description }) {
  const normalizedCode = String(productCode || "").trim().toLowerCase();
  const { tenantRevision } = useRbacTenant();
  const { user_info, user } = useUser();
  const sessionUser = user || user_info;
  const canCreate = canAdminProductCatalog(sessionUser, normalizedCode, "profile", "create");
  const canUpdate = canAdminProductCatalog(sessionUser, normalizedCode, "profile", "update");
  const canDelete = canAdminProductCatalog(sessionUser, normalizedCode, "profile", "delete");

  const [inputValue, setInputValue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [productId, setProductId] = useState("");
  const [selected, setSelected] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [refreshTable, setRefreshTable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const body = await getData(Endpoints.PERMISSION_PRODUCTS);
        const items = body?.data?.items ?? body?.data ?? body?.items ?? body ?? [];
        if (cancelled || !Array.isArray(items)) return;
        const match = items.find((p) => String(p.code).toLowerCase() === normalizedCode);
        if (match?.id) setProductId(match.id);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [normalizedCode]);

  const tableFilters = useMemo(() => {
    if (!productId) return {};
    return { productId };
  }, [productId]);

  const handleSearch = (term) => {
    setSearchQuery(term || "");
    setInputValue(term || "");
  };

  const bumpTable = () => setRefreshTable((c) => !c);

  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await deleteData(Endpoints.profileById(deleteTarget.id));
      toast.success("Profile deleted.");
      bumpTable();
      setDeleteTarget(null);
      setSelected(null);
      setEditTarget(null);
    } catch (err) {
      const data = err?.response?.data;
      toast.error(data?.message || data?.error || err?.message || "Failed to delete profile.");
    } finally {
      setDeleting(false);
    }
  };

  const columns = [
    {
      key: "name",
      header: "Profile",
      renderCell: ({ row }) => (
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/12 text-violet-700 dark:text-violet-300">
            <IdCard size={20} strokeWidth={1.75} />
          </span>
          <span>
            <span className="block font-semibold text-slate-900 dark:text-slate-100">
              {row.name || "—"}
            </span>
            <span className="mt-0.5 block max-w-md truncate text-sm text-slate-600 dark:text-slate-400">
              {row.description || "—"}
            </span>
          </span>
        </div>
      ),
    },
    {
      key: "product_code",
      header: "Product",
      renderCell: ({ row }) => <ProductCell row={row} />,
    },
    {
      key: "role_count",
      header: "Roles",
      renderCell: ({ value }) => (
        <span className="text-sm tabular-nums text-slate-700 dark:text-slate-300">{value ?? 0}</span>
      ),
    },
    {
      key: "user_count",
      header: "Users",
      renderCell: ({ value }) => (
        <span className="text-sm tabular-nums text-slate-700 dark:text-slate-300">{value ?? 0}</span>
      ),
    },
    {
      key: "created_at",
      header: "Created",
      renderCell: ({ value }) => (
        <span className="text-xs text-slate-600 dark:text-slate-400">{formatDateTime(value)}</span>
      ),
    },
  ];

  return (
    <div className="min-h-full text-slate-700 dark:text-slate-300">
      <PageHeader
        title={title || "Profiles"}
        description={
          description ||
          `Role kits scoped to ${normalizedCode}. Assign them to users from IAM or this tool.`
        }
        action={
          canCreate ? (
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="btn-primary flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm"
            >
              <Plus size={17} />
              Create profile
            </button>
          ) : null
        }
      />

      <div className="mb-6 max-w-md">
        <SearchInput
          value={inputValue}
          onChange={setInputValue}
          onSearch={handleSearch}
          placeholder="Search profiles…"
          dynamicButton={false}
          searchHistory={`${normalizedCode}ProfilesRecentSearches`}
        />
      </div>

      <Table
        apiEndpoint={Endpoints.PROFILES}
        columns={columns}
        max={20}
        pagination
        externalPagination
        showColumnSelector={false}
        searchQuery={searchQuery}
        extraParams={tableFilters}
        refreshTrigger={`${refreshTable}-${tenantRevision}-${productId}`}
        onRowClick={canUpdate ? setSelected : undefined}
      />

      {selected && (
        <DetailsDrawer
          isOpen
          onClose={() => setSelected(null)}
          title={`${selected.name} · Profile`}
          width="50vw"
          minWidth="480px"
        >
          <ProfileDetails
            profileId={selected.id}
            summary={selected}
            onEdit={
              canUpdate
                ? () => {
                    setEditTarget(selected);
                    setSelected(null);
                  }
                : undefined
            }
            onDelete={
              canDelete
                ? () => {
                    setDeleteTarget(selected);
                    setSelected(null);
                  }
                : undefined
            }
          />
        </DetailsDrawer>
      )}

      {editTarget && (
        <Modal isOpen onClose={() => setEditTarget(null)} title={`Edit ${editTarget.name}`} size="lg" closeOnBackdropClick={false}>
          <EditProfile
            profileId={editTarget.id}
            productCode={normalizedCode}
            onClose={() => setEditTarget(null)}
            onSave={bumpTable}
          />
        </Modal>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete profile"
        message={`Delete ${deleteTarget?.name || "this profile"}? Users keep other role assignments; only this bundle is removed.`}
        buttonText="Delete"
        loading={deleting}
        loadingText="Deleting…"
        closeOnBackdropClick={false}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={confirmDelete}
      />

      {isCreateOpen && canCreate && (
        <Modal isOpen onClose={() => setIsCreateOpen(false)} title="Create profile" size="lg" closeOnBackdropClick={false}>
          <CreateProfile
            productCode={normalizedCode}
            onClose={() => setIsCreateOpen(false)}
            onSave={bumpTable}
          />
        </Modal>
      )}
    </div>
  );
}
