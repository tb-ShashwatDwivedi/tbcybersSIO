import React, { useMemo, useState } from "react";
import {
  DetailsDrawer,
  Modal,
  Table,
  SearchInput,
} from "@tb/cybersio-platform-shared";
import { Plus, Users as UsersIcon } from "lucide-react";
import PageHeader from "../common/PageHeader";
import CreateGroup from "./CreateGroup";
import { Endpoints } from "../../../utils/api/Endpoints";
import { useRbacTenant } from "../../../context/RbacTenantContext";
import { statusQueryParam } from "../../../utils/listQueryParams";
import ListStatusFilter from "../../../components/ListStatusFilter";

const formatSource = (source) => {
  const labels = {
    local: "Local DB",
    "ad/ldap": "AD/LDAP",
    saml: "SAML",
    oidc: "OIDC",
  };
  const key = String(source || "").toLowerCase();
  return labels[key] || source || "—";
};

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
};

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
      {isEnabled ? "Enabled" : "Disabled"}
    </span>
  );
};

export default function Groups() {
  const { tenantRevision } = useRbacTenant();
  const [inputValue, setInputValue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [refreshTable, setRefreshTable] = useState(false);

  const tableFilters = useMemo(() => statusQueryParam(status), [status]);

  const columns = [
    {
      key: "name",
      header: "Group",
      renderCell: ({ row }) => (
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800">
            <UsersIcon size={15} className="text-slate-500" />
          </span>
          <span>
            <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
              {row.name || "—"}
            </span>
            <span className="block text-xs text-slate-500">{row.description || "—"}</span>
          </span>
        </div>
      ),
    },
    {
      key: "source",
      header: "Source",
      renderCell: ({ value }) => (
        <span className="text-sm text-slate-700 dark:text-slate-300">{formatSource(value)}</span>
      ),
    },
    {
      key: "is_enabled",
      header: "Status",
      renderCell: ({ row }) => <EnabledBadge enabled={row.is_enabled} />,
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

  const handleSearch = (term) => {
    setSearchQuery(term || "");
    setInputValue(term || "");
  };

  const saveGroup = () => {
    setRefreshTable((current) => !current);
  };

  return (
    <div>
      <PageHeader
        title="Groups"
        description="Manage user groups that map to roles through profiles and attributes"
        action={
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="btn-primary flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm"
          >
            <Plus size={17} />
            Create Group
          </button>
        }
      />

      <div className="users-filter-toolbar mb-6">
        <div className="min-w-0 max-w-md">
          <SearchInput
            value={inputValue}
            onChange={setInputValue}
            onSearch={handleSearch}
            placeholder="Search groups..."
            dynamicButton={false}
            searchHistory="rbacGroupsRecentSearches"
          />
        </div>
        <div className="users-filter-selects">
          <ListStatusFilter value={status} onChange={setStatus} />
        </div>
      </div>

      <Table
        apiEndpoint={Endpoints.GROUPS}
        columns={columns}
        max={20}
        pagination
        externalPagination
        searchQuery={searchQuery}
        extraParams={tableFilters}
        refreshTrigger={`${refreshTable}-${tenantRevision}`}
        showColumnSelector={false}
        onRowClick={setSelected}
      />

      {selected && (
        <DetailsDrawer
          isOpen
          onClose={() => setSelected(null)}
          title={`${selected.name} · Group`}
          width="40vw"
          minWidth="420px"
        >
          <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
            <p className="text-slate-600 dark:text-slate-400">{selected.description || "—"}</p>
            <EnabledBadge enabled={selected.is_enabled} />
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Group ID</p>
                <p className="mt-1 font-mono text-xs">{selected.id || "—"}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Source</p>
                <p className="mt-1">{formatSource(selected.source)}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Tenant ID</p>
                <p className="mt-1 font-mono text-xs">{selected.tenant_id || "—"}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Created</p>
                <p className="mt-1 font-mono text-xs">{formatDateTime(selected.created_at)}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Updated</p>
                <p className="mt-1 font-mono text-xs">{formatDateTime(selected.updated_at)}</p>
              </div>
            </div>
          </div>
        </DetailsDrawer>
      )}

      {showCreate && (
        <Modal isOpen onClose={() => setShowCreate(false)} title="Create Group" size="lg">
          <CreateGroup onClose={() => setShowCreate(false)} onSave={saveGroup} />
        </Modal>
      )}
    </div>
  );
}
