import * as dashboardRepo from '../repositories/dashboard.repository.js';
import { extractPaginatedRows } from '../lib/pagination.js';
import { formatAuditLogMessage } from '../lib/audit-log-message.js';
import { ValidationError } from '../lib/app-error.js';

export async function getDashboardKpis(tenantId) {
  const counts = await dashboardRepo.getTenantKpiCounts(tenantId);
  return {
    users: {
      active: counts.users_active,
      total: counts.users_total,
    },
    roles: counts.roles,
    permissions: counts.permissions,
    scopes: counts.scopes,
    policies: {
      active: counts.policies_active,
      total: counts.policies_total,
    },
    groups: counts.groups,
  };
}

function mapAuditRow(row) {
  const { total_count: _total, ...rest } = row;
  return {
    id: rest.id,
    tenantId: rest.tenant_id,
    eventType: rest.event_type,
    message: formatAuditLogMessage(rest),
    actorUserId: rest.actor_user_id,
    actorUsername: rest.actor_username,
    actorDisplayName: rest.actor_display_name,
    targetUserId: rest.target_user_id,
    targetRoleId: rest.target_role_id,
    targetPolicyId: rest.target_policy_id,
    productCode: rest.product_code,
    resourceCode: rest.resource_code,
    resourceInstanceId: rest.resource_instance_id,
    actionCode: rest.action_code,
    permissionKey: rest.permission_key,
    decision: rest.decision,
    reason: rest.reason,
    contextSnapshot: rest.context_snapshot,
    occurredAt: rest.occurred_at,
  };
}

export async function listDashboardAuditLogs(tenantId, filters) {
  if (filters.occurredFrom && filters.occurredTo) {
    const from = new Date(filters.occurredFrom);
    const to = new Date(filters.occurredTo);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      throw new ValidationError('occurredFrom and occurredTo must be valid dates');
    }
    if (from > to) {
      throw new ValidationError('occurredFrom must be before occurredTo');
    }
  }

  const rows = await dashboardRepo.listAuditLogsDetailed(tenantId, filters);
  const { items, total } = extractPaginatedRows(rows);
  return { items: items.map(mapAuditRow), total };
}
