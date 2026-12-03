import React from 'react'
import { Eye, RefreshCw } from 'lucide-react'
import { StatusPill } from './bits'
import { formatJobDate, formatJobStatus } from './discoveryJobColumns'

export function deviceNodeUuid(row) {
  return row?.device_uuid 
}

function formatLabel(value) {
  if (!value) return '—'
  return String(value)
    .split(/[-_]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
}

function syncStatusPill(status, syncingId, rowId) {
  const key = String(status || '').trim().toLowerCase()
  if (syncingId && rowId && syncingId === rowId) return 'Syncing'
  if (key === 'syncing') return 'Syncing'
  if (key === 'synced' || key === 'sync_success') return 'Synced'
  if (key === 'sync_failed' || key === 'failed') return 'Sync Failed'
  if (key === 'not_synced' || key === 'pending_sync') return 'Pending Sync'
  return null
}

export function SyncStatusCell({ row, syncingId, rowId = deviceNodeUuid }) {
  const id = rowId(row)
  const pill = syncStatusPill(row?.sync_status, syncingId, id)
  const isSyncing = pill === 'Syncing'

  if (isSyncing) {
    return (
      <div className="min-w-[7.5rem] space-y-1.5">
        <StatusPill status="Syncing" />
        <div
          className="h-1.5 w-full rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden"
          role="progressbar"
          aria-valuetext="Syncing"
        >
          <div className="h-full w-2/5 rounded-full bg-blue-600 animate-pulse" />
        </div>
      </div>
    )
  }

  if (pill) return <StatusPill status={pill} />
  return <span className="text-sm">{formatLabel(row?.sync_status)}</span>
}

function failedReasonText(row) {
  return (
    row?.reason ||
    row?.error_message ||
    row?.failure_reason ||
    row?.error ||
    '—'
  )
}

/** Failed tab: row is always a probe failure — do not show probe "reachable" as success. */
function failedOutcomeLabel(row) {
  const reason = String(failedReasonText(row))
  if (reason === '—') return 'Failed'
  if (/^unreachable/i.test(reason)) return 'Unreachable'
  return 'Failed'
}

function failedReachabilityLabel(row) {
  const probe = String(row?.status || '').trim().toLowerCase()
  if (probe === 'reachable') return 'Reachable'
  return 'Unreachable'
}

/** Failed targets from failed_devices[]. */
export const failedJobDeviceColumns = () => [
  {
    header: 'IP Address',
    key: 'ip',
    renderCell: ({ row }) => row?.ip || row?.management_ip || row?.target_ip || '—',
  },
  {
    header: 'Hostname',
    key: 'hostname',
    renderCell: ({ row }) => row?.hostname || '—',
  },
  {
    header: 'Reachability',
    key: 'reachability',
    renderCell: ({ row }) => (
      <StatusPill status={failedReachabilityLabel(row)} />
    ),
  },
  {
    header: 'Failure Reason',
    key: 'reason',
    renderCell: ({ row }) => (
      <span className="text-sm theme-text-primary break-words whitespace-pre-wrap max-w-md block">
        {failedReasonText(row)}
      </span>
    ),
  },
  {
    header: 'Phase',
    key: 'phase',
    renderCell: ({ row }) => formatLabel(row?.phase),
  },
  {
    header: 'Failed At',
    key: 'failed_at',
    renderCell: ({ row }) =>
      formatJobDate(row?.failed_at || row?.discovered_at || row?.inserted_at),
  },
]

/** Discovered / inventoried devices from data[]. */
export const discoveredJobDeviceColumns = ({
  onSync,
  onView,
  syncingId = null,
  canSync = true,
  canViewAssets = true,
} = {}) => {
  const showActions = canSync || canViewAssets
  const actionColumns = showActions
    ? [
        {
          header: 'Actions',
          key: 'actions',
          renderCell: ({ row }) => {
            const id = deviceNodeUuid(row)
            const isSyncing = id && syncingId === id
            return (
              <div className="inline-flex items-center gap-1">
                {canSync ? (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-md border theme-border-primary px-2 py-1 text-xs font-medium theme-text-primary hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
                    title="Sync device to inventory"
                    disabled={!id || isSyncing}
                    onClick={() => onSync?.(row)}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    Sync
                  </button>
                ) : null}
                {canViewAssets ? (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-md border theme-border-primary px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-500/10 disabled:opacity-50"
                    title="View device"
                    disabled={!id}
                    onClick={() => onView?.(row)}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View
                  </button>
                ) : null}
              </div>
            )
          },
        },
      ]
    : []

  return [
  {
    header: 'IP Address',
    key: 'management_ip',
    renderCell: ({ row }) => row?.management_ip || row?.ip || '—',
  },
  {
    header: 'Hostname',
    key: 'hostname',
    renderCell: ({ row }) => row?.hostname || '—',
  },
  {
    header: 'Category',
    key: 'category',
    renderCell: ({ row }) => row?.category || '—',
  },
  {
    header: 'Vendor',
    key: 'vendor',
    renderCell: ({ row }) => row?.vendor || '—',
  },
  {
    header: 'Model',
    key: 'model',
    renderCell: ({ row }) => row?.model || '—',
  },
  {
    header: 'Status',
    key: 'status',
    renderCell: ({ row }) =>
      row?.status ? <StatusPill status={formatJobStatus(row.status)} /> : '—',
  },
  {
    header: 'Sync Status',
    key: 'sync_status',
    renderCell: ({ row }) => <SyncStatusCell row={row} syncingId={syncingId} />,
  },
  {
    header: 'Discovered',
    key: 'discovered_at',
    renderCell: ({ row }) => formatJobDate(row?.discovered_at || row?.inserted_at),
  },
  ...actionColumns,
  ]
}