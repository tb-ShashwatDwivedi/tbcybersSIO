import React from 'react'
import { CheckCircle2, Clock, XCircle, Circle, Ban } from 'lucide-react'

export const card = 'rounded-xl border theme-border-primary theme-bg-secondary'
export const label = 'block text-xs font-medium theme-text-secondary mb-1.5'
export const hint = 'text-[11px] theme-text-tertiary mt-1'
export const input =
  'w-full rounded-lg border theme-border-primary theme-bg-primary theme-text-primary px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500'
export const btnPrimary =
  'inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2'
export const btnGhost =
  'inline-flex items-center gap-2 rounded-lg border theme-border-primary theme-bg-primary theme-text-primary text-sm font-medium px-4 py-2 hover:bg-gray-50 dark:hover:bg-gray-800'

export function Segmented({ value, onChange, options }) {
  return (
    <div className="inline-flex rounded-lg border theme-border-primary p-0.5 theme-bg-primary">
      {options.map((opt) => {
        const active = value === opt.value
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
              active
                ? 'bg-blue-600 text-white'
                : 'theme-text-secondary hover:theme-text-primary'
            }`}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}

const STATUS = {
  Completed: { cls: 'text-emerald-600', Icon: CheckCircle2 },
  Discovered: { cls: 'text-emerald-600', Icon: Circle },
  Inventoried: { cls: 'text-emerald-600', Icon: CheckCircle2 },
  Synced: { cls: 'text-emerald-600', Icon: CheckCircle2 },
  Syncing: { cls: 'text-blue-600', Icon: Clock },
  Scheduled: { cls: 'text-amber-600', Icon: Clock },
  Idle: { cls: 'text-gray-500', Icon: Circle },
  Queued: { cls: 'text-amber-600', Icon: Clock },
  Paused: { cls: 'text-amber-600', Icon: Clock },
  Cancelled: { cls: 'text-gray-500', Icon: Ban },
  'Pending Sync': { cls: 'text-amber-600', Icon: Clock },
  'Not Synced': { cls: 'text-amber-600', Icon: Clock },
  Running: { cls: 'text-blue-600', Icon: Clock },
  Failed: { cls: 'text-red-600', Icon: XCircle },
  Partial: { cls: 'text-amber-600', Icon: Clock },
  Unreachable: { cls: 'text-red-600', Icon: XCircle },
  Reachable: { cls: 'text-emerald-600', Icon: CheckCircle2 },
  'Sync Failed': { cls: 'text-red-600', Icon: Ban },
  Enabled: { cls: 'text-emerald-600', Icon: CheckCircle2 },
  Disabled: { cls: 'text-gray-500', Icon: Ban },
}

export function StatusPill({ status }) {
  const conf = STATUS[status] || { cls: 'theme-text-secondary', Icon: Circle }
  const Icon = conf.Icon
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${conf.cls}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {status}
    </span>
  )
}

export function StatCard({ label: title, value, sub, active }) {
  return (
    <div
      className={`${card} p-4 ${active ? 'border-blue-500 ring-1 ring-blue-500/30' : ''}`}
    >
      <p className="text-xs theme-text-secondary">{title}</p>
      <p className="text-2xl font-semibold theme-text-primary mt-1">{value}</p>
      {sub ? <p className="text-[11px] theme-text-tertiary mt-1">{sub}</p> : null}
    </div>
  )
}

export function Kv({ label: k, value }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b theme-border-primary last:border-0">
      <span className="text-sm theme-text-secondary shrink-0">{k}</span>
      <span className="text-sm theme-text-primary text-right break-all">{value ?? '—'}</span>
    </div>
  )
}
