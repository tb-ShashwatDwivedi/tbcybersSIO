import { ExternalLink } from 'lucide-react';
import { formatFieldLabel } from './fieldLabels';
import { formatIstDateTime } from './formatIst';

export function createSecurityEventHeaderCells(onIdClick) {
  return [
    {
      key: 'id',
      header: '',
      width: 60,
      renderCell: (params) => {
        const id = params.row?.id || params.row?._source?.id;
        return (
          <button
            type="button"
            className="flex items-center justify-center theme-text-secondary hover:text-sky-400 transition-colors"
            title={`View details for ID: ${id || 'N/A'}`}
            onClick={(e) => {
              e.stopPropagation();
              onIdClick?.(params.row);
            }}
          >
            <ExternalLink className="w-4 h-4" />
          </button>
        );
      },
    },
    {
      key: 'timestamp',
      header: formatFieldLabel('timestamp'),
      flex: 1,
      renderCell: (params) => {
        const timestamp =
          params.row?.timestamp ||
          params.row?.['@timestamp'] ||
          params.row?._source?.timestamp ||
          params.row?._source?.['@timestamp'] ||
          params.row?.fields?.timestamp?.[0];
        return (
          <div className="text-sm theme-text-secondary tabular-nums whitespace-nowrap">
            {formatIstDateTime(timestamp)}
          </div>
        );
      },
    },
    {
      key: 'agent.name',
      header: formatFieldLabel('agent.name'),
      flex: 1,
      renderCell: (params) => {
        const agentName = params.row?.agent?.name || params.row?._source?.agent?.name || '-';
        return <div className="text-sm theme-text-primary">{agentName}</div>;
      },
    },
    {
      key: 'rule.description',
      header: formatFieldLabel('rule.description'),
      flex: 1,
      renderCell: (params) => {
        const description =
          params.row?.rule?.description || params.row?._source?.rule?.description || '-';
        return <div className="text-sm theme-text-primary line-clamp-2">{description}</div>;
      },
    },
    {
      key: 'rule.level',
      header: formatFieldLabel('rule.level'),
      flex: 1,
      renderCell: (params) => {
        const level = params.row?.rule?.level ?? params.row?._source?.rule?.level ?? '-';
        return <div className="text-sm theme-text-primary tabular-nums">{level}</div>;
      },
    },
    {
      key: 'rule.id',
      header: formatFieldLabel('rule.id'),
      flex: 1,
      renderCell: (params) => {
        const ruleId = params.row?.rule?.id || params.row?._source?.rule?.id || '-';
        return <div className="text-sm theme-text-secondary tabular-nums">{ruleId}</div>;
      },
    },
  ];
}
