import * as dashboardService from '../services/dashboard.service.js';
import { sendSuccess, sendPaginatedSuccess, parsePagination } from '../lib/http-response.js';
import { getScopedTenantId } from '../lib/tenant-scope.js';

export async function kpis(req, res) {
  const data = await dashboardService.getDashboardKpis(getScopedTenantId(req));
  return sendSuccess(res, data);
}

export async function auditLogs(req, res) {
  const pagination = parsePagination(req.query);
  const { items, total } = await dashboardService.listDashboardAuditLogs(getScopedTenantId(req), {
    ...pagination,
    eventType: req.query.eventType,
    actorUserId: req.query.actorUserId,
    decision: req.query.decision,
    occurredFrom: req.query.occurredFrom,
    occurredTo: req.query.occurredTo,
  });
  return sendPaginatedSuccess(res, {
    items,
    total,
    page: pagination.page,
    limit: pagination.limit,
    searchQuery: req.query.search,
  });
}
