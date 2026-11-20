import toast from 'react-hot-toast';
import { api, getBackendAPI } from '@tb/cybersio-platform-shared';
import { API } from '../api/main';
import { AUDIT_LOG_V2_EXPORT_COLUMN_KEYS } from '../../pages/auditLogs/v2/auditLogsV2Columns';

function filenameFromDisposition(headers, fallback) {
  const contentDisposition = headers?.['content-disposition'];
  if (contentDisposition) {
    const match = contentDisposition.match(/filename="?([^"]+)"?/);
    if (match) return match[1];
  }
  return fallback;
}

export async function handleAuditLogsV2Export(searchQuery, columnKeys, options = {}) {
  const fromTable = (Array.isArray(columnKeys) ? columnKeys : [])
    .map((k) => String(k || '').trim())
    .filter(Boolean);
  const fields = fromTable.length ? fromTable : [...AUDIT_LOG_V2_EXPORT_COLUMN_KEYS];
  if (!fields.length) {
    toast.error('No columns selected for export.');
    return;
  }

  const params = {
    format: 'csv',
    columns: fields.join(','),
  };
  const search = typeof searchQuery === 'string' ? searchQuery.trim() : '';
  if (search) params.search = search;
  if (options.tenantId) params.tenantId = String(options.tenantId);
  if (options.limit) params.limit = options.limit;

  try {
    const backend = (await getBackendAPI()).replace(/\/$/, '');
    const response = await api.get(`${backend}${API.AUDIT_LOGS_V2_EXPORT}`, {
      params,
      responseType: 'blob',
      withCredentials: true,
    });

    const fileName = filenameFromDisposition(
      response.headers,
      'cybersio-audit-logs.csv',
    );
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    toast.success('Audit log export started.');
  } catch (error) {
    toast.error(
      error?.response?.data?.message || error?.message || 'Audit log export failed.',
    );
    throw error;
  }
}