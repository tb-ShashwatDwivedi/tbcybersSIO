import React from 'react'
import { ExternalLink } from 'lucide-react'
import { StatusPill } from './bits'

export function formatJobDate(value) {
  if (!value) return '—'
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

export const discoveryJobColumns = (onView) => [
  {
    key: 'job_uuid',
    header: '',
    width: 56,
    renderCell: ({ row }) => (
      <button
        type="button"
        className="flex items-center justify-center p-1 rounded hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
        title="View details"
        onClick={(e) => {
          e.stopPropagation()
          onView?.(row)
        }}
      >
        <ExternalLink className="w-4 h-4" />
      </button>
    ),
  },
  {
    header: 'Job Name',
    key: 'name',
    renderCell: ({ row }) => row?.name || '—',
  },
  {
    header: 'Mode',
    key: 'mode',
    renderCell: ({ row }) => row?.mode || '—',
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
    header: 'End Time',
    key: 'updated_at',
    width: 160,
    renderCell: ({ row }) => jobEndTime(row),
  },
]