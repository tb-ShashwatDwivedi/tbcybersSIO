import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { SearchInput, Table, ConfirmDialog, useSharedUser } from '@tb/cybersio-platform-shared'
import {
  canCreateDiscoveryCreds,
  canDeleteDiscoveryCreds,
  canUpdateDiscoveryCreds,
} from '../../rbac/cybersioActionAccess'
import Header from '../../components/header/Header'
import { API } from '../../components/api/main'
import { deleteData } from '../../components/api/fetchApi'
import AddCredentialModal from './AddCredentialModal'
import CredentialDrawer from './CredentialDrawer'
import { snmpCredentialColumns } from './snmpCredentialColumns'
import { card, input } from './bits'

function Credentials() {
  const { user, user_info } = useSharedUser()
  const sessionUser = user || user_info
  const canCreate = canCreateDiscoveryCreds(sessionUser)
  const canUpdate = canUpdateDiscoveryCreds(sessionUser)
  const canDelete = canDeleteDiscoveryCreds(sessionUser)

  const [searchQuery, setSearchQuery] = useState('')
  const [inputValue, setInputValue] = useState('')
  const [type, setType] = useState('all')
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [selected, setSelected] = useState(null)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  // API expects ?q=term (shared Table hardcodes `search`, so pass via extraParams)
  const extraParams = useMemo(() => {
    const params = {}
    if (type === 'v3' || type === 'v2c' || type === 'v1') params.version = type
    if (searchQuery) params.q = searchQuery
    return params
  }, [type, searchQuery])

  function handleEdit(row) {
    setSelected(null)
    setEditing(row)
    setOpen(true)
  }

  const handleAdd = () => {
    setEditing(null)
    setOpen(true)
  }

  const closeModal = () => {
    setOpen(false)
    setEditing(null)
  }

  const handleDeleteClick = (row) => {
    if (!row?.uuid) {
      toast.error('Missing credential id')
      return
    }
    setPendingDelete(row)
  }

  const confirmDelete = async () => {
    const uuid = pendingDelete?.uuid
    if (!uuid) return

    try {
      setDeleteLoading(true)
      await deleteData(API.SNMP_CREDENTIAL(uuid))
      toast.success('Credential deleted')
      if (selected?.uuid === uuid) setSelected(null)
      setPendingDelete(null)
      setRefreshTrigger((n) => n + 1)
    } catch (error) {
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          'Failed to delete credential'
      )
    } finally {
      setDeleteLoading(false)
    }
  }

  return (
    <div className="">
      <Header
        heading="Discovery Credentials"
        description="Manage credentials used by CyberSIO for network asset discovery."
        {...(canCreate
          ? { buttonText: '+ Add Credentials', onButtonClick: handleAdd }
          : {})}
      />

      <div className={`${card} p-3 mb-4 flex flex-wrap gap-3 items-end`}>
        <div className="flex-1 min-w-[220px] max-w-md">
          <SearchInput
            value={inputValue}
            onChange={setInputValue}
            onSearch={(term) => setSearchQuery(term || '')}
            placeholder="Search by credential name, username, or scope..."
            dynamicButton={false}
            searchHistory="snmpCredRecentSearches"
          />
        </div>
        <select
          className={`${input} w-auto`}
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <option value="all">All Types</option>
          <option value="v3">SNMP v3</option>
          <option value="v2c">SNMP v2c</option>
          <option value="v1">SNMP v1</option>
        </select>
      </div>

      <Table
        apiEndpoint={API.SNMP_CREDENTIALS}
        columns={snmpCredentialColumns({
          onView: (row) => setSelected(row),
          onEdit: handleEdit,
          onDelete: handleDeleteClick,
          canEdit: canUpdate,
          canDelete,
        })}
        refreshTrigger={refreshTrigger}
        extraParams={extraParams}
        max={50}
        pageOneBased={true}
        showColumnSelector={false}
        pagination
        showTotal
        totalLabel="Total Credentials"
        emptyMessage="No credentials found."
        rowIdKey="uuid"
      />

      <CredentialDrawer
        credential={selected}
        onClose={() => setSelected(null)}
        onEdit={canUpdate ? handleEdit : undefined}
      />

      <AddCredentialModal
        isOpen={open}
        credential={editing}
        onClose={closeModal}
        onSave={() => setRefreshTrigger((n) => n + 1)}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete Credential"
        message={`Are you sure you want to delete "${pendingDelete?.name || pendingDelete?.uuid || ''}"? This cannot be undone.`}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        buttonText="Delete"
        loading={deleteLoading}
        loadingText="Deleting..."
      />
    </div>
  )
}

export default Credentials