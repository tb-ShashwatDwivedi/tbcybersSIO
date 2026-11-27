import React from 'react'
import { Eye, Trash2 } from 'lucide-react'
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

export const discoveryJobColumns = (onView, onDelete) => [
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
  {
    header: 'Actions',
    key: 'actions',
    width: 100,
    renderCell: ({ row }) => (
      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          className="p-1.5 rounded-md text-blue-600 hover:bg-blue-500/10"
          title="View details"
          onClick={(e) => {
            e.stopPropagation()
            onView?.(row)
          }}
        >
          <Eye className="w-4 h-4" />
        </button>
        <button
          type="button"
          className="p-1.5 rounded-md text-red-600 hover:bg-red-500/10"
          title="Delete job"
          onClick={(e) => {
            e.stopPropagation()
            onDelete?.(row)
          }}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    ),
  },
]