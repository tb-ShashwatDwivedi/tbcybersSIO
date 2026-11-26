import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, RefreshCw } from 'lucide-react'
import toast from 'react-hot-toast'
import { SearchInput, Table } from '@tb/cybersio-platform-shared'
import Header from '../../components/header/Header'
import { API } from '../../components/api/main'
import JobDrawer from './JobDrawer'
import { discoveryJobColumns } from './discoveryJobColumns'
import { StatCard, card, input, btnPrimary, btnGhost } from './bits'

function DiscoveryJobs() {
  const navigate = useNavigate()
  const [searchQuery, setSearchQuery] = useState('')
  const [inputValue, setInputValue] = useState('')
  const [status, setStatus] = useState('all')
  const [mode, setMode] = useState('all')
  const [target, setTarget] = useState('all')
  const [selected, setSelected] = useState(null)
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  const [pageRows, setPageRows] = useState([])
  const [listTotal, setListTotal] = useState(0)

  const extraParams = useMemo(() => {
    const params = {
      sortBy: 'inserted_at',
      sortOrder: 'desc',
    }
    if (searchQuery) params.q = searchQuery
    if (status !== 'all') params.status = status.toLowerCase()
    if (mode !== 'all') params.mode = mode
    if (target !== 'all') params.target = target
    return params
  }, [searchQuery, status, mode, target])

  const jobStats = useMemo(() => {
    const norm = (s) => String(s || '').toLowerCase()
    return {
      total: listTotal || pageRows.length,
      running: pageRows.filter((j) => norm(j.status) === 'running').length,
      completed: pageRows.filter((j) => norm(j.status) === 'completed').length,
      failed: pageRows.filter(
        (j) => norm(j.status) === 'failed' || (j.failed_count ?? 0) > 0
      ).length,
      scheduled: pageRows.filter((j) => norm(j.status) === 'scheduled').length,
    }
  }, [pageRows, listTotal])

  const onRefresh = () => {
    setRefreshTrigger((n) => n + 1)
    toast.success('Refreshed')
  }

  return (
    <div className="">
      <Header
        heading="Discovery Jobs"
        description="Monitor, manage and review AutoDiscovery execution."
        actions={
          <div className="flex gap-2">
            <button type="button" className={btnGhost} onClick={onRefresh}>
              <RefreshCw className="w-4 h-4" /> Refresh
            </button>
            <button type="button" className={btnGhost} onClick={() => toast('Export coming soon')}>
              Export
            </button>
            <button
              type="button"
              className={btnPrimary}
              onClick={() => navigate('/cybersio/autodiscovery')}
            >
              <Plus className="w-4 h-4" /> New Discovery
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
        <StatCard label="Total Discovery Jobs" value={jobStats.total} active />
        <StatCard label="Running" value={jobStats.running} />
        <StatCard label="Completed" value={jobStats.completed} />
        <StatCard label="Failed" value={jobStats.failed} />
        <StatCard label="Scheduled" value={jobStats.scheduled} />
      </div>

      <div className={`${card} p-3 mb-4 flex flex-wrap gap-3 items-end`}>
        <div className="flex-1 min-w-[220px] max-w-md">
          <SearchInput
            value={inputValue}
            onChange={setInputValue}
            onSearch={(term) => setSearchQuery(term || '')}
            placeholder="Search by job name, job ID, target scope, or status..."
            dynamicButton={false}
            searchHistory="discoveryJobRecentSearches"
          />
        </div>
        <select className={`${input} w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All Statuses</option>
          <option>Completed</option>
          <option>Partial</option>
          <option>Scheduled</option>
          <option>Failed</option>
          <option>Running</option>
        </select>
        <select className={`${input} w-auto`} value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="all">All Modes</option>
          <option>SNMP</option>
          <option>Agent</option>
        </select>
        <select className={`${input} w-auto`} value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="all">All Targets</option>
          <option>CSV</option>
          <option>IP Range</option>
        </select>
      </div>

      <Table
        apiEndpoint={API.SNMP_DISCOVERY_JOBS_LIST}
        columns={discoveryJobColumns((row) => setSelected(row))}
        refreshTrigger={refreshTrigger}
        extraParams={extraParams}
        max={50}
        pageOneBased
        pagination
        showTotal
        totalLabel="Total Discovery Jobs"
        showColumnSelector={false}
        emptyMessage="No discovery jobs found."
        rowIdKey="job_uuid"
        hover={false}
        setRowsData={setPageRows}
        onTotalChange={setListTotal}
      />

      <JobDrawer job={selected} onClose={() => setSelected(null)} />
    </div>
  )
}

export default DiscoveryJobs