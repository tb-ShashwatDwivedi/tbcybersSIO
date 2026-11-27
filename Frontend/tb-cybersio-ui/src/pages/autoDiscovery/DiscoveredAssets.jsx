import React, { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Plus, RefreshCw } from 'lucide-react'
import toast from 'react-hot-toast'
import { SearchInput, Table } from '@tb/cybersio-platform-shared'
import Header from '../../components/header/Header'
import { API } from '../../components/api/main'
import AssetDrawer from './AssetDrawer'
import {
  discoveredAssetColumns,
  deviceRowId,
  mapDeviceToAssetDrawer,
} from './discoveredAssetColumns'
import { StatCard, card, input, btnPrimary, btnGhost } from './bits'

function DiscoveredAssets() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchQuery, setSearchQuery] = useState('')
  const [inputValue, setInputValue] = useState('')
  const [syncFilter, setSyncFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [selected, setSelected] = useState(null)
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  const [pageRows, setPageRows] = useState([])
  const [listTotal, setListTotal] = useState(0)

  const extraParams = useMemo(() => {
    const params = {
      sortBy: 'discovered_at',
      sortOrder: 'desc',
    }
    if (searchQuery) params.q = searchQuery
    if (statusFilter !== 'all') params.status = statusFilter.toLowerCase()
    if (syncFilter !== 'all') {
      params.sync_status = syncFilter.replace(/\s+/g, '_').toLowerCase()
    }
    return params
  }, [searchQuery, statusFilter, syncFilter])

  const columns = useMemo(() => discoveredAssetColumns(), [])

  useEffect(() => {
    const nodeUuid = location.state?.nodeUuid
    if (!nodeUuid || !pageRows.length) return
    const row = pageRows.find((r) => deviceRowId(r) === nodeUuid)
    if (row) setSelected(mapDeviceToAssetDrawer(row))
  }, [location.state, pageRows])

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
          <button
            type="button"
            className={btnPrimary}
            onClick={() => navigate('/cybersio/autodiscovery')}
          >
            <Plus className="w-4 h-4" /> New Discovery
          </button>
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
        <select
          className={`${input} w-auto`}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All Discovery Statuses</option>
          <option value="inventoried">Inventoried</option>
          <option value="discovered">Discovered</option>
          <option value="unreachable">Unreachable</option>
        </select>
        <select
          className={`${input} w-auto`}
          value={syncFilter}
          onChange={(e) => setSyncFilter(e.target.value)}
        >
          <option value="all">All Sync Statuses</option>
          <option value="synced">Synced</option>
          <option value="not_synced">Not Synced</option>
          <option value="sync_failed">Sync Failed</option>
          <option value="syncing">Syncing</option>
        </select>
        <button type="button" className={btnGhost} onClick={onRefresh}>
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      <Table
        apiEndpoint={API.SNMP_DEVICES}
        columns={columns}
        refreshTrigger={refreshTrigger}
        extraParams={extraParams}
        max={10}
        pageOneBased
        pagination
        showTotal
        totalLabel="Total Discovered Assets"
        showColumnSelector={false}
        emptyMessage="No discovered assets found."
        rowIdKey="device_uuid"
        hover={false}
        setRowsData={setPageRows}
        onTotalChange={setListTotal}
        onRowClick={(row) => setSelected(mapDeviceToAssetDrawer(row))}
      />

      <AssetDrawer asset={selected} onClose={() => setSelected(null)} />
    </div>
  )
}

export default DiscoveredAssets