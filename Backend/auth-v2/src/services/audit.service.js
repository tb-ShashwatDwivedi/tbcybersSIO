import * as auditRepo from '../repositories/audit.repository.js';
import { extractPaginatedRows } from '../lib/pagination.js';
import { logger } from '../logger/logger.js';

export async function recordAudit(event, req = null) {
  try {
    await auditRepo.insertAuditLog({
      tenantId: event.tenantId,
      eventType: event.eventType,
      actorUserId: event.actorUserId ?? req?.user?.id ?? null,
      actorIp: req?.ip ?? event.actorIp ?? null,
      actorUserAgent: req?.headers?.['user-agent'] ?? null,
      targetUserId: event.targetUserId ?? null,
      targetRoleId: event.targetRoleId ?? null,
      targetPolicyId: event.targetPolicyId ?? null,
      productCode: event.productCode ?? null,
      resourceCode: event.resourceCode ?? null,
      resourceInstanceId: event.resourceInstanceId ?? null,
      actionCode: event.actionCode ?? null,
      permissionKey: event.permissionKey ?? null,
      decision: event.decision ?? null,
      policyMatchedId: event.policyMatchedId ?? null,
      reason: event.reason ?? null,
      contextSnapshot: event.contextSnapshot ?? null,
    });
  } catch (err) {
    logger.error('Failed to persist audit log', { error: err.message, eventType: event.eventType });
  }
}

export async function listAuditLogs(tenantId, filters) {
  const rows = await auditRepo.listAuditLogs(tenantId, filters);
  return extractPaginatedRows(rows);
}
