import React, { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, RefreshCw, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { ConfirmDialog, SearchInput, Table, useSharedUser } from '@tb/cybersio-platform-shared'
import {
  canDeleteDiscoveryJobs,
  canStartNodeDiscovery,
  canToggleDiscoveryJobStatus,
} from '../../rbac/cybersioActionAccess'
import Header from '../../components/header/Header'
import { API } from '../../components/api/main'
import { deleteData, patchData, postData } from '../../components/api/fetchApi'
import JobDrawer from './JobDrawer'
import { discoveryJobColumns, isScheduledDiscoveryJob } from './discoveryJobColumns'
import { formatDiscoveryApiError } from './discoveryApiError'
import { StatCard, card, input, btnPrimary, btnGhost } from './bits'

function DiscoveryJobs() {
  const navigate = useNavigate()
  const { user, user_info } = useSharedUser()
  const sessionUser = user || user_info
  const canDeleteJobs = canDeleteDiscoveryJobs(sessionUser)
  const canToggleSchedule = canToggleDiscoveryJobStatus(sessionUser)
  const canNewDiscovery = canStartNodeDiscovery(sessionUser)
  const [searchQuery, setSearchQuery] = useState('')
  const [inputValue, setInputValue] = useState('')
  const [status, setStatus] = useState('all')
  const [selected, setSelected] = useState(null)
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  const [pageRows, setPageRows] = useState([])
  const [listTotal, setListTotal] = useState(0)
  const [selectedRows, setSelectedRows] = useState([])
  const [pendingDelete, setPendingDelete] = useState(null)
  const [pendingBulkDelete, setPendingBulkDelete] = useState(false)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [scheduleTogglingId, setScheduleTogglingId] = useState(null)

  const extraParams = useMemo(() => {
    const params = {
      sortBy: 'inserted_at',
      sortOrder: 'desc',
    }
    if (searchQuery) params.q = searchQuery
    if (status !== 'all') params.status = status.toLowerCase()
    return params
  }, [searchQuery, status])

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

  const handleDeleteClick = useCallback((row) => {
    if (!row?.job_uuid) {
      toast.error('Missing job id')
      return
    }
    setPendingDelete(row)
  }, [])

  const handleToggleSchedule = useCallback(async (row) => {
    const uuid = row?.job_uuid
    if (!uuid || !isScheduledDiscoveryJob(row)) return
    const resume = row?.is_enabled === false
    const scheduleUrl = resume
      ? API.SNMP_DISCOVERY_JOB_SCHEDULE_RESUME(uuid)
      : API.SNMP_DISCOVERY_JOB_SCHEDULE_PAUSE(uuid)
    try {
      setScheduleTogglingId(uuid)
      await patchData(scheduleUrl, {})
      toast.success(resume ? 'Schedule resumed' : 'Schedule paused')
      if (selected?.job_uuid === uuid) {
        setSelected((prev) =>
          prev ? { ...prev, is_enabled: resume } : prev
        )
      }
      setRefreshTrigger((n) => n + 1)
    } catch (error) {
      toast.error(formatDiscoveryApiError(error, 'Failed to update schedule'))
    } finally {
      setScheduleTogglingId(null)
    }
  }, [selected?.job_uuid])

  const columns = useMemo(
    () =>
      discoveryJobColumns({
        onView: (row) => setSelected(row),
        onDelete: handleDeleteClick,
        onToggleSchedule: handleToggleSchedule,
        togglingScheduleId: scheduleTogglingId,
        canDelete: canDeleteJobs,
        canToggleSchedule,
      }),
    [
      handleDeleteClick,
      handleToggleSchedule,
      scheduleTogglingId,
      canDeleteJobs,
      canToggleSchedule,
    ]
  )

  const confirmDelete = async () => {
    const uuid = pendingDelete?.job_uuid
    if (!uuid) return
    try {
      setDeleteLoading(true)
      await deleteData(API.SNMP_DISCOVERY_JOB(uuid))
      toast.success('Discovery job deleted')
      if (selected?.job_uuid === uuid) setSelected(null)
      setSelectedRows((prev) => prev.filter((id) => id !== uuid))
      setPendingDelete(null)
      setRefreshTrigger((n) => n + 1)
    } catch (error) {
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          'Failed to delete discovery job'
      )
    } finally {
      setDeleteLoading(false)
    }
  }

  const confirmBulkDelete = async () => {
    if (!selectedRows.length) return
    try {
      setDeleteLoading(true)
      await postData(API.SNMP_DISCOVERY_JOBS_BULK_DELETE, {
        job_uuids: selectedRows,
      })
      toast.success(`Deleted ${selectedRows.length} discovery job(s)`)
      if (selected?.job_uuid && selectedRows.includes(selected.job_uuid)) {
        setSelected(null)
      }
      setSelectedRows([])
      setPendingBulkDelete(false)
      setRefreshTrigger((n) => n + 1)
    } catch (error) {
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          'Failed to delete discovery jobs'
      )
    } finally {
      setDeleteLoading(false)
    }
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
            {canNewDiscovery ? (
              <button
                type="button"
                className={btnPrimary}
                onClick={() => navigate('/cybersio/autodiscovery')}
              >
                <Plus className="w-4 h-4" /> New Discovery
              </button>
            ) : null}
          </div>
        }
      />

      {/* <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
        <StatCard label="Total Discovery Jobs" value={jobStats.total} active />
        <StatCard label="Running" value={jobStats.running} />
        <StatCard label="Completed" value={jobStats.completed} />
        <StatCard label="Failed" value={jobStats.failed} />
        <StatCard label="Scheduled" value={jobStats.scheduled} />
      </div> */}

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
          <option value="all">All Status</option>
          {/* <option value="idle">Idle</option> */}
          {/* <option value="queued">Queued</option> */}
          {/* <option value="paused">Paused</option> */}
          <option value="running">Running</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
          <option value="partial">Partial</option>
          {/* <option value="cancelled">Cancelled</option> */}
        </select>
        {canDeleteJobs ? (
          <button
            type="button"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-gradient-to-b from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 border border-red-400/90 shadow-md disabled:opacity-45 disabled:cursor-not-allowed"
            disabled={selectedRows.length === 0 || deleteLoading}
            onClick={() => setPendingBulkDelete(true)}
          >
            <Trash2 className="w-4 h-4" />
            {deleteLoading && pendingBulkDelete ? 'Deleting…' : 'Delete selected'}
          </button>
        ) : null}
      </div>

      <Table
        apiEndpoint={API.SNMP_DISCOVERY_JOBS_LIST}
        columns={columns}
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
        enableRowSelection={canDeleteJobs}
        selectedRows={selectedRows}
        setSelectedRows={setSelectedRows}
        returnIdsOnly
        setRowsData={setPageRows}
        onTotalChange={setListTotal}
      />

      <JobDrawer job={selected} onClose={() => setSelected(null)} />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete Discovery Job"
        message={`Are you sure you want to delete "${pendingDelete?.name || pendingDelete?.job_uuid || ''}"? This cannot be undone.`}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        buttonText="Delete"
        loading={deleteLoading}
        loadingText="Deleting..."
      />

      <ConfirmDialog
        open={pendingBulkDelete}
        title="Delete Discovery Jobs"
        message={`Delete ${selectedRows.length} selected job(s)? This cannot be undone.`}
        onCancel={() => setPendingBulkDelete(false)}
        onConfirm={confirmBulkDelete}
        buttonText="Delete"
        loading={deleteLoading}
        loadingText="Deleting..."
      />
    </div>
  )
}

export default DiscoveryJobs