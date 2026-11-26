import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react'
import toast from 'react-hot-toast'
import { DetailsDrawer } from '@tb/cybersio-platform-shared'
import { API } from '../../components/api/main'
import { getData, getDiscoveryJobDevices } from '../../components/api/fetchApi'
import { StatusPill, Kv, btnPrimary, btnGhost, card } from './bits'
import { formatJobDate, formatJobStatus } from './discoveryJobColumns'
import { jobDeviceColumns } from './jobDeviceColumns'

const DEVICE_PAGE_SIZE = 25

function formatList(value) {
  if (!value) return '—'
  if (Array.isArray(value)) return value.length ? value.join(', ') : '—'
  return String(value)
}

function formatTargets(targets) {
  if (!Array.isArray(targets) || !targets.length) return '—'
  return targets
    .map((t) => {
      if (t?.label) return t.label
      if (t?.value) return `${t.type ? `${t.type}: ` : ''}${t.value}`
      return t?.type || '—'
    })
    .join(', ')
}

function JobDevicesPanel({ jobUuid, tab, onJobMeta }) {
  const columns = useMemo(() => jobDeviceColumns(), [])
  const [discoveredRows, setDiscoveredRows] = useState([])
  const [failedAll, setFailedAll] = useState([])
  const [failedVisible, setFailedVisible] = useState(DEVICE_PAGE_SIZE)
  const [discoveredPage, setDiscoveredPage] = useState(1)
  const [discoveredTotal, setDiscoveredTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const scrollRef = useRef(null)
  const sentinelRef = useRef(null)

  const isFailedTab = tab === 'failed'
  const rows = isFailedTab ? failedAll.slice(0, failedVisible) : discoveredRows
  const failedTotal = failedAll.length
  const discoveredTotalPages = Math.max(
    1,
    Math.ceil((discoveredTotal || 0) / DEVICE_PAGE_SIZE) || 1
  )
  const discoveredStart =
    discoveredTotal === 0 ? 0 : (discoveredPage - 1) * DEVICE_PAGE_SIZE + 1
  const discoveredEnd = Math.min(discoveredPage * DEVICE_PAGE_SIZE, discoveredTotal)
  const failedHasMore = failedVisible < failedTotal

  useEffect(() => {
    setDiscoveredRows([])
    setFailedAll([])
    setFailedVisible(DEVICE_PAGE_SIZE)
    setDiscoveredPage(1)
    setDiscoveredTotal(0)
  }, [jobUuid, tab])

  // Failed: API returns full failed_devices[] — paginate locally by array length only.
  useEffect(() => {
    if (!jobUuid || !isFailedTab) return undefined

    let cancelled = false
    const load = async () => {
      try {
        setLoading(true)
        // One call; scroll uses failed_devices.length only (not failed_count / server pages).
        const body = await getDiscoveryJobDevices(jobUuid, { page: 1, limit: 1000 })
        if (cancelled || !body) return
        if (body.job) onJobMeta?.(body.job)
        const list = Array.isArray(body.failed_devices) ? body.failed_devices : []
        setFailedAll(list)
        setFailedVisible(DEVICE_PAGE_SIZE)
      } catch (error) {
        if (!cancelled) {
          setFailedAll([])
          toast.error(
            error?.response?.data?.message ||
              error?.message ||
              'Failed to load job devices'
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [jobUuid, isFailedTab, onJobMeta])

  // Discovered: server page/limit on data[].
  useEffect(() => {
    if (!jobUuid || isFailedTab) return undefined

    let cancelled = false
    const load = async () => {
      try {
        setLoading(true)
        const body = await getDiscoveryJobDevices(jobUuid, {
          page: discoveredPage,
          limit: DEVICE_PAGE_SIZE,
        })
        if (cancelled || !body) return
        if (body.job) onJobMeta?.(body.job)
        const chunk = Array.isArray(body.data) ? body.data : []
        const listTotal = body.pagination?.totalRecords ?? chunk.length
        setDiscoveredTotal(listTotal)
        setDiscoveredRows(chunk)
      } catch (error) {
        if (!cancelled) {
          if (discoveredPage === 1) setDiscoveredRows([])
          toast.error(
            error?.response?.data?.message ||
              error?.message ||
              'Failed to load job devices'
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [jobUuid, isFailedTab, discoveredPage, onJobMeta])

  useEffect(() => {
    if (!isFailedTab) return undefined
    const root = scrollRef.current
    const target = sentinelRef.current
    if (!root || !target || !failedHasMore || loading) return undefined

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loading) {
          setFailedVisible((n) => n + DEVICE_PAGE_SIZE)
        }
      },
      { root, rootMargin: '120px', threshold: 0 }
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [isFailedTab, failedHasMore, loading, rows.length])

  const emptyMessage = isFailedTab
    ? 'No failed targets found.'
    : 'No discovered devices found.'

  return (
    <div className={`${card} overflow-hidden`}>
      <div ref={scrollRef} className="max-h-[50vh] overflow-y-auto">
        <table className="min-w-full text-sm">
          <thead className="sticky top-0 z-10 theme-bg-secondary border-b theme-border-primary">
            <tr className="text-left theme-text-secondary">
              {columns.map((col) => (
                <th key={col.key} className="px-3 py-2 font-medium whitespace-nowrap">
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr
                key={`${row?.ip || 'row'}-${idx}`}
                className="border-b theme-border-primary last:border-0"
              >
                {columns.map((col) => (
                  <td key={col.key} className="px-3 py-2 align-top theme-text-primary">
                    {col.renderCell({ row })}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        {!loading && rows.length === 0 ? (
          <p className="text-sm theme-text-secondary py-8 text-center">{emptyMessage}</p>
        ) : null}

        {isFailedTab ? <div ref={sentinelRef} className="h-1" aria-hidden /> : null}
      </div>

      {isFailedTab ? (
        <div className="px-3 py-2 border-t theme-border-primary text-xs theme-text-secondary flex justify-between">
          <span>
            Showing {rows.length}
            {failedTotal ? ` of ${failedTotal}` : ''}
          </span>
          {loading ? <span>Loading…</span> : null}
          {!loading && !failedHasMore && rows.length > 0 ? <span>End of list</span> : null}
        </div>
      ) : (
        <div className="px-3 py-3 border-t theme-border-primary flex flex-wrap items-center justify-between gap-3 text-sm theme-text-secondary">
          <span>
            Showing {discoveredStart} to {discoveredEnd} of {discoveredTotal} results
            {loading ? ' · Loading…' : ''}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={`${btnGhost} py-1 px-2`}
              disabled={discoveredPage <= 1 || loading}
              onClick={() => setDiscoveredPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs whitespace-nowrap">
              Page {discoveredPage} of {discoveredTotalPages}
            </span>
            <button
              type="button"
              className={`${btnGhost} py-1 px-2`}
              disabled={discoveredPage >= discoveredTotalPages || loading || discoveredTotal === 0}
              onClick={() => setDiscoveredPage((p) => p + 1)}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function JobDrawer({ job: jobProp, onClose }) {
  const navigate = useNavigate()
  const [tab, setTab] = useState('properties')
  const [job, setJob] = useState(jobProp)
  const [detailLoading, setDetailLoading] = useState(false)
  const [credentialName, setCredentialName] = useState('')
  const [credentialLoading, setCredentialLoading] = useState(false)

  const mergeJobMeta = useMemo(
    () => (patch) => {
      if (!patch) return
      setJob((prev) => ({ ...prev, ...patch, job_uuid: patch.job_uuid || prev?.job_uuid }))
      if (patch.credential_name) setCredentialName(patch.credential_name)
    },
    []
  )

  useEffect(() => {
    setJob(jobProp)
    setTab('properties')
  }, [jobProp])

  useEffect(() => {
    const uuid = jobProp?.job_uuid
    if (!uuid) return undefined

    let cancelled = false
    const loadDetail = async () => {
      try {
        setDetailLoading(true)
        const res = await getData(API.SNMP_DISCOVERY_JOB(uuid))
        if (cancelled || !res || typeof res !== 'object') return
        mergeJobMeta(res)
      } catch {
        // List row is enough when detail endpoint is unavailable.
      } finally {
        if (!cancelled) setDetailLoading(false)
      }
    }
    loadDetail()
    return () => {
      cancelled = true
    }
  }, [jobProp?.job_uuid, mergeJobMeta])

  useEffect(() => {
    if (job?.credential_name) {
      setCredentialName(job.credential_name)
      return undefined
    }

    const credUuid = job?.credential_uuid
    if (!credUuid) {
      setCredentialName('')
      return undefined
    }

    let cancelled = false
    const loadCred = async () => {
      try {
        setCredentialLoading(true)
        const res = await getData(API.SNMP_CREDENTIAL(credUuid))
        if (cancelled) return
        setCredentialName(res?.name || '—')
      } catch {
        if (!cancelled) setCredentialName('—')
      } finally {
        if (!cancelled) setCredentialLoading(false)
      }
    }
    loadCred()
    return () => {
      cancelled = true
    }
  }, [job?.credential_uuid, job?.credential_name])

  if (!job) return null

  const credentialLabel = credentialLoading ? 'Loading…' : credentialName || '—'

  const discovered = job.discovered_count ?? 0
  const failed = job.failed_count ?? 0
  const total = job.total_targets ?? 0

  const tabs = [
    { id: 'properties', label: 'Properties' },
    { id: 'results', label: `Discovery Results (${discovered})` },
    { id: 'failed', label: `Failed Targets (${failed})` },
  ]

  return (
    <DetailsDrawer
      title={job.name || 'Discovery job'}
      isOpen={Boolean(jobProp)}
      onClose={onClose}
      width="55vw"
    >
      <div className="p-4">
        <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-800 p-3 mb-4">
          <div className="flex items-center justify-between gap-3">
            <StatusPill status={formatJobStatus(job.status)} />
            <span className="text-xs theme-text-secondary">
              {discovered} discovered · {failed} failed · {total} total
              {detailLoading ? ' · refreshing…' : ''}
            </span>
          </div>
        </div>

        <div className="flex gap-4 border-b theme-border-primary mb-3">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`pb-2 text-sm ${
                tab === t.id
                  ? 'text-blue-600 border-b-2 border-blue-600 font-medium'
                  : 'theme-text-secondary'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'properties' ? (
          <div>
            <Kv label="Job ID" value={job.job_uuid} />
            <Kv label="Job Name" value={job.name} />
            <Kv label="Status" value={formatJobStatus(job.status)} />
            <Kv label="Mode" value={job.mode} />
            <Kv label="Protocols" value={formatList(job.protocols)} />
            <Kv label="Target Scope" value={formatTargets(job.targets)} />
            <Kv label="Schedule Type" value={job.schedule_type ?? '—'} />
            <Kv label="Cron Expression" value={job.cron_expression ?? '—'} />
            <Kv label="Schedule Enabled" value={job.is_enabled == null ? '—' : job.is_enabled ? 'Yes' : 'No'} />
            <Kv label="Discovery Credentials" value={credentialLabel} />
            <Kv label="Total Targets" value={total} />
            <Kv label="Discovered Count" value={discovered} />
            <Kv label="Failed Count" value={failed} />
            <Kv label="Created By" value={job.inserted_by ?? '—'} />
            <Kv label="Created On" value={formatJobDate(job.inserted_at)} />
            <Kv label="Updated By" value={job.updated_by ?? '—'} />
            <Kv label="Updated At" value={formatJobDate(job.updated_at)} />
            <Kv label="Last Run At" value={formatJobDate(job.last_run_at)} />
            <Kv label="Next Run At" value={job.next_run_at ? formatJobDate(job.next_run_at) : '—'} />
          </div>
        ) : (
          <JobDevicesPanel jobUuid={job.job_uuid} tab={tab} onJobMeta={mergeJobMeta} />
        )}

       
      </div>
    </DetailsDrawer>
  )
}

export default JobDrawer