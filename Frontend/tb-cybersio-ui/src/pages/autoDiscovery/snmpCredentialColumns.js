import React from 'react'
import { ExternalLink, Pencil, Trash2 } from 'lucide-react'
import { StatusPill } from './bits'

function formatVersion(row) {
  const v = String(row?.version || '').toLowerCase()
  if (v === 'v3') return 'SNMP v3'
  if (v === 'v1') return 'SNMP v1'
  if (v === 'v2c' || v === 'v2') return 'SNMP v2c'
  return row?.version || '—'
}

function formatIdentifier(row) {
  const v = String(row?.version || '').toLowerCase()
  if (v === 'v3') return row?.username || '—'
  return row?.community || row?.username || '—'
}

function formatDate(value) {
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

/** Columns mapped to GET /api/snmp/credentials item shape. */
export const snmpCredentialColumns = ({
  onView,
  onEdit,
  onDelete,
  canEdit = true,
  canDelete = true,
} = {}) => [
  {
    key: 'uuid',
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
    header: 'Credential Name',
    key: 'name',
    width: 180,
    renderCell: ({ row }) => (
      <button
        type="button"
        className="text-left font-medium text-blue-600 hover:underline"
        onClick={(e) => {
          e.stopPropagation()
          onView?.(row)
        }}
      >
        {row?.name || '—'}
      </button>
    ),
  },
  {
    header: 'Version',
    key: 'version',
    width: 110,
    renderCell: ({ row }) => formatVersion(row),
  },
  {
    header: 'Username / Community',
    key: 'username',
    width: 160,
    renderCell: ({ row }) => formatIdentifier(row),
  },
  {
    header: 'Security Level',
    key: 'security_level',
    width: 120,
    renderCell: ({ row }) => row?.security_level || '—',
  },
  {
    header: 'Auth Protocol',
    key: 'auth_protocol',
    width: 110,
    renderCell: ({ row }) => row?.auth_protocol || '—',
  },
  {
    header: 'Privacy Protocol',
    key: 'privacy_protocol',
    width: 120,
    renderCell: ({ row }) => row?.privacy_protocol || '—',
  },
  {
    header: 'Status',
    key: 'is_active',
    width: 110,
    renderCell: ({ row }) => (
      <StatusPill status={row?.is_active ? 'Enabled' : 'Disabled'} />
    ),
  },
  {
    header: 'Created At',
    key: 'inserted_at',
    width: 160,
    renderCell: ({ row }) => formatDate(row?.inserted_at || row?.updated_at),
  },
  ...(canEdit || canDelete
    ? [
        {
          header: 'Actions',
          key: 'actions',
          width: 100,
          renderCell: ({ row }) => (
            <div className="inline-flex items-center gap-1">
              {canEdit ? (
                <button
                  type="button"
                  className="p-1.5 rounded-md text-blue-600 hover:bg-blue-500/10"
                  title="Edit"
                  onClick={(e) => {
                    e.stopPropagation()
                    onEdit?.(row)
                  }}
                >
                  <Pencil className="w-4 h-4" />
                </button>
              ) : null}
              {canDelete ? (
                <button
                  type="button"
                  className="p-1.5 rounded-md text-red-600 hover:bg-red-500/10"
                  title="Delete"
                  onClick={(e) => {
                    e.stopPropagation()
                    onDelete?.(row)
                  }}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              ) : null}
            </div>
          ),
        },
      ]
    : []),
]
