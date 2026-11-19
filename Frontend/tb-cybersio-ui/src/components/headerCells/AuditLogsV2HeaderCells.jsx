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

/** v2 IAM audit log columns — same layout as legacy table, mapped to auth-v2 fields. */
export const auditLogsV2HeaderCells = () => [
  {
    header: 'Timestamp',
    key: 'occurred_at',
    width: 160,
    renderCell: ({ row }) => formatWhen(row?.occurred_at),
  },
  {
    header: 'Username',
    key: 'actor_username',
    width: 140,
    renderCell: ({ row }) =>
      row?.actor_display_name || row?.actor_username || '—',
  },
  {
    header: 'Service',
    key: 'resource_code',
    width: 120,
    renderCell: ({ row }) => row?.product_name || row?.resource_code || '—',
  },
  {
    header: 'Device IP',
    key: 'actor_ip',
    width: 140,
    renderCell: ({ row }) => formatIP(row?.actor_ip),
  },
  {
    header: 'Summary',
    key: 'message',
    width: 280,
    renderCell: ({ row }) => {
      const summary = row?.message || row?.reason || '—';
      return (
        <span className="inline-block px-2 py-1 rounded text-sm" title={summary}>
          {summary}
        </span>
      );
    },
  },
];