import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSharedUser } from '@tb/cybersio-platform-shared'
import {
  canCreateDiscoveryCreds,
  canReadDiscoveryCreds,
  canStartNodeDiscovery,
} from '../../rbac/cybersioActionAccess'
import { CalendarDays, Download, Play, Upload } from 'lucide-react'
import toast from 'react-hot-toast'
import Header from '../../components/header/Header'
import { API } from '../../components/api/main'
import { getData, postData, postFormData } from '../../components/api/fetchApi'
import { Segmented, card, label, hint, input, btnPrimary, btnGhost } from './bits'
import { formatDiscoveryApiError } from './discoveryApiError'
import {
  csvRowsToScheduleTargets,
  parseDiscoveryTargetsCsv,
} from './discoveryCsvParse'
import { validateIpRange, isCompleteIpRangeValid } from './discoveryIpValidate'
const FREQUENCIES = ['Daily', 'Weekly', 'Monthly']
const WEEKDAYS = [
  { value: 'monday', label: 'Monday' },
  { value: 'tuesday', label: 'Tuesday' },
  { value: 'wednesday', label: 'Wednesday' },
  { value: 'thursday', label: 'Thursday' },
  { value: 'friday', label: 'Friday' },
  { value: 'saturday', label: 'Saturday' },
  { value: 'sunday', label: 'Sunday' },
]

const empty = {
  jobName: '',
  targetMethod: 'ip',
  startIp: '',
  endIp: '',
  csvName: '',
  credentialId: '',
  execType: 'auto',
  frequency: 'Daily',
  scheduleDayOfWeek: '',
  scheduleDayOfMonth: '',
  scheduleHour: '',
  scheduleMinute: '',
}

function parseTimePart(value, min, max) {
  if (value === '' || value === null || value === undefined) return null
  const n = Number(value)
  if (!Number.isInteger(n) || n < min || n > max) return null
  return n
}

/** HTML number min/max does not block manual typing — clamp on change. */
function clampNumericInput(raw, min, max) {
  const s = String(raw ?? '').trim()
  if (s === '') return ''
  const digits = s.replace(/\D/g, '')
  if (digits === '') return ''
  let n = Number(digits)
  if (!Number.isFinite(n)) return ''
  n = Math.trunc(n)
  if (n > max) n = max
  if (n < min) n = min
  return String(n)
}

// Cron day-of-week: 0 = Sunday … 6 = Saturday (matches typical 5-field cron).
const CRON_DOW = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
}

function buildScheduleCron(form) {
  const minute = parseTimePart(form.scheduleMinute, 0, 59)
  const hour = parseTimePart(form.scheduleHour, 0, 23)
  const freq = String(form.frequency || 'Daily').toLowerCase()
  if (minute == null || hour == null) return null
  if (freq === 'weekly') {
    const dow = CRON_DOW[form.scheduleDayOfWeek]
    if (dow == null) return null
    return `${minute} ${hour} * * ${dow}`
  }
  if (freq === 'monthly') {
    const dom = parseTimePart(form.scheduleDayOfMonth, 1, 31)
    if (dom == null) return null
    return `${minute} ${hour} ${dom} * *`
  }
  return `${minute} ${hour} * * *`
}

/** POST /api/snmp/discovery/jobs (run: false). */
function buildScheduledJobBody(form, targets) {
  const name = form.jobName.trim()
  const cred = form.credentialId
  const cron = buildScheduleCron(form)
  const type = String(form.frequency || 'Daily').toLowerCase()
  return {
    name,
    credential_uuid: cred,
    targets,
    run: false,
    schedule: {
      type,
      cron,
      enabled: true,
    },
  }
}

function buildScheduledIpRangeTargets(form) {
  const start = form.startIp.trim()
  const end = form.endIp.trim()
  const name = form.jobName.trim()
  const cred = form.credentialId
  return [
    {
      type: 'ip',
      value: `${start}-${end}`,
      start,
      end,
      label: name,
      credential_uuid: cred,
    },
  ]
}

const CSV_TARGETS_TEMPLATE = `value,label
192.168.1.0/24,Office LAN
10.10.10.0/24,Datacenter
192.168.5.10 - 192.168.5.50,Floor 2 range
172.16.20.5,Core switch
`

function downloadCsvTargetsTemplate() {
  const blob = new Blob([CSV_TARGETS_TEMPLATE], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'discovery-targets-template.csv'
  link.click()
  URL.revokeObjectURL(url)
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
  const { user, user_info } = useSharedUser()
  const sessionUser = user || user_info
  const canStart = canStartNodeDiscovery(sessionUser)
  const canAddCred = canCreateDiscoveryCreds(sessionUser)
  const canManageCreds = canReadDiscoveryCreds(sessionUser)
  const [form, setForm] = useState(empty)
  const [credentials, setCredentials] = useState([])
  const [credsLoading, setCredsLoading] = useState(false)
  const [starting, setStarting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const csvFileRef = useRef(null)
  const set = (k, v) => {
    setSubmitError('')
    setForm((f) => ({ ...f, [k]: v }))
  }
  const isSchedule = form.execType === 'schedule'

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
            formatDiscoveryApiError(error, 'Failed to load credentials')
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

  const ipRangeError = useMemo(() => {
    if (form.targetMethod !== 'ip') return null
    if (!form.startIp.trim() && !form.endIp.trim()) return null
    return validateIpRange(form.startIp, form.endIp)
  }, [form.targetMethod, form.startIp, form.endIp])

  const submitReady = useMemo(() => {
    if (!form.jobName.trim()) return false
    if (!form.credentialId) return false
    if (form.targetMethod === 'csv' && !csvFileRef.current) return false
    if (form.targetMethod === 'ip' && !isCompleteIpRangeValid(form.startIp, form.endIp)) {
      return false
    }
    if (!isSchedule) return true
    if (parseTimePart(form.scheduleHour, 0, 23) === null) return false
    if (parseTimePart(form.scheduleMinute, 0, 59) === null) return false
    const freq = form.frequency
    if (freq === 'Weekly' && !form.scheduleDayOfWeek) return false
    if (freq === 'Monthly' && parseTimePart(form.scheduleDayOfMonth, 1, 31) === null) {
      return false
    }
    return true
  }, [form, isSchedule])

  const start = async () => {
    if (!canStart) {
      toast.error('You do not have permission to start node discovery')
      return
    }
    setSubmitError('')
    if (form.targetMethod === 'ip') {
      if (!isCompleteIpRangeValid(form.startIp, form.endIp)) {
        const rangeErr = validateIpRange(form.startIp, form.endIp)
        if (rangeErr) {
          toast.error(rangeErr)
          setSubmitError(rangeErr)
        }
        return
      }
    }
    if (!form.jobName.trim()) {
      toast.error(isSchedule ? 'Schedule title is required' : 'Discovery title is required')
      return
    }
    if (!form.credentialId) {
      toast.error('Select discovery credentials')
      return
    }
    const csvFile = csvFileRef.current
    if (form.targetMethod === 'csv' && !(csvFile instanceof File)) {
      toast.error('Upload a CSV target list')
      return
    }
    if (isSchedule) {
      if (!submitReady) {
        toast.error('Complete schedule configuration (title, time, and day if needed)')
        return
      }
      try {
        setStarting(true)
        let targets
        if (form.targetMethod === 'ip') {
          targets = buildScheduledIpRangeTargets(form)
        } else {
          const rows = await parseDiscoveryTargetsCsv(csvFile)
          targets = csvRowsToScheduleTargets(rows, form.credentialId)
        }
        await postData(
          API.SNMP_DISCOVERY_JOBS,
          buildScheduledJobBody(form, targets)
        )
        toast.success('Discovery scheduled')
        navigate('/cybersio/autodiscovery/jobs')
      } catch (error) {
        const msg =
          error?.message && !error?.response
            ? error.message
            : formatDiscoveryApiError(error, 'Failed to schedule discovery')
        setSubmitError(msg)
        toast.error(msg)
      } finally {
        setStarting(false)
      }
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
          name: form.jobName.trim(),
        })
        toast.success('Discovery started')
        navigate('/cybersio/autodiscovery/jobs')
      } catch (error) {
        const msg = formatDiscoveryApiError(error, 'Failed to start discovery')
        setSubmitError(msg)
        toast.error(msg)
      } finally {
        setStarting(false)
      }
      return
    }
    if (form.targetMethod === 'csv') {
      try {
        setStarting(true)
        await parseDiscoveryTargetsCsv(csvFile)
        const body = new FormData()
        body.append('file', csvFile, csvFile.name || form.csvName || 'targets.csv')
        body.append('credential_uuid', form.credentialId)
        body.append('run', 'true')
        body.append('collect_inventory', 'true')
        body.append('name', form.jobName.trim())
        await postFormData(API.SNMP_DISCOVERY_IMPORT, body)
        toast.success('Discovery started from CSV')
        navigate('/cybersio/autodiscovery/jobs')
      } catch (error) {
        const msg = formatDiscoveryApiError(error, 'Failed to import CSV discovery targets')
        setSubmitError(msg)
        toast.error(msg)
      } finally {
        setStarting(false)
      }
    }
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
    csvFileRef.current = file
    set('csvName', file.name)
    setSubmitError('')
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
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={label}>
                  Discovery Mode <span className="text-red-500">*</span>
                </label>
                <div
                  className={`${input} theme-bg-secondary theme-text-primary cursor-default`}
                  aria-readonly="true"
                >
                  SNMP
                </div>
                <p className={hint}>SNMP discovery with ICMP fallback when enabled.</p>
              </div>
              <div>
                <label className={label}>
                  Discovery Target <span className="text-red-500">*</span>
                </label>
                <Segmented
                  value={form.targetMethod}
                  onChange={(v) => {
                    setSubmitError('')
                    if (v !== 'csv') csvFileRef.current = null
                    setForm((f) => ({
                      ...f,
                      targetMethod: v,
                      ...(v !== 'csv' ? { csvName: '' } : {}),
                    }))
                  }}
                  options={[
                    { value: 'ip', label: 'IP Range' },
                    { value: 'csv', label: 'CSV' },
                  ]}
                />
                <p className={hint}>
                  One IP range or a CSV of subnets, ranges, and hosts.
                </p>
              </div>
            </div>
          </section>

          {form.targetMethod === 'ip' ? (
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
              {ipRangeError ? (
                <p className="text-[11px] text-red-600 mt-2" role="alert">
                  {ipRangeError}
                </p>
              ) : (
                <p className={`${hint} mt-2`}>Start IP must be less than or equal to end IP.</p>
              )}
            </section>
          ) : null}

          {form.targetMethod === 'csv' ? (
            <section>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <h3 className="text-sm font-semibold theme-text-primary">Upload Discovery Targets</h3>
                  <p className={hint}>
                    One target per row — a subnet (10.10.10.0/24), a range (192.168.5.10–192.168.5.50), or a single IP.
                  </p>
                </div>
                <button type="button" className={btnGhost} onClick={downloadCsvTargetsTemplate}>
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

          <section className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className={`${label} mb-0`}>
                  Discovery Credentials <span className="text-red-500">*</span>
                </label>
                {canAddCred || canManageCreds ? (
                  <div className="text-xs">
                    {canAddCred ? (
                      <button
                        type="button"
                        className="text-blue-600 hover:underline"
                        onClick={() => navigate('/cybersio/autodiscovery/credentials')}
                      >
                        + Add
                      </button>
                    ) : null}
                    {canAddCred && canManageCreds ? (
                      <span className="theme-text-tertiary mx-1">|</span>
                    ) : null}
                    {canManageCreds ? (
                      <button
                        type="button"
                        className="text-blue-600 hover:underline"
                        onClick={() => navigate('/cybersio/autodiscovery/credentials')}
                      >
                        Manage
                      </button>
                    ) : null}
                  </div>
                ) : null}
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
                  ? 'Configure a recurring schedule — set title and timing below.'
                  : 'Run discovery immediately across your target scope.'}
              </p>
            </div>

            <div>
              <label className={label}>
                {isSchedule ? 'Schedule Title' : 'Discovery Title'}{' '}
                <span className="text-red-500">*</span>
              </label>
              <input
                className={input}
                placeholder={
                  isSchedule
                    ? 'Enter schedule title'
                    : 'e.g. Core Campus Subnet Sweep'
                }
                value={form.jobName}
                onChange={(e) => set('jobName', e.target.value)}
              />
              <p className={hint}>
                {isSchedule
                  ? 'Used to identify this scheduled job in Discovery Jobs.'
                  : 'Used to identify this discovery run in Discovery Jobs.'}
              </p>
            </div>
          </section>

          {isSchedule ? (
            <section className="rounded-xl border theme-border-primary p-4 space-y-4">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-semibold theme-text-primary">Schedule Configuration</h3>
              </div>

              <div
                className={`grid grid-cols-1 gap-4 ${
                  form.frequency === 'Daily' ? 'md:grid-cols-3' : 'md:grid-cols-4'
                }`}
              >
                <div>
                  <label className={label}>Discovery Frequency</label>
                  <select
                    className={input}
                    value={form.frequency}
                    onChange={(e) => {
                      const frequency = e.target.value
                      setForm((f) => ({
                        ...f,
                        frequency,
                        scheduleDayOfWeek: frequency === 'Weekly' ? f.scheduleDayOfWeek : '',
                        scheduleDayOfMonth: frequency === 'Monthly' ? f.scheduleDayOfMonth : '',
                      }))
                    }}
                  >
                    {FREQUENCIES.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>

                {form.frequency === 'Weekly' ? (
                  <div>
                    <label className={label}>Day of Week</label>
                    <select
                      className={input}
                      value={form.scheduleDayOfWeek}
                      onChange={(e) => set('scheduleDayOfWeek', e.target.value)}
                    >
                      <option value="">-- Select Day --</option>
                      {WEEKDAYS.map((d) => (
                        <option key={d.value} value={d.value}>{d.label}</option>
                      ))}
                    </select>
                  </div>
                ) : null}

                {form.frequency === 'Monthly' ? (
                  <div>
                    <label className={label}>Day of Month</label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      className={input}
                      placeholder="1-31"
                      value={form.scheduleDayOfMonth}
                      onChange={(e) =>
                        set('scheduleDayOfMonth', clampNumericInput(e.target.value, 1, 31))
                      }
                    />
                  </div>
                ) : null}

                <div>
                  <label className={label}>Hour (0-23)</label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    className={input}
                    placeholder="e.g. 2"
                    value={form.scheduleHour}
                    onChange={(e) =>
                      set('scheduleHour', clampNumericInput(e.target.value, 0, 23))
                    }
                  />
                </div>
                <div>
                  <label className={label}>Minute (0-59)</label>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    className={input}
                    placeholder="e.g. 30"
                    value={form.scheduleMinute}
                    onChange={(e) =>
                      set('scheduleMinute', clampNumericInput(e.target.value, 0, 59))
                    }
                  />
                </div>
              </div>
            </section>
          ) : null}

          {submitError ? (
            <div
              className="rounded-lg border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-800 px-4 py-3"
              role="alert"
            >
              <p className="text-sm font-medium text-red-800 dark:text-red-200">
                Could not submit discovery
              </p>
              <p className="text-sm text-red-700 dark:text-red-300 mt-1 whitespace-pre-wrap break-words">
                {submitError}
              </p>
            </div>
          ) : null}

          <div className="flex items-center justify-between pt-2">
            {/* <button type="button" className={btnGhost} onClick={reset}>Reset Form</button> */}
            <button
              type="button"
              className={`${btnPrimary} disabled:opacity-50 disabled:cursor-not-allowed`}
              onClick={start}
              disabled={starting || !submitReady || !canStart}
            >
              {isSchedule ? <CalendarDays className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {starting ? 'Starting…' : isSchedule ? 'Schedule Discovery' : 'Start Discovery'}
            </button>
          </div>
        </div>

      </div>
    </div>
  )
}

export default NodeDiscovery
