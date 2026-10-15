import React, { useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  ConfirmDialog,
  DetailsDrawer,
  Modal,
  FormSelect,
  Table,
  SearchInput,
} from "@tb/cybersio-platform-shared";
import { Plus } from "lucide-react";
import CreateUser from "./CreateUser";
import EditUser from "./EditUser";
import UserDetails from "./UserDetails";
import ManageAccessModal from "./ManageAccessModal";
import { usersTableColumns } from "./UsersTableCoulms";
import PageHeader from "../common/PageHeader";
import { deleteData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { useRbacTenant } from "../../../context/RbacTenantContext";
import { sourcesQueryParam, statusQueryParam } from "../../../utils/listQueryParams";
import ListStatusFilter from "../../../components/ListStatusFilter";

const sourceOptions = [
  { value: "all", label: "All sources" },
  { value: "local", label: "Local DB" },
  { value: "ldap", label: "LDAP" },
  { value: "saml", label: "SAML" },
  { value: "oidc", label: "OIDC" },
  { value: "jit", label: "JIT" },
];

export default function Users() {
  const { tenantRevision } = useRbacTenant();
  const [inputValue, setInputValue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [source, setSource] = useState("all");
  const [drawer, setDrawer] = useState(null);
  const [accessUser, setAccessUser] = useState(null);
  const [editUser, setEditUser] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [refreshTable, setRefreshTable] = useState(false);

  const tableFilters = useMemo(
    () => ({
      ...statusQueryParam(status),
      ...sourcesQueryParam(source),
    }),
    [status, source]
  );

  const handleSearch = (term) => {
    setSearchQuery(term || "");
    setInputValue(term || "");
  };

  const saveUser = () => {
    setRefreshTable((current) => !current);
    setDrawer(null);
  };

  const saveAccess = () => {
    setRefreshTable((current) => !current);
    setAccessUser(null);
  };

  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await deleteData(Endpoints.userById(deleteTarget.id));
      toast.success("User deleted.");
      setRefreshTable((current) => !current);
      setDeleteTarget(null);
      setDrawer(null);
      setEditUser(null);
    } catch (err) {
      const data = err?.response?.data;
      toast.error(data?.message || data?.error || err?.message || "Failed to delete user.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Users"
        description="Create and manage user identities, roles, groups, and access status."
        action={
          <button
            onClick={() => setDrawer("create")}
            className="btn-primary flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm"
          >
            <Plus size={17} />
            Create User
          </button>
        }
      />

      <div className="users-filter-toolbar mb-6">
        <div className="min-w-0 max-w-md">
          <SearchInput
            value={inputValue}
            onChange={setInputValue}
            onSearch={handleSearch}
            placeholder="Search users..."
            dynamicButton={false}
            searchHistory="rbacUsersRecentSearches"
          />
        </div>

        <div className="users-filter-selects">
          <ListStatusFilter value={status} onChange={setStatus} />
          <FormSelect
            className="h-10 w-full rounded-lg border-slate-300 bg-white text-sm shadow-sm transition-colors focus:border-primary focus:ring-1 focus:ring-primary dark:border-slate-700 dark:bg-slate-800/80"
            value={source}
            options={sourceOptions}
            size="sm"
            onChange={(event) => setSource(event.target.value)}
          />
        </div>
      </div>

      <Table
        apiEndpoint={Endpoints.CREATE_USER}
        columns={usersTableColumns}
        max={20}
        pagination
        externalPagination
        showColumnSelector={false}
        searchQuery={searchQuery}
        extraParams={tableFilters}
        refreshTrigger={`${refreshTable}-${tenantRevision}`}
        onRowClick={(user) => setDrawer(user)}
      />

      {drawer && typeof drawer === "object" && (
        <DetailsDrawer
          isOpen
          onClose={() => setDrawer(null)}
          title={`${drawer.display_name || drawer.username} · User`}
          width="40vw"
          minWidth="420px"
        >
          <UserDetails
            user={drawer}
            onManageAccess={() => setAccessUser(drawer)}
            onEdit={() => {
              setEditUser(drawer);
              setDrawer(null);
            }}
            onDelete={() => {
              setDeleteTarget(drawer);
              setDrawer(null);
            }}
          />
        </DetailsDrawer>
      )}

      {drawer === "create" && (
        <Modal isOpen onClose={() => setDrawer(null)} title="Create User" size="lg">
          <CreateUser onClose={() => setDrawer(null)} onSave={saveUser} />
        </Modal>
      )}

      {editUser && (
        <Modal
          isOpen
          onClose={() => setEditUser(null)}
          title={`Edit ${editUser.display_name || editUser.username || "user"}`}
          size="lg"
        >
          <EditUser
            userId={editUser.id}
            onClose={() => setEditUser(null)}
            onSave={() => {
              setRefreshTable((current) => !current);
              setEditUser(null);
            }}
          />
        </Modal>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete user"
        message={`Delete ${deleteTarget?.display_name || deleteTarget?.username || "this user"}? This cannot be undone.`}
        buttonText="Delete"
        loading={deleting}
        loadingText="Deleting..."
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={confirmDelete}
      />

      {accessUser && (
        <ManageAccessModal
          key={`${accessUser.id}-${tenantRevision}`}
          user={accessUser}
          onClose={() => setAccessUser(null)}
          onSave={saveAccess}
        />
      )}
    </div>
  );
}
