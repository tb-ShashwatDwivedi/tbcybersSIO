import React from 'react'
import { Eye, Pause, Play, Trash2 } from 'lucide-react'
import { StatusPill } from './bits'

export function isScheduledDiscoveryJob(row) {
  return String(row?.mode || '').toLowerCase() === 'scheduled'
}

const actionIcon = 'w-4 h-4 shrink-0'
const actionBtn =
  'inline-flex h-7 w-7 items-center justify-center rounded-md shrink-0 disabled:opacity-50 disabled:cursor-not-allowed'

function formatJobMode(mode) {
  const key = String(mode || '').toLowerCase()
  if (key === 'scheduled') return 'Scheduled'
  if (key === 'manual') return 'Manual'
  if (!key) return '—'
  return key.charAt(0).toUpperCase() + key.slice(1)
}

export function formatJobDate(value) {
  if (!value) return 'N/A'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${dd}/${mm}/${yyyy}, ${hh}:${min}`
}

export function formatJobStatus(status) {
  const s = String(status || '').trim()
  if (!s) return '—'
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
}



function jobEndTime(row) {
  const statusRaw = String(row?.status || '').toLowerCase()
  const terminal = ['completed', 'failed', 'partial'].includes(statusRaw)
  return terminal ? formatJobDate(row?.updated_at) : '—'
}

export const discoveryJobColumns = ({
  onView,
  onDelete,
  onToggleSchedule,
  togglingScheduleId,
  canDelete = true,
  canToggleSchedule = true,
} = {}) => [
  {
    header: 'Job Name',
    key: 'name',
    renderCell: ({ row }) => row?.name || '—',
  },
  {
    header: 'Mode',
    key: 'mode',
    renderCell: ({ row }) => formatJobMode(row?.mode),
  },
  {
    header: 'Total Targets',
    key: 'total_targets',
    renderCell: ({ row }) => row?.total_targets ?? 0,
  },
  {
    header: 'Discovered Targets',
    key: 'discovered_count',
    renderCell: ({ row }) => row?.discovered_count ?? 0,
  },
  {
    header: 'Failed Targets',
    key: 'failed_count',
    renderCell: ({ row }) => row?.failed_count ?? 0,
  },
  {
    header: 'Status',
    key: 'status',
    width: 120,
    renderCell: ({ row }) => <StatusPill status={formatJobStatus(row?.status)} />,
  },
 
  {
    header: 'Start Time',
    key: 'last_run_at',
    width: 160,
    renderCell: ({ row }) => formatJobDate(row?.last_run_at || row?.inserted_at),
  },
  {
    header: 'Next Run',
    key: 'next_run_at',
    width: 160,
    renderCell: ({ row }) => formatJobDate(row?.next_run_at),
  },
  {
    header: 'End Time',
    key: 'updated_at',
    width: 160,
    renderCell: ({ row }) => jobEndTime(row),
  },
  {
    header: 'Actions',
    key: 'actions',
    width: 116,
    renderCell: ({ row }) => {
      const id = row?.job_uuid
      const scheduled = isScheduledDiscoveryJob(row)
      const enabled = row?.is_enabled !== false
      const toggling = id && togglingScheduleId === id
      return (
        <div className="inline-flex items-center gap-0.5">
          {scheduled && canToggleSchedule ? (
            <button
              type="button"
              className={`${actionBtn} ${
                enabled
                  ? 'text-amber-600 hover:bg-amber-500/10'
                  : 'text-emerald-600 hover:bg-emerald-500/10'
              }`}
              title={enabled ? 'Pause schedule' : 'Resume schedule'}
              aria-label={enabled ? 'Pause schedule' : 'Resume schedule'}
              disabled={!id || toggling}
              onClick={(e) => {
                e.stopPropagation()
                onToggleSchedule?.(row)
              }}
            >
              {enabled ? (
                <Pause className={`${actionIcon} ${toggling ? 'animate-pulse' : ''}`} strokeWidth={2} />
              ) : (
                <Play className={`${actionIcon} ${toggling ? 'animate-pulse' : ''}`} strokeWidth={2} />
              )}
            </button>
          ) : (
            <span className={actionBtn} aria-hidden />
          )}
          <button
            type="button"
            className={`${actionBtn} text-blue-600 hover:bg-blue-500/10`}
            title="View details"
            onClick={(e) => {
              e.stopPropagation()
              onView?.(row)
            }}
          >
            <Eye className={actionIcon} strokeWidth={2} />
          </button>
          {canDelete ? (
            <button
              type="button"
              className={`${actionBtn} text-red-600 hover:bg-red-500/10`}
              title="Delete job"
              onClick={(e) => {
                e.stopPropagation()
                onDelete?.(row)
              }}
            >
              <Trash2 className={actionIcon} strokeWidth={2} />
            </button>
          ) : null}
        </div>
      )
    },
  },
]