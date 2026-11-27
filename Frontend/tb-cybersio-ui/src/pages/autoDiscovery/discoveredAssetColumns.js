import React from 'react'
import { StatusPill } from './bits'
import { formatJobDate, formatJobStatus } from './discoveryJobColumns'

function formatSyncStatusPill(syncStatus) {
  const key = String(syncStatus || '').trim().toLowerCase()
  if (key === 'synced' || key === 'sync_success') return 'Synced'
  if (key === 'sync_failed' || key === 'failed') return 'Sync Failed'
  if (key === 'syncing') return 'Syncing'
  if (key === 'not_synced' || key === 'pending_sync') return 'Pending Sync'
  if (!key) return '—'
  return formatJobStatus(syncStatus)
}

export function deviceRowId(row) {
  return row?.device_uuid || row?.node_uuid || row?.uuid || null
}

export const discoveredAssetColumns = () => [
  {
    header: 'IP Address',
    key: 'management_ip',
    width: 140,
    renderCell: ({ row }) => row?.management_ip || row?.ip || '—',
  },
  {
    header: 'Hostname',
    key: 'hostname',
    width: 180,
    renderCell: ({ row }) => row?.hostname || '—',
  },
  {
    header: 'Asset Type',
    key: 'category',
    width: 130,
    renderCell: ({ row }) => row?.category || row?.asset_type || '—',
  },
  {
    header: 'Manufacturer',
    key: 'vendor',
    width: 120,
    renderCell: ({ row }) => row?.vendor || row?.manufacturer || '—',
  },
  {
    header: 'Model',
    key: 'model',
    width: 120,
    renderCell: ({ row }) => row?.model || '—',
  },
  {
    header: 'OS Family',
    key: 'os_family',
    width: 120,
    renderCell: ({ row }) => row?.os_family || row?.os_name || '—',
  },
  {
    header: 'MAC Address',
    key: 'mac_address',
    width: 140,
    renderCell: ({ row }) => row?.mac_address || row?.mac || '—',
  },
  {
    header: 'Discovery Status',
    key: 'status',
    width: 130,
    renderCell: ({ row }) =>
      row?.status ? <StatusPill status={formatJobStatus(row.status)} /> : '—',
  },
  {
    header: 'Sync Status',
    key: 'sync_status',
    width: 130,
    renderCell: ({ row }) => {
      const label = formatSyncStatusPill(row?.sync_status)
      return label === '—' ? '—' : <StatusPill status={label} />
    },
  },
  {
    header: 'Last Discovered',
    key: 'discovered_at',
    width: 160,
    renderCell: ({ row }) =>
      formatJobDate(row?.discovered_at || row?.last_discovered_at || row?.updated_at),
  },
]

export function mapDeviceToAssetDrawer(row) {
  if (!row) return null
  return {
    id: deviceRowId(row),
    ip: row.management_ip || row.ip,
    hostname: row.hostname || '—',
    assetType: row.category || row.asset_type,
    manufacturer: row.vendor || row.manufacturer,
    model: row.model,
    osFamily: row.os_family || row.os_name,
    osVersion: row.os_version || row.firmware_version,
    mac: row.mac_address || row.mac,
    subnet: row.subnet || row.network,
    location: row.location || row.zone,
    discoveryStatus: formatJobStatus(row.status),
    syncStatus: formatSyncStatusPill(row.sync_status),
    lastDiscovered: formatJobDate(row.discovered_at || row.last_discovered_at),
    method: row.discovery_method || row.protocol,
    jobName: row.job_name || row.discovery_job_name,
    uptime: row.uptime || row.sys_uptime,
    ports: row.ports || row.open_ports,
    device_uuid: row.device_uuid || row.node_uuid || row.uuid,
  }
}