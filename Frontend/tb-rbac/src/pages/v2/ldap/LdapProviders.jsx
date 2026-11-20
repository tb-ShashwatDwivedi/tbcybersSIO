import React, { useCallback, useEffect, useMemo, useState } from "react";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import RbacConfirmDialog from "../../../components/RbacConfirmDialog";
import toast from "react-hot-toast";
import {
  DetailsDrawer,
  Modal,
  Table,
  SearchInput,
  Loader,
  useSharedUser as useUser,
  hasAnyCybersioPermission,
} from "@tb/cybersio-platform-shared";
import { Network, Plus } from "lucide-react";
import PageHeader from "../common/PageHeader";
import CreateLdapProvider from "./CreateLdapProvider";
import EditLdapProvider from "./EditLdapProvider";
import LdapProviderDetails from "./LdapProviderDetails";
import { deleteData, getData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { useRbacTenant } from "../../../context/RbacTenantContext";

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
};

const StatusBadge = ({ enabled }) => {
  const isActive = enabled !== false;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${
        isActive
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          : "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-700/30 dark:text-slate-400"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {isActive ? "Enabled" : "Disabled"}
    </span>
  );
};

function unwrapProviders(body) {
  const inner = body?.success === true && body?.data != null ? body.data : body;
  const items = inner?.items ?? [];
  return {
    items: Array.isArray(items) ? items : [],
    ldapConfigured: Boolean(inner?.ldapConfigured),
  };
}

export default function LdapProviders() {
  const [apiNotice, setApiNotice] = useState("");
  const { tenantRevision } = useRbacTenant();
  const { user_info, user } = useUser();
  const sessionUser = user || user_info;

  const canCreate = hasAnyCybersioPermission(sessionUser, ["cybersio.ldap.create"]);
  const canUpdate = hasAnyCybersioPermission(sessionUser, ["cybersio.ldap.update"]);
  const canDelete = hasAnyCybersioPermission(sessionUser, ["cybersio.ldap.delete"]);

  const [inputValue, setInputValue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [items, setItems] = useState([]);
  const [ldapConfigured, setLdapConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteNotice, setDeleteNotice] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadProviders = useCallback(async () => {
    setLoading(true);
    try {
      const body = await getData(Endpoints.LDAP_PROVIDERS);
      const parsed = unwrapProviders(body);
      setItems(parsed.items);
      setLdapConfigured(parsed.ldapConfigured);
    } catch (err) {
      const data = err?.response?.data;
      recordApiError(setApiNotice, err, "Failed to load LDAP providers.");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProviders();
  }, [loadProviders, refreshKey, tenantRevision]);

  const handleSearch = (term) => {
    setSearchQuery(term || "");
    setInputValue(term || "");
  };

  const saveProvider = () => {
    setRefreshKey((current) => current + 1);
  };

  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await deleteData(Endpoints.ldapProviderById(deleteTarget.id));
      toast.success("LDAP provider deleted.");
      setRefreshKey((current) => current + 1);
      setDeleteTarget(null);
      setSelected(null);
      setEditTarget(null);
    } catch (err) {
      const data = err?.response?.data;
      recordApiError(setDeleteNotice, err, "Failed to delete provider.");
    } finally {
      setDeleting(false);
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((row) => {
      const hay = [
        row.name,
        row.configKey,
        row.url,
        ...(Array.isArray(row.loginDomains) ? row.loginDomains : []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, searchQuery]);

  const columns = [
    {
      key: "name",
      header: "Provider",
      renderCell: ({ row }) => (
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <Network size={20} />
          </span>
          <span>
            <span className="block font-semibold text-slate-900 dark:text-slate-100">
              {row.name || "—"}
            </span>
            <span className="mt-0.5 block font-mono text-sm text-slate-600 dark:text-slate-400">
              {row.configKey || "—"}
            </span>
          </span>
        </div>
      ),
    },
    {
      key: "url",
      header: "URL",
      renderCell: ({ value }) => (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-400">{value || "—"}</span>
      ),
    },
    {
      key: "loginDomains",
      header: "Domains",
      renderCell: ({ value }) => (
        <span className="text-sm">{Array.isArray(value) ? value.join(", ") : "—"}</span>
      ),
    },
    {
      key: "enabled",
      header: "Status",
      renderCell: ({ value }) => <StatusBadge enabled={value} />,
    },
    {
      key: "updatedAt",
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
        title="AD / LDAP"
        description={
          ldapConfigured
            ? "Connect directory providers and sync users into this tenant."
            : "Connect directory providers and sync users into this tenant. No enabled provider is active for login yet."
        }
        action={
          canCreate ? (
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="btn-primary flex min-h-[38px] items-center gap-2 px-4 py-2 text-sm font-semibold shadow-sm"
            >
              <Plus size={18} />
              Add provider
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
            placeholder="Search providers..."
            dynamicButton={false}
            searchHistory="rbacLdapRecentSearches"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-[200px] items-center justify-center">
          <Loader />
        </div>
      ) : (
        <Table
          data={filteredItems}
          columns={columns}
          max={15}
          pagination ={false}
          showColumnSelector={false}
          onRowClick={setSelected}
        />
      )}

      {selected && (
        <DetailsDrawer
          isOpen
          onClose={() => setSelected(null)}
          title={`${selected.name || selected.configKey} · LDAP`}
          width="50vw"
          minWidth="480px"
        >
          <LdapProviderDetails
            provider={selected}
            canUpdate={canUpdate}
            canDelete={canDelete}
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
                    setDeleteNotice("");
                    setSelected(null);
                  }
                : undefined
            }
            onSynced={saveProvider}
          />
        </DetailsDrawer>
      )}

      {editTarget && canUpdate && (
        <Modal
          isOpen
          onClose={() => setEditTarget(null)}
          title={`Edit ${editTarget.name || "provider"}`}
          size="lg"
          closeOnBackdropClick={false}
        >
          <EditLdapProvider
            providerId={editTarget.id}
            onClose={() => setEditTarget(null)}
            onSave={saveProvider}
          />
        </Modal>
      )}

      <RbacConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete LDAP provider"
        message={`Delete ${deleteTarget?.name || deleteTarget?.configKey || "this provider"}? LDAP-only users tied solely to it may be soft-deleted.`}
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
        <Modal isOpen onClose={() => setIsCreateOpen(false)} title="Add LDAP provider" size="lg" closeOnBackdropClick={false}>
          <CreateLdapProvider onClose={() => setIsCreateOpen(false)} onSave={saveProvider} />
        </Modal>
      )}
    </div>
  );
}
