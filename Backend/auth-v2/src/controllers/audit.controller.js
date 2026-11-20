import * as auditService from '../services/audit.service.js';
import { sendPaginatedSuccess, parsePagination } from '../lib/http-response.js';
import { getScopedTenantId } from '../lib/tenant-scope.js';
import { ValidationError } from '../lib/app-error.js';
import { resolveExportColumns, toAuditCsv, toAuditPdf } from '../lib/audit-export.js';

export async function list(req, res) {
  const pagination = parsePagination(req.query);
  const { items, total } = await auditService.listAuditLogs(getScopedTenantId(req), {
    ...pagination,
    eventType: req.query.eventType,
    actorUserId: req.query.actorUserId,
  });
  return sendPaginatedSuccess(res, {
    items,
    total,
    page: pagination.page,
    limit: pagination.limit,
    searchQuery: req.query.search,
  });
}

export async function exportLogs(req, res) {
  const format = String(req.query.format || '').toLowerCase();
  if (format !== 'csv' && format !== 'pdf') {
    throw new ValidationError('format must be csv or pdf');
  }
  const columns = resolveExportColumns(req.query.columns);
  const { items, truncated } = await auditService.exportAuditLogs(getScopedTenantId(req), {
    eventType: req.query.eventType,
    actorUserId: req.query.actorUserId,
  });
  const filename = `audit-logs-${new Date().toISOString().slice(0, 10)}.${format}`;
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Export-Truncated');
  if (truncated) res.setHeader('X-Export-Truncated', 'true');
  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    return res.send(toAuditCsv(columns, items));
  }
  res.setHeader('Content-Type', 'application/pdf');
  return res.send(toAuditPdf(columns, items));
}
