import React, { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, RefreshCw } from 'lucide-react'
import toast from 'react-hot-toast'
import { SearchInput, Table, useSharedUser } from '@tb/cybersio-platform-shared'
import {
  canReadDiscoveredAssets,
  canStartNodeDiscovery,
  canSyncDiscoveredAssets,
} from '../../rbac/cybersioActionAccess'
import Header from '../../components/header/Header'
import { API } from '../../components/api/main'
import { patchData, postData } from '../../components/api/fetchApi'
import { discoveredAssetColumns, deviceRowId } from './discoveredAssetColumns'
import { discoveredAssetDetailPath } from './discoveredAssetViewPath'
import { formatDiscoveryApiError } from './discoveryApiError'
import { card, input, btnPrimary, btnGhost } from './bits'

function DiscoveredAssets() {
  const navigate = useNavigate()
  const { user, user_info } = useSharedUser()
  const sessionUser = user || user_info
  const canViewAssets = canReadDiscoveredAssets(sessionUser)
  const canSync = canSyncDiscoveredAssets(sessionUser)
  const canNewDiscovery = canStartNodeDiscovery(sessionUser)
  const [searchQuery, setSearchQuery] = useState('')
  const [inputValue, setInputValue] = useState('')
  const [syncFilter, setSyncFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  const [listTotal, setListTotal] = useState(0)
  const [pageRows, setPageRows] = useState([])
  const [syncingId, setSyncingId] = useState(null)
  const [selectedRows, setSelectedRows] = useState([])
  const [bulkSyncLoading, setBulkSyncLoading] = useState(false)
  const [bulkSyncProgress, setBulkSyncProgress] = useState(null)

  const handleView = useCallback(
    (row) => {
      const path = discoveredAssetDetailPath(row)
      if (!path) {
        toast.error('Missing device id')
        return
      }
      navigate(path)
    },
    [navigate]
  )

  const extraParams = useMemo(() => {
    const params = {
      sortBy: 'last_seen_at',
      sortOrder: 'desc',
    }
    if (searchQuery) params.q = searchQuery
    if (statusFilter !== 'all') params.status = statusFilter.toLowerCase()
    if (syncFilter !== 'all') {
      params.sync_status = syncFilter.replace(/\s+/g, '_').toLowerCase()
    }
    return params
  }, [searchQuery, statusFilter, syncFilter])

  const handleSync = useCallback(
    async (row) => {
      const id = deviceRowId(row)
      if (!id) {
        toast.error('Missing device id for sync')
        return
      }
      const markRowSync = (sync_status) => {
        setPageRows((prev) =>
          prev.map((r) => (deviceRowId(r) === id ? { ...r, sync_status } : r))
        )
      }
      try {
        setSyncingId(id)
        markRowSync('syncing')
        const res = await patchData(API.SNMP_DEVICE_SYNC(id), { node_uuid: id })
        const next =
          res?.sync_status ||
          res?.data?.sync_status ||
          (res?.success === false ? 'sync_failed' : 'synced')
        markRowSync(String(next).toLowerCase())
        toast.success('Device sync updated')
        setRefreshTrigger((n) => n + 1)
      } catch (error) {
        markRowSync('sync_failed')
        toast.error(formatDiscoveryApiError(error, 'Device sync failed'))
      } finally {
        setSyncingId(null)
      }
    },
    []
  )

  const columns = useMemo(
    () =>
      discoveredAssetColumns({
        onView: handleView,
        onSync: handleSync,
        syncingId,
        canSync,
        canViewAssets,
      }),
    [handleView, handleSync, syncingId, canSync, canViewAssets]
  )

  const handleBulkSync = useCallback(async () => {
    if (!selectedRows.length) return
    const ids = [...selectedRows]
    try {
      setBulkSyncLoading(true)
      setBulkSyncProgress({ total: ids.length })
      setPageRows((prev) =>
        prev.map((r) => {
          const id = deviceRowId(r)
          return ids.includes(id) ? { ...r, sync_status: 'syncing' } : r
        })
      )
      await patchData(API.SNMP_DEVICES_BULK_SYNC, { device_uuids: ids })
      toast.success(
        ids.length === 1
          ? 'Device sync completed'
          : `Sync completed for ${ids.length} devices`,
      )
      setSelectedRows([])
      setRefreshTrigger((n) => n + 1)
    } catch (error) {
      toast.error(formatDiscoveryApiError(error, 'Bulk device sync failed'))
      setRefreshTrigger((n) => n + 1)
    } finally {
      setBulkSyncLoading(false)
      setBulkSyncProgress(null)
    }
  }, [selectedRows])

  const onRefresh = () => {
    setRefreshTrigger((n) => n + 1)
    toast.success('Refreshed')
  }

  return (
    <div className="">
      <Header
        heading="Discovered Assets"
        description="Review network assets discovered through CyberSIO AutoDiscovery."
        actions={
          canNewDiscovery ? (
            <button
              type="button"
              className={btnPrimary}
              onClick={() => navigate('/cybersio/autodiscovery')}
            >
              <Plus className="w-4 h-4" /> New Discovery
            </button>
          ) : null
        }
      />

      {/* <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-5">
        <StatCard label="Total Discovered Assets" value={listTotal} active />
      </div> */}

      <div className={`${card} p-3 mb-4 flex flex-wrap gap-3 items-end`}>
        <div className="flex-1 min-w-[220px] max-w-md">
          <SearchInput
            value={inputValue}
            onChange={setInputValue}
            onSearch={(term) => setSearchQuery(term || '')}
            placeholder="Search by IP address or hostname..."
            dynamicButton={false}
            searchHistory="discoveryAssetRecentSearches"
          />
        </div>
        {/* <select
          className={`${input} w-auto`}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All Statuses</option>
          <option value="reachable">Reachable</option>
          <option value="unreachable">Unreachable</option>
        </select> */}
        {/* <select
          className={`${input} w-auto`}
          value={syncFilter}
          onChange={(e) => setSyncFilter(e.target.value)}
        >
          <option value="all">All Sync Statuses</option>
          <option value="synced">Synced</option>
          <option value="not_synced">Not Synced</option>
          <option value="sync_failed">Sync Failed</option>
          <option value="syncing">Syncing</option>
        </select> */}
        <button type="button" className={btnGhost} onClick={onRefresh}>
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
        {canSync ? (
          <button
            type="button"
            className={btnPrimary}
            disabled={
              selectedRows.length === 0 || bulkSyncLoading || Boolean(syncingId)
            }
            onClick={handleBulkSync}
          >
            <RefreshCw
              className={`w-4 h-4 ${bulkSyncLoading ? 'animate-spin' : ''}`}
            />
            {bulkSyncLoading ? 'Syncing…' : `Sync selected (${selectedRows.length})`}
          </button>
        ) : null}
      </div>

      {bulkSyncProgress ? (
        <div
          className={`${card} p-4 mb-4 border-blue-500/40 ring-1 ring-blue-500/20`}
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <p className="text-sm font-medium theme-text-primary mb-2">
            Syncing {bulkSyncProgress.total} selected device
            {bulkSyncProgress.total === 1 ? '' : 's'}…
          </p>
          <div
            className="h-2 w-full rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden"
            role="progressbar"
            aria-valuetext="Sync in progress"
          >
            <div className="h-full w-2/5 rounded-full bg-blue-600 animate-pulse" />
          </div>
        </div>
      ) : null}

      <Table
        apiEndpoint={API.SNMP_DEVICES}
        columns={columns}
        refreshTrigger={refreshTrigger}
        extraParams={extraParams}
        max={50}
        pageOneBased
        pagination
        showTotal
        totalLabel="Total Discovered Assets"
        showColumnSelector={false}
        emptyMessage="No discovered assets found."
        rowIdKey="device_uuid"
        hover={false}
        enableRowSelection={canSync}
        selectedRows={selectedRows}
        setSelectedRows={setSelectedRows}
        returnIdsOnly
        setRowsData={setPageRows}
        onTotalChange={setListTotal}
      />
    </div>
  )
}

export default DiscoveredAssets