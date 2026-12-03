import React from 'react'
import { Eye, RefreshCw } from 'lucide-react'
import { StatusPill } from './bits'
import { formatJobDate, formatJobStatus } from './discoveryJobColumns'
import { SyncStatusCell } from './jobDeviceColumns'

function displayValue(value) {
  if (value == null || value === '') return '—'
  return String(value).trim()
}

export function formatClassification(method) {
  const s = String(method || '').trim()
  if (!s) return '—'
  return s
    .split(/[-_]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ')
}

export function formatSyncStatusPill(syncStatus) {
  const key = String(syncStatus || '').trim().toLowerCase()
  if (key === 'synced' || key === 'sync_success') return 'Synced'
  if (key === 'sync_failed' || key === 'failed') return 'Sync Failed'
  if (key === 'syncing') return 'Syncing'
  if (key === 'not_synced' || key === 'pending_sync') return 'Not Synced'
  if (!key) return '—'
  return formatJobStatus(syncStatus)
}

export function deviceRowId(row) {
  return row?.device_uuid || row?.node_uuid || row?.uuid || null
}

export const discoveredAssetColumns = ({
  onView,
  onSync,
  syncingId,
  canSync = true,
  canViewAssets = true,
} = {}) => {
  const showRowActions = canSync || canViewAssets
  const actionColumn = showRowActions
    ? [
        {
          header: canSync && canViewAssets ? 'Actions' : canSync ? 'Sync' : 'View',
          key: 'actions',
          width: canSync && canViewAssets ? 150 : 88,
          renderCell: ({ row }) => {
            const id = deviceRowId(row)
            const isSyncing = id && syncingId === id
            return (
              <div className="inline-flex items-center gap-1">
                {canSync ? (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-md border theme-border-primary px-2 py-1 text-xs font-medium theme-text-primary hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
                    title="Sync device to inventory"
                    disabled={!id || isSyncing}
                    onClick={(e) => {
                      e.stopPropagation()
                      onSync?.(row)
                    }}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    Sync
                  </button>
                ) : null}
                {canViewAssets ? (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-md border theme-border-primary px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-500/10 disabled:opacity-50"
                    title="View device details"
                    disabled={!id}
                    onClick={(e) => {
                      e.stopPropagation()
                      onView?.(row)
                    }}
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
    width: 140,
    renderCell: ({ row }) => displayValue(row?.management_ip),
  },
  {
    header: 'Hostname',
    key: 'hostname',
    width: 160,
    renderCell: ({ row }) => displayValue(row?.hostname),
  },
  {
    header: 'Category',
    key: 'category',
    width: 120,
    renderCell: ({ row }) => displayValue(row?.category),
  },
  {
    header: 'Device Type',
    key: 'device_type',
    width: 120,
    renderCell: ({ row }) => displayValue(row?.device_type),
  },
  {
    header: 'Manufacturer',
    key: 'manufacturer',
    width: 130,
    renderCell: ({ row }) =>
      displayValue(row?.manufacturer || row?.vendor || row?.brand),
  },
  {
    header: 'Model',
    key: 'model',
    width: 110,
    renderCell: ({ row }) => displayValue(row?.model),
  },
  // {
  //   header: 'Operating System',
  //   key: 'operating_system',
  //   width: 140,
  //   renderCell: ({ row }) => displayValue(row?.operating_system),
  // },
  {
    header: 'MAC Address',
    key: 'mac_address',
    width: 140,
    renderCell: ({ row }) => displayValue(row?.mac_address),
  },
  {
    header: 'Status',
    key: 'status',
    width: 120,
    renderCell: ({ row }) => {
      const raw = row?.status
      if (!raw) return '—'
      const label = formatJobStatus(raw)
      return <StatusPill status={label} />
    },
  },
  {
    header: 'Sync Status',
    key: 'sync_status',
    width: 130,
    renderCell: ({ row }) => (
      <SyncStatusCell row={row} syncingId={syncingId} rowId={deviceRowId} />
    ),
  },
  {
    header: 'Classification',
    key: 'classification_method',
    width: 130,
    renderCell: ({ row }) => formatClassification(row?.classification_method),
  },
  {
    header: 'Last Seen',
    key: 'last_seen_at',
    width: 160,
    renderCell: ({ row }) => formatJobDate(row?.last_seen_at),
  },
  ...actionColumn,
  ]
}

export function mapDeviceToAssetDrawer(row) {
  if (!row) return null
  return {
    id: deviceRowId(row),
    ip: displayValue(row.management_ip) === '—' ? null : row.management_ip,
    hostname: displayValue(row.hostname),
    assetType: displayValue(row.category),
    deviceType: displayValue(row.device_type),
    manufacturer: displayValue(row.manufacturer || row.vendor || row.brand),
    model: displayValue(row.model),
    osFamily: displayValue(row.operating_system),
    osVersion: displayValue(row.os_version || row.firmware_version),
    mac: displayValue(row.mac_address),
    subnet: row.subnet,
    location: displayValue(row.sys_location),
    discoveryStatus: formatJobStatus(row.status),
    syncStatus: formatSyncStatusPill(row.sync_status),
    lastDiscovered: formatJobDate(row.last_seen_at || row.first_seen_at),
    method: formatClassification(row.classification_method),
    jobName: row.job_name || row.job_uuid,
    uptime: row.uptime_formatted || row.uptime,
    ports: row.interface_count,
    snmpVersion: displayValue(row.snmp_version),
    vlanSyncStatus: row.vlan_sync_status,
    device_uuid: row.device_uuid || row.node_uuid || row.uuid,
  }
}