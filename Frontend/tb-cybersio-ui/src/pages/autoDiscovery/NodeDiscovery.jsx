import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarDays, Download, Play, Upload } from 'lucide-react'
import toast from 'react-hot-toast'
import Header from '../../components/header/Header'
import { API } from '../../components/api/main'
import { getData, postData } from '../../components/api/fetchApi'
import { RECENT_JOBS } from './mockData'
import { Segmented, StatusPill, card, label, hint, input, btnPrimary, btnGhost } from './bits'

const MODES = ['SNMP', 'Agent']
const empty = {
  mode: 'SNMP',
  title: '',
  targetMethod: 'ip',
  startIp: '',
  endIp: '',
  csvName: '',
  credentialId: '',
  execType: 'auto',
  scheduleActive: true,
  scheduleName: '',
  startDate: '2026-11-24',
  startTime: '02:00',
  frequency: 'Daily',
  repeatEvery: '1',
}

function unwrapCredList(res) {
  if (Array.isArray(res)) return res
  if (Array.isArray(res?.data)) return res.data
  if (Array.isArray(res?.items)) return res.items
  if (Array.isArray(res?.data?.items)) return res.data.items
  if (Array.isArray(res?.data?.data)) return res.data.data
  return []
}

function NodeDiscovery() {
  const navigate = useNavigate()
  const [form, setForm] = useState(empty)
  const [credentials, setCredentials] = useState([])
  const [credsLoading, setCredsLoading] = useState(false)
  const [starting, setStarting] = useState(false)
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const isAgent = form.mode === 'Agent'
  const isSchedule = !isAgent && form.execType === 'schedule'

  useEffect(() => {
    let cancelled = false
    const loadCreds = async () => {
      try {
        setCredsLoading(true)
        const res = await getData(API.SNMP_CREDENTIALS, { page: 1, limit: 1000 })
        if (cancelled) return
        setCredentials(unwrapCredList(res))
      } catch (error) {
        if (!cancelled) {
          setCredentials([])
          toast.error(
            error?.response?.data?.message ||
              error?.message ||
              'Failed to load credentials'
          )
        }
      } finally {
        if (!cancelled) setCredsLoading(false)
      }
    }
    loadCreds()
    return () => {
      cancelled = true
    }
  }, [])

  const enabledCreds = useMemo(
    () => credentials.filter((c) => c?.is_active !== false && !c?.is_deleted),
    [credentials]
  )
  const selectedCred = enabledCreds.find(
    (c) => (c.uuid || c.id) === form.credentialId
  )

  const estimated = useMemo(() => {
    if (!isAgent && form.targetMethod === 'csv') return form.csvName ? '—' : '—'
    if (!form.startIp || !form.endIp) return '—'
    return '—'
  }, [form, isAgent])

  const reset = () => setForm(empty)

  const start = async () => {
    if (!form.startIp || !form.endIp) {
      if (isAgent || form.targetMethod === 'ip') {
        toast.error('Enter start and end IP')
        return
      }
    }
    if (!isAgent) {
      if (!form.credentialId) {
        toast.error('Select discovery credentials')
        return
      }
      if (form.targetMethod === 'csv' && !form.csvName) {
        toast.error('Upload a CSV target list')
        return
      }
      if (isSchedule) {
        if (!form.scheduleName.trim()) {
          toast.error('Schedule name is required')
          return
        }
        if (!form.startDate || !form.startTime) {
          toast.error('Start date and time are required')
          return
        }
        toast.success('Discovery scheduled')
        navigate('/cybersio/autodiscovery/jobs')
        return
      }
      if (form.targetMethod === 'ip') {
        try {
          setStarting(true)
          await postData(API.SNMP_DISCOVERY_RANGE, {
            start: form.startIp.trim(),
            end: form.endIp.trim(),
            credential_uuid: form.credentialId,
            collect_inventory: true,
            icmp_fallback: true,
            name: form.title.trim() || `Range ${form.startIp}-${form.endIp}`,
          })
          toast.success('Discovery started')
          navigate('/cybersio/autodiscovery/jobs')
        } catch (error) {
          toast.error(
            error?.response?.data?.message ||
              error?.response?.data?.detail ||
              error?.message ||
              'Failed to start discovery'
          )
        } finally {
          setStarting(false)
        }
        return
      }
    }
    toast.success('Discovery started')
    navigate('/cybersio/autodiscovery/jobs')
  }

  const onCsv = (file) => {
    if (!file) return
    if (!String(file.name).toLowerCase().endsWith('.csv')) {
      toast.error('Only .csv files are accepted')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('File must be under 5 MB')
      return
    }
    set('csvName', file.name)
    toast.success(`Loaded ${file.name}`)
  }

  return (
    <div className="">
      <Header
        heading="Node Discovery"
        description="Discover, identify and onboard network assets."
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className={`${card} p-5 xl:col-span-2 space-y-6`}>
          <section>
            <h3 className="text-sm font-semibold theme-text-primary mb-3">
              Discovery Configuration
            </h3>
            <div className={`grid grid-cols-1 ${isAgent ? '' : 'md:grid-cols-2'} gap-4`}>
              <div>
                <label className={label}>
                  Discovery Mode <span className="text-red-500">*</span>
                </label>
                <select
                  className={input}
                  value={form.mode}
                  onChange={(e) => set('mode', e.target.value)}
                >
                  {MODES.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
                <p className={hint}>Choose discovery mode based on your environment.</p>
              </div>
              {!isAgent ? (
                <div>
                  <label className={label}>Discovery Title</label>
                  <input
                    className={input}
                    placeholder="e.g. Core Campus Subnet Sweep"
                    value={form.title}
                    onChange={(e) => set('title', e.target.value)}
                  />
                  <p className={hint}>Optional label used to identify the job in Discovery Jobs.</p>
                </div>
              ) : null}
            </div>

            {isAgent ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                <div>
                  <label className={label}>Start IP</label>
                  <input
                    className={input}
                    placeholder="Enter Start IP"
                    value={form.startIp}
                    onChange={(e) => set('startIp', e.target.value)}
                  />
                </div>
                <div>
                  <label className={label}>End IP</label>
                  <input
                    className={input}
                    placeholder="Enter End IP"
                    value={form.endIp}
                    onChange={(e) => set('endIp', e.target.value)}
                  />
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <label className={label}>Discovery Target</label>
                <Segmented
                  value={form.targetMethod}
                  onChange={(v) => set('targetMethod', v)}
                  options={[
                    { value: 'ip', label: 'IP Range Discovery' },
                    { value: 'csv', label: 'CSV Discovery' },
                  ]}
                />
                <p className={hint}>
                  Scan one contiguous IP range, or upload a CSV containing multiple subnets, ranges, and single hosts.
                </p>
              </div>
            )}
          </section>

          {!isAgent && form.targetMethod === 'ip' ? (
            <section>
              <h3 className="text-sm font-semibold theme-text-primary mb-3">IP Range Target</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={label}>Start IP</label>
                  <input
                    className={input}
                    placeholder="e.g. 10.10.10.1"
                    value={form.startIp}
                    onChange={(e) => set('startIp', e.target.value)}
                  />
                </div>
                <div>
                  <label className={label}>End IP</label>
                  <input
                    className={input}
                    placeholder="e.g. 10.10.10.254"
                    value={form.endIp}
                    onChange={(e) => set('endIp', e.target.value)}
                  />
                </div>
              </div>
            </section>
          ) : null}

          {!isAgent && form.targetMethod === 'csv' ? (
            <section>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <h3 className="text-sm font-semibold theme-text-primary">Upload Discovery Targets</h3>
                  <p className={hint}>
                    One target per row — a subnet (10.10.10.0/24), a range (192.168.5.10–192.168.5.50), or a single IP.
                  </p>
                </div>
                <button type="button" className={btnGhost} onClick={() => toast('Template download coming soon')}>
                  <Download className="w-4 h-4" />
                  Download Template
                </button>
              </div>
              <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed theme-border-primary px-4 py-10 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/40">
                <Upload className="w-6 h-6 theme-text-secondary" />
                <p className="text-sm theme-text-primary">
                  Drag and drop your CSV target list here, or{' '}
                  <span className="text-blue-600 font-medium">browse files</span>.
                </p>
                <p className="text-[11px] theme-text-tertiary">Accepts UTF-8 .csv files up to 5 MB.</p>
                {form.csvName ? (
                  <p className="text-xs text-blue-600 mt-1">{form.csvName}</p>
                ) : null}
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => onCsv(e.target.files?.[0])}
                />
              </label>
            </section>
          ) : null}

          {!isAgent ? (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className={`${label} mb-0`}>
                    Discovery Credentials <span className="text-red-500">*</span>
                  </label>
                  <div className="text-xs">
                    <button
                      type="button"
                      className="text-blue-600 hover:underline"
                      onClick={() => navigate('/cybersio/autodiscovery/credentials')}
                    >
                      + Add
                    </button>
                    <span className="theme-text-tertiary mx-1">|</span>
                    <button
                      type="button"
                      className="text-blue-600 hover:underline"
                      onClick={() => navigate('/cybersio/autodiscovery/credentials')}
                    >
                      Manage
                    </button>
                  </div>
                </div>
                <select
                  className={input}
                  value={form.credentialId}
                  onChange={(e) => set('credentialId', e.target.value)}
                >
                  <option value="">-- Select Discovery Credential --</option>
                  {enabledCreds.map((c) => {
                    const id = c.uuid || c.id
                    return (
                      <option key={id} value={id}>{c.name}</option>
                    )
                  })}
                </select>
              </div>
              <div>
                <label className={label}>SNMP Discovery Type</label>
                <Segmented
                  value={form.execType}
                  onChange={(v) => set('execType', v)}
                  options={[
                    { value: 'auto', label: 'Auto Discovery' },
                    { value: 'schedule', label: 'Schedule Discovery' },
                  ]}
                />
                <p className={hint}>
                  {isSchedule
                    ? 'Configure a one-time or recurring automated discovery schedule.'
                    : 'Execute immediate discovery across target scope.'}
                </p>
              </div>
            </section>
          ) : null}

          {isSchedule ? (
            <section className="rounded-xl border theme-border-primary p-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-blue-600" />
                  <h3 className="text-sm font-semibold theme-text-primary">Schedule Configuration</h3>
                </div>
                <label className="inline-flex items-center gap-2 text-sm theme-text-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    className="accent-blue-600"
                    checked={form.scheduleActive}
                    onChange={(e) => set('scheduleActive', e.target.checked)}
                  />
                  Schedule Active
                </label>
              </div>

              <div>
                <label className={label}>
                  Schedule Name <span className="text-red-500">*</span>
                </label>
                <input
                  className={input}
                  placeholder="e.g. Nightly Branch Switch Inventory"
                  value={form.scheduleName}
                  onChange={(e) => set('scheduleName', e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={label}>
                    Start Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    className={input}
                    value={form.startDate}
                    onChange={(e) => set('startDate', e.target.value)}
                  />
                </div>
                <div>
                  <label className={label}>
                    Start Time (UTC) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="time"
                    className={input}
                    value={form.startTime}
                    onChange={(e) => set('startTime', e.target.value)}
                  />
                </div>
                <div>
                  <label className={label}>Frequency</label>
                  <select
                    className={input}
                    value={form.frequency}
                    onChange={(e) => set('frequency', e.target.value)}
                  >
                    <option>Once</option>
                    <option>Daily</option>
                    <option>Weekly</option>
                    <option>Monthly</option>
                  </select>
                </div>
                <div>
                  <label className={label}>Repeat Every (Days)</label>
                  <input
                    type="number"
                    min="1"
                    className={input}
                    value={form.repeatEvery}
                    onChange={(e) => set('repeatEvery', e.target.value)}
                    disabled={form.frequency === 'Once'}
                  />
                </div>
              </div>
            </section>
          ) : null}

          <div className="flex items-center justify-between pt-2">
            <button type="button" className={btnGhost} onClick={reset}>Reset Form</button>
            <button
              type="button"
              className={btnPrimary}
              onClick={start}
              disabled={starting}
            >
              {isSchedule ? <CalendarDays className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {starting ? 'Starting…' : isSchedule ? 'Schedule Discovery' : 'Start Discovery'}
            </button>
          </div>
        </div>

        <div className="space-y-5">
          <div className={`${card} p-5`}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold theme-text-primary">Configuration Summary</h3>
              <span className="text-xs theme-text-secondary">{form.mode} Mode</span>
            </div>
            <dl className="space-y-2 text-sm">
              {(isAgent
                ? [
                    ['Protocol', form.mode],
                    ['Target Method', 'IP Range'],
                    ['Start IP', form.startIp || '—'],
                    ['End IP', form.endIp || '—'],
                    ['Execution', 'Immediate'],
                  ]
                : [
                    ['Protocol', form.mode],
                    ['Target Method', form.targetMethod === 'ip' ? 'IP Range' : 'CSV Upload'],
                    ['Estimated Targets', estimated],
                    ['Credentials', selectedCred?.name || 'Not selected'],
                    ['Execution', form.execType === 'auto' ? 'Immediate' : 'Scheduled'],
                  ]
              ).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="theme-text-secondary">{k}</dt>
                  <dd className="theme-text-primary text-right">{v}</dd>
                </div>
              ))}
            </dl>
            {!isAgent ? (
              <div className="mt-4 pt-3 border-t theme-border-primary flex items-center justify-between text-sm">
                <span className="theme-text-secondary">Enabled SNMP credentials</span>
                <span className="font-semibold theme-text-primary">{enabledCreds.length}</span>
              </div>
            ) : null}
          </div>

          <div className={`${card} p-5`}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold theme-text-primary">Recent Discovery Jobs</h3>
              <button
                type="button"
                className="text-xs text-blue-600 hover:underline"
                onClick={() => navigate('/cybersio/autodiscovery/jobs')}
              >
                View all
              </button>
            </div>
            <ul className="space-y-3">
              {RECENT_JOBS.map((j) => (
                <li key={j.id} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium theme-text-primary truncate">{j.name}</p>
                    <p className="text-[11px] theme-text-tertiary truncate">{j.scope}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusPill status={j.status} />
                    <p className="text-[11px] theme-text-tertiary mt-1">{j.startTime}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}

export default NodeDiscovery
