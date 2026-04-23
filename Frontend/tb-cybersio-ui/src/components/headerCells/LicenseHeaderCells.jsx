import { Edit, Trash2 } from 'lucide-react'

const formatDate = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (isNaN(date)) return value;
  try {
    return new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(date);
  } catch (e) {
    return value;
  }
};

export const licenseHeaderCells = (onEdit, onDelete) => [
  {
    header: 'Product',
    key: 'product_name',
    width: 160,
    renderCell: ({ row }) => row?.product_name || '-',
  },
  {
    header: 'License Key',
    key: 'license_key',
    width: 220,
    renderCell: ({ row }) => row?.license_key || '-',
  },
  {
    header: 'Status',
    key: 'status',
    width: 120,
    renderCell: ({ row }) => row?.status || '-',
  },
  {
    header: 'Start Date',
    key: 'start_date',
    width: 180,
    renderCell: ({ row }) => formatDate(row?.start_date),
  },
  {
    header: 'End Date',
    key: 'end_date',
    width: 180,
    renderCell: ({ row }) => formatDate(row?.end_date),
  },
  {
    header: 'Support Start',
    key: 'support_start_date',
    width: 180,
    renderCell: ({ row }) => formatDate(row?.support_start_date),
  },
  {
    header: 'Support End',
    key: 'support_end_date',
    width: 180,
    renderCell: ({ row }) => formatDate(row?.support_end_date),
  },
  {
    header: 'EPS',
    key: 'eps_value',
    width: 100,
    renderCell: ({ row }) => row?.eps_value ?? 0,
  },
  {
    header: 'Storage (GB)',
    key: 'storage_value',
    width: 120,
    renderCell: ({ row }) => row?.storage_value ?? '-',
  },
  {
    key: 'actions',
    header: 'Actions',
    width: 180,
    renderCell: ({ row }) => (
      <div className="inline-flex items-center gap-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onEdit?.(row)
          }}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-blue-600 dark:text-blue-400 border border-blue-500/40 bg-blue-500/5 hover:bg-blue-500/15 transition-colors"
          title="Edit license"
        >
          <Edit className="w-3.5 h-3.5" />
          Edit
        </button>
        {/* <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onDelete?.(row)
          }}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-red-600 dark:text-red-400 border border-red-500/40 bg-red-500/5 hover:bg-red-500/15 transition-colors"
          title="Delete license"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Delete
        </button> */}
      </div>
    ),
  },
]

