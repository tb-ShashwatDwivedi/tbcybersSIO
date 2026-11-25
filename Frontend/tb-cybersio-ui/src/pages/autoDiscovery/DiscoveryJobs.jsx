import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileSpreadsheet, Network, Plus, RefreshCw, Search } from 'lucide-react'
import toast from 'react-hot-toast'
import Header from '../../components/header/Header'
import { JOBS, JOB_STATS } from './mockData'
import JobDrawer from './JobDrawer'
import { StatusPill, StatCard, card, input, btnPrimary, btnGhost } from './bits'

function DiscoveryJobs() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [mode, setMode] = useState('all')
  const [target, setTarget] = useState('all')
  const [selected, setSelected] = useState(null)

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    return JOBS.filter((j) => {
      if (status !== 'all' && j.status !== status) return false
      if (mode !== 'all' && j.mode !== mode) return false
      if (target !== 'all' && j.target !== target) return false
      if (!term) return true
      return [j.name, j.id, j.scope, j.status].join(' ').toLowerCase().includes(term)
    })
  }, [q, status, mode, target])

  return (
    <div className="">
      <Header
        heading="Discovery Jobs"
        description="Monitor, manage and review AutoDiscovery execution."
        actions={
          <div className="flex gap-2">
            <button type="button" className={btnGhost} onClick={() => toast.success('Refreshed')}>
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
        <StatCard label="Total Discovery Jobs" value={JOB_STATS.total} active />
        <StatCard label="Running" value={JOB_STATS.running} />
        <StatCard label="Completed" value={JOB_STATS.completed} />
        <StatCard label="Failed" value={JOB_STATS.failed} />
        <StatCard label="Scheduled" value={JOB_STATS.scheduled} />
      </div>

      <div className={`${card} p-3 mb-4 flex flex-wrap gap-3 items-center`}>
        <div className="relative flex-1 min-w-[220px]">
          {/* <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 theme-text-tertiary" /> */}
          <input
            className={`${input} pl-9`}
            placeholder="Search by job name, job ID, target scope, or status..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <select className={`${input} w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All Statuses</option>
          <option>Completed</option>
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

      <div className={`${card} overflow-x-auto`}>
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b theme-border-primary text-left theme-text-secondary">
              <th className="px-4 py-3 font-medium">Job Name / ID</th>
              <th className="px-4 py-3 font-medium">Mode</th>
              <th className="px-4 py-3 font-medium">Target</th>
              <th className="px-4 py-3 font-medium">Target Scope</th>
              <th className="px-4 py-3 font-medium">Discovery Type</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Targets</th>
              <th className="px-4 py-3 font-medium">Discovered</th>
              <th className="px-4 py-3 font-medium">Start Time</th>
              <th className="px-4 py-3 font-medium">End Time</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((j) => (
              <tr
                key={j.id}
                className="border-b theme-border-primary last:border-0 hover:bg-gray-50 dark:hover:bg-gray-800/40 cursor-pointer"
                onClick={() => setSelected(j)}
              >
                <td className="px-4 py-3">
                  <p className="font-medium theme-text-primary">{j.name}</p>
                  <p className="text-[11px] theme-text-tertiary">{j.id}</p>
                </td>
                <td className="px-4 py-3 theme-text-secondary">{j.mode}</td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1.5 theme-text-secondary">
                    {j.target === 'CSV' ? (
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                    ) : (
                      <Network className="w-3.5 h-3.5" />
                    )}
                    {j.target}
                  </span>
                </td>
                <td className="px-4 py-3 theme-text-secondary max-w-[200px] truncate">{j.scope}</td>
                <td className="px-4 py-3 theme-text-secondary">{j.discoveryType}</td>
                <td className="px-4 py-3"><StatusPill status={j.status} /></td>
                <td className="px-4 py-3 theme-text-primary">{j.targets}</td>
                <td className="px-4 py-3 theme-text-primary">{j.discovered}</td>
                <td className="px-4 py-3 theme-text-secondary whitespace-nowrap">{j.startTime}</td>
                <td className="px-4 py-3 theme-text-secondary whitespace-nowrap">{j.endTime}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <JobDrawer job={selected} onClose={() => setSelected(null)} />
    </div>
  )
}

export default DiscoveryJobs
