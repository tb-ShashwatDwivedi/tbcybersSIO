import React, { useEffect, useMemo, useState } from "react";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import RbacConfirmDialog from "../../../components/RbacConfirmDialog";
import toast from "react-hot-toast";
import {
  DetailsDrawer,
  Modal,
  Table,
  SearchInput,
  useSharedUser as useUser,
} from "@tb/cybersio-platform-shared";
import { IdCard, Plus } from "lucide-react";
import PageHeader from "../common/PageHeader";
import CreateProfile from "./CreateProfile";
import EditProfile from "./EditProfile";
import ProfileDetails from "./ProfileDetails";
import RoleDetails from "../roles/RoleDetails";
import { deleteData, getData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { useRbacTenant } from "../../../context/RbacTenantContext";
import { canMutateIamCatalog, isIamCatalogProduct } from "../../../utils/productCatalogAccess";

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
      {row.product_code && row.product_name ? (
        <span className="mt-0.5 block text-xs font-normal text-slate-500">{row.product_code}</span>
      ) : null}
    </span>
  );
}

export default function Profiles() {
  const [apiNotice, setApiNotice] = useState("");
  const { tenantRevision } = useRbacTenant();
  const { user_info, user } = useUser();
  const sessionUser = user || user_info;
  const canCreate = canMutateIamCatalog(sessionUser, "profile", "create");

  const canMutateProfile = (row) =>
    isIamCatalogProduct(row) && canMutateIamCatalog(sessionUser, "profile", "update");
  const canDeleteProfile = (row) =>
    isIamCatalogProduct(row) && canMutateIamCatalog(sessionUser, "profile", "delete");

  const [inputValue, setInputValue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [products, setProducts] = useState([]);
  const [selected, setSelected] = useState(null);
  const [roleDrawer, setRoleDrawer] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteNotice, setDeleteNotice] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [refreshTable, setRefreshTable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const body = await getData(Endpoints.PERMISSION_PRODUCTS);
        const items = body?.data?.items ?? body?.data ?? body?.items ?? body ?? [];
        if (!cancelled && Array.isArray(items)) {
          setProducts(items);
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const tableFilters = useMemo(() => {
    if (!productFilter || productFilter === "platform") return {};
    return { productId: productFilter };
  }, [productFilter]);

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
      recordApiError(setDeleteNotice, err, "Failed to delete profile.");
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
      <FormApiNotice message={apiNotice} className="mb-3" />
      {/* <section className="mb-8 rounded-2xl bg-slate-900 px-6 py-8 text-white dark:bg-slate-950">
        <p className="max-w-2xl text-base leading-relaxed text-slate-300">
          Profiles bundle roles for a product or for the whole platform. Assign them to users alongside
          direct roles and group membership—effective access is the union of all three.
        </p>
      </section> */}

      <PageHeader
        title="Profiles"
        description="Manage profiles and their roles."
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

      <div className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setProductFilter("")}
          className={`rounded-lg px-3 py-1.5 text-sm transition ${
            productFilter === ""
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
          }`}
        >
          All
        </button>
        {/* <button
          type="button"
          onClick={() => setProductFilter("platform")}
          className={`rounded-lg px-3 py-1.5 text-sm transition ${
            productFilter === "platform"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
          }`}
        >
          Platform-wide
        </button> */}
        {products.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setProductFilter(p.id)}
            className={`rounded-lg px-3 py-1.5 text-sm transition ${
              productFilter === p.id
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {p.name || p.code}
          </button>
        ))}
      </div>

      <div className="mb-6 max-w-md">
        <SearchInput
          value={inputValue}
          onChange={setInputValue}
          onSearch={handleSearch}
          placeholder="Search profiles…"
          dynamicButton={false}
          searchHistory="rbacProfilesRecentSearches"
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
        extraParams={{
          ...tableFilters,
          ...(productFilter === "platform" ? { productId: "null" } : {}),
        }}
        refreshTrigger={`${refreshTable}-${tenantRevision}-${productFilter}`}
        onRowClick={setSelected}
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
            onRoleClick={(role) => setRoleDrawer(role)}
            onEdit={
              canMutateProfile(selected)
                ? () => {
                    setEditTarget(selected);
                    setSelected(null);
                  }
                : undefined
            }
            onDelete={
              canDeleteProfile(selected)
                ? () => {
                    setDeleteTarget(selected);
                    setDeleteNotice("");
                    setSelected(null);
                  }
                : undefined
            }
          />
        </DetailsDrawer>
      )}

      {roleDrawer?.id ? (
        <DetailsDrawer
          isOpen
          onClose={() => setRoleDrawer(null)}
          title={`${roleDrawer.name} · Role`}
          width="vw"
          minWidth="640px"
        >
          <RoleDetails role={roleDrawer} />
        </DetailsDrawer>
      ) : null}

      {editTarget && canMutateProfile(editTarget) && (
        <Modal isOpen onClose={() => setEditTarget(null)} title={`Edit ${editTarget.name}`} size="lg" closeOnBackdropClick={false}>
          <EditProfile
            profileId={editTarget.id}
            onClose={() => setEditTarget(null)}
            onSave={bumpTable}
          />
        </Modal>
      )}

      <RbacConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete profile"
        message={`Delete ${deleteTarget?.name || "this profile"}? Users keep other role assignments; only this bundle is removed.`}
        buttonText="Delete"
        loading={deleting}
        loadingText="Deleting…"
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
        <Modal isOpen onClose={() => setIsCreateOpen(false)} title="Create profile" size="lg" closeOnBackdropClick={false}>
          <CreateProfile onClose={() => setIsCreateOpen(false)} onSave={bumpTable} />
        </Modal>
      )}
    </div>
  );
}
