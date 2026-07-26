import {
  PauseCircle,
  PlayCircle,
  Trash2,
  Edit,
  Loader2,
  Download,
  CheckCircle,
  Clock,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import { formatCronScheduleDisplay } from '../../pages/reports/helper/scheduleHelpers';

const formatDateTime = (value, timezone = 'Asia/Kolkata') => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('en-IN', {
    timeZone: timezone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};

// Same columns and RBAC-gated actions as the SIEM Schedule Reports table.
export const scheduledReportsHeaderCells = (
  onToggleStatus,
  onDelete,
  onEdit,
  hasPermissions,
  toggleLoadingId,
) => [
  {
    key: 'report_name',
    header: 'Report Name',
    renderCell: (item) => {
      const reportName = item?.row?.report_name || item?.row?.name || item?.row?.service || '-';
      return reportName.toLowerCase() === 'tsc' ? 'SOC 2' : reportName;
    },
  },
  {
    key: 'cron_expression',
    header: 'Frequency',
    renderCell: (item) => {
      const cron = item?.row?.cron_expression;
      if (!cron) return '-';
      const label = formatCronScheduleDisplay(cron);
      return (
        <span title={cron} className="cursor-default">
          {label}
        </span>
      );
    },
  },
  {
    key: 'next_run_at',
    header: 'Next Run',
    renderCell: (item) =>
      formatDateTime(item?.row?.next_run_at, item?.row?.timezone || 'Asia/Kolkata'),
  },
  {
    key: 'last_status',
    header: 'Last Run Status',
    renderCell: (item) => {
      const status = String(item?.row?.last_status || '-').toLowerCase();
      const cls = status === 'emailed'
        ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
        : status === 'failed'
          ? 'bg-red-500/15 text-red-500 border-red-500/30'
          : 'bg-gray-500/15 theme-text-secondary border-gray-500/30';
      return (
        <span
          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${cls}`}
        >
          {status === '-' ? '-' : status}
        </span>
      );
    },
  },
  {
    key: 'created_by',
    header: 'Created By',
    renderCell: (item) => item?.row?.created_by || '-',
  },
  ...(hasPermissions ? [
    {
      key: 'actions',
      header: 'Actions',
      flex: 1,
      renderCell: (item) => {
        const status = String(item?.row?.status || '').toLowerCase();
        const isActive = status === 'active';
        const rowId = item?.row?.id;
        const isToggleLoading =
          toggleLoadingId != null && String(toggleLoadingId) === String(rowId);

        return (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isToggleLoading}
              onClick={() => onToggleStatus && onToggleStatus(item.row)}
              className="p-1 rounded text-blue-600 hover:text-blue-800 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors disabled:opacity-50 disabled:pointer-events-none"
              title={isActive ? 'Pause schedule' : 'Resume schedule'}
            >
              {isToggleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
              ) : isActive ? (
                <PauseCircle className="w-4 h-4" />
              ) : (
                <PlayCircle className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onDelete && onDelete(item.row)}
              className="p-1 rounded text-red-600 hover:text-red-800 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
              title="Delete schedule"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onEdit && onEdit(item.row)}
              className="p-1 rounded text-yellow-600 hover:text-yellow-800 hover:bg-yellow-50 dark:hover:bg-yellow-900/20 transition-colors"
              title="Edit schedule"
            >
              <Edit className="w-4 h-4" />
            </button>
          </div>
        );
      },
    },
  ] : []),
];

const historyStatusIcon = (status) => {
  switch (status) {
    case 'Completed':
      return <CheckCircle className="w-4 h-4 text-green-500" />;
    case 'Pending':
      return <Clock className="w-4 h-4 text-yellow-500" />;
    case 'Failed':
      return <XCircle className="w-4 h-4 text-red-500" />;
    default:
      return <AlertCircle className="w-4 h-4 text-gray-500" />;
  }
};

const historyStatusLabel = (status) => {
  switch (status) {
    case 'Completed':
      return 'Completed';
    case 'Pending':
      return 'Pending';
    case 'Failed':
      return 'Failed';
    default:
      return 'Unknown';
  }
};

// Same columns and RBAC-gated delete as the SIEM Report History table (SIEM only).
export const reportHistoryHeaderCells = (
  onDownload,
  onDelete,
  hasPermissions,
  loadingById,
) => [
  {
    key: 'service',
    header: 'Service',
    flex: 1,
    renderCell: (params) => {
      const service = params?.value || params?.row?.service || 'SIEM';
      return service.toLowerCase() === 'tsc' ? 'SOC 2' : service;
    },
  },
  {
    key: 'report_type',
    header: 'Report Type',
    flex: 1,
  },
  {
    key: 'status',
    header: 'Status',
    flex: 1,
    renderCell: (params) => {
      const status = params?.value || params?.row?.status || 'unknown';
      return (
        <div className="flex items-center gap-2">
          {historyStatusIcon(status)}
          <span
            className={`text-sm font-medium ${
              status === 'Completed'
                ? 'text-green-600'
                : status === 'Pending'
                  ? 'text-yellow-600'
                  : status === 'Failed'
                    ? 'text-red-600'
                    : 'text-gray-600'
            }`}
          >
            {historyStatusLabel(status)}
          </span>
        </div>
      );
    },
  },
  {
    key: 'actions',
    header: 'Actions',
    flex: 1,
    renderCell: (params) => {
      const row = params?.row || {};
      const status = row.status || 'unknown';
      const reportId = row.id || row._id;
      const isLoading = Boolean(loadingById?.[reportId]);
      const downloadDisabled = isLoading || status !== 'Completed';

      return (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onDownload && onDownload(reportId)}
            disabled={downloadDisabled}
            className="p-2 rounded-md bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-200 dark:hover:bg-blue-900/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="Download Report"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
            ) : (
              <Download className="w-4 h-4" />
            )}
          </button>
          {hasPermissions && (
            <button
              type="button"
              onClick={() => onDelete && onDelete(reportId)}
              disabled={isLoading}
              className="p-2 rounded-md bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 hover:bg-red-200 dark:hover:bg-red-900/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              title="Delete Report"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      );
    },
  },
];

export const exportAuditLogHeaderCells = () => [
  {
    header: 'User',
    key: 'user',
    width: 200,
    renderCell: ({ row }) => row?.user || '-',
  },
  {
    header: 'Action',
    key: 'action',
    width: 120,
    renderCell: ({ row }) => (
      <span className="text-cyan-600 dark:text-cyan-400">{row?.action || '-'}</span>
    ),
  },
  {
    header: 'Report',
    key: 'report',
    width: 220,
    renderCell: ({ row }) => row?.report || '-',
  },
  {
    header: 'When',
    key: 'at',
    width: 160,
    renderCell: ({ row }) => row?.at || '-',
  },
];
