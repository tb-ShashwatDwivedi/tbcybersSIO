import * as auditRepo from '../repositories/audit.repository.js';
import { extractPaginatedRows } from '../lib/pagination.js';
import { formatAuditLogMessage } from '../lib/audit-log-message.js';
import { AUDIT_EXPORT_MAX_ROWS } from '../lib/audit-export.js';
import { logger } from '../logger/logger.js';
import { resolveClientIp } from '../lib/client-ip.js';

/** Denormalize actor identity for exports when user row is deleted or list API skips joins. */
function mergeActorContext(event, req) {
  const base =
    event.contextSnapshot && typeof event.contextSnapshot === 'object'
      ? { ...event.contextSnapshot }
      : {};
  const user = req?.user;
  if (user?.username && base.actorUsername == null) base.actorUsername = user.username;
  if (user?.displayName && base.actorDisplayName == null) base.actorDisplayName = user.displayName;
  if (user?.email && base.actorEmail == null) base.actorEmail = user.email;
  return Object.keys(base).length > 0 ? base : null;
}

export async function recordAudit(event, req = null) {
  try {
    await auditRepo.insertAuditLog({
      tenantId: event.tenantId,
      eventType: event.eventType,
      actorUserId: event.actorUserId ?? req?.user?.id ?? null,
      actorIp: resolveClientIp(req) ?? event.actorIp ?? null,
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
      contextSnapshot: mergeActorContext(event, req),
    });
  } catch (err) {
    logger.error('Failed to persist audit log', { error: err.message, eventType: event.eventType });
  }
}

export async function listAuditLogs(tenantId, filters) {
  const rows = await auditRepo.listAuditLogs(tenantId, filters);
  const { items, total } = extractPaginatedRows(rows);
  return {
    items: items.map((row) => ({
      ...row,
      message: formatAuditLogMessage(row),
    })),
    total,
  };
}

export async function exportAuditLogs(tenantId, filters) {
  const { items, total } = await listAuditLogs(tenantId, {
    limit: AUDIT_EXPORT_MAX_ROWS,
    offset: 0,
    eventType: filters.eventType,
    actorUserId: filters.actorUserId,
  });
  return { items, truncated: total > items.length };
}
