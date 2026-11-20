/** Column keys sent to GET /v2/api/audit-logs/export — UI headers match CSV field names. */
export const AUDIT_LOG_V2_EXPORT_COLUMN_KEYS = [
  'occurred_at',
  'actor_username',
  'resource_code',
  'actor_ip',
  'message',
];

const formatIP = (ip) => {
  if (!ip) return '—';
  return ip.startsWith('::ffff:') ? ip.replace('::ffff:', '') : ip;
};

const formatWhen = (iso) => {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
};

export function auditLogsV2TableColumns() {
  return [
    {
      header: 'Occurred at',
      key: 'occurred_at',
      width: 160,
      renderCell: ({ row }) => formatWhen(row?.occurred_at),
    },
    {
      header: 'Actor Username',
      key: 'actor_username',
      width: 140,
      renderCell: ({ row }) =>
        row?.actor_username || row?.actor_display_name || '—',
    },
    
    {
      header: 'Resource',
      key: 'resource_code',
      width: 120,
      renderCell: ({ row }) => row?.resource_code || '—',
    },
    {
      header: 'Actor IP',
      key: 'actor_ip',
      width: 140,
      renderCell: ({ row }) => formatIP(row?.actor_ip),
    },
    {
      header: 'Message',
      key: 'message',
      width: 280,
      renderCell: ({ row }) => row?.message || row?.reason || '—',
    },
  ];
}