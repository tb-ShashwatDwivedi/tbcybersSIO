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
  useSharedUser as useUser,
  hasAnyCybersioPermission,
} from "@tb/cybersio-platform-shared";
import { Plus, Users as UsersIcon } from "lucide-react";
import PageHeader from "../common/PageHeader";
import CreateGroup from "./CreateGroup";
import EditGroup from "./EditGroup";
import GroupDetails from "./GroupDetails";
import { Endpoints } from "../../../utils/api/Endpoints";
import { deleteData } from "../../../utils/api/apiHelper";
import { useRbacTenant } from "../../../context/RbacTenantContext";
import { statusQueryParam } from "../../../utils/listQueryParams";
import ListStatusFilter from "../../../components/ListStatusFilter";
import { formatGroupSource, getApiErrorMessage } from "./groupUtils";

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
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
  const [apiNotice, setApiNotice] = useState("");
  const { tenantRevision, tenantName } = useRbacTenant();
  const { user_info, user } = useUser();
  const sessionUser = user || user_info;

  const canCreate = hasAnyCybersioPermission(sessionUser, ["cybersio.group.create"]);
  const canUpdate = hasAnyCybersioPermission(sessionUser, ["cybersio.group.update"]);
  const canDelete = hasAnyCybersioPermission(sessionUser, ["cybersio.group.delete"]);

  const [inputValue, setInputValue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteNotice, setDeleteNotice] = useState("");
  const [deleting, setDeleting] = useState(false);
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
            <span className="block text-xs text-slate-500 line-clamp-1">
              {row.description || "No description"}
            </span>
          </span>
        </div>
      ),
    },
    {
      key: "member_count",
      header: "Members",
      width: 96,
      renderCell: ({ row }) => (
        <span className="text-sm tabular-nums text-slate-700 dark:text-slate-300">
          {row.member_count ?? "—"}
        </span>
      ),
    },
    {
      key: "role_count",
      header: "Roles",
      width: 88,
      renderCell: ({ row }) => (
        <span className="text-sm tabular-nums text-slate-700 dark:text-slate-300">
          {row.role_count ?? "—"}
        </span>
      ),
    },
    {
      key: "source",
      header: "Source",
      width: 100,
      renderCell: ({ value }) => (
        <span className="text-sm text-slate-700 dark:text-slate-300">{formatGroupSource(value)}</span>
      ),
    },
    {
      key: "is_enabled",
      header: "Status",
      width: 100,
      renderCell: ({ row }) => <EnabledBadge enabled={row.is_enabled} />,
    },
    {
      key: "updated_at",
      header: "Updated",
      width: 140,
      renderCell: ({ value }) => (
        <span className="text-xs text-slate-600 dark:text-slate-400">{formatDateTime(value)}</span>
      ),
    },
  ];

  const handleSearch = (term) => {
    setSearchQuery(term || "");
    setInputValue(term || "");
  };

  const bumpTable = () => setRefreshTable((c) => !c);

  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await deleteData(Endpoints.groupById(deleteTarget.id));
      toast.success("Group deleted.");
      bumpTable();
      setDeleteTarget(null);
      setSelected(null);
      setEditTarget(null);
    } catch (err) {
      recordApiError(setDeleteNotice, err, "Failed to delete group.");
    } finally {
      setDeleting(false);
    }
  };

  const tenantHint = tenantName ? `Tenant: ${tenantName}` : null;

  return (
    <div className="min-h-full text-slate-700 dark:text-slate-300">
      <FormApiNotice message={apiNotice} className="mb-3" />
      <PageHeader
        title="Groups"
        description={
          tenantHint
            ? `${tenantHint}. Map users to roles through shared group membership.`
            : "Map users to roles through shared group membership and inherited permissions."
        }
        action={
          canCreate ? (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="btn-primary flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm"
            >
              <Plus size={17} />
              Create group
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
            placeholder="Search by group name…"
            dynamicButton={false}
            searchHistory="rbacGroupsRecentSearches"
          />
        </div>
        <div className="roles-filter-selects">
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
        emptyMessage="No groups yet. Create one to assign members and roles in bulk."
      />

      {selected && (
        <DetailsDrawer
          isOpen
          onClose={() => setSelected(null)}
          title={selected.name || "Group"}
          width="42vw"
          minWidth="420px"
        >
          <GroupDetails
            groupId={selected.id}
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
                    setDeleteNotice("");
                    setSelected(null);
                  }
                : undefined
            }
          />
        </DetailsDrawer>
      )}

      {editTarget && canUpdate && (
        <Modal
          isOpen
          onClose={() => setEditTarget(null)}
          title={`Edit · ${editTarget.name}`}
          size="lg"
          closeOnBackdropClick={false}
        >
          <EditGroup
            groupId={editTarget.id}
            onClose={() => setEditTarget(null)}
            onSave={() => {
              bumpTable();
              setSelected(null);
            }}
          />
        </Modal>
      )}

      {showCreate && canCreate && (
        <Modal isOpen onClose={() => setShowCreate(false)} title="Create group" size="lg" closeOnBackdropClick={false}>
          <CreateGroup
            onClose={() => setShowCreate(false)}
            onSave={() => {
              bumpTable();
              setShowCreate(false);
            }}
          />
        </Modal>
      )}

      <RbacConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete group"
        message={
          deleteTarget
            ? `Remove “${deleteTarget.name}”? Members keep their user accounts; only this group and its role mappings are deleted.`
            : ""
        }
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