import React from 'react'
import { StatusPill } from './bits'
import { formatJobDate, formatJobStatus } from './discoveryJobColumns'

/** Columns for GET /jobs/:id/devices → data[] & failed_devices[]. */
export const jobDeviceColumns = () => [
  {
    header: 'IP Address',
    key: 'ip',
    width: 130,
    renderCell: ({ row }) => row?.ip || '—',
  },
  {
    header: 'Hostname',
    key: 'hostname',
    width: 160,
    renderCell: ({ row }) => row?.hostname || '—',
  },
  {
    header: 'Probe Status',
    key: 'status',
    width: 120,
    renderCell: ({ row }) =>
      row?.status ? <StatusPill status={formatJobStatus(row.status)} /> : '—',
  },
  {
    header: 'Reason',
    key: 'reason',
    width: 280,
    renderCell: ({ row }) => (
      <span className="text-sm theme-text-secondary break-words">
        {row?.reason || row?.error_message || '—'}
      </span>
    ),
  },
  {
    header: 'Phase',
    key: 'phase',
    width: 120,
    renderCell: ({ row }) => row?.phase || '—',
  },
  {
    header: 'Time',
    key: 'failed_at',
    width: 150,
    renderCell: ({ row }) =>
      formatJobDate(row?.failed_at || row?.discovered_at || row?.inserted_at),
  },
]