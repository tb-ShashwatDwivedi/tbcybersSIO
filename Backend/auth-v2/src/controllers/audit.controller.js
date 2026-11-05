import * as auditService from '../services/audit.service.js';
import { sendPaginatedSuccess, parsePagination } from '../lib/http-response.js';
import { getScopedTenantId } from '../lib/tenant-scope.js';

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
