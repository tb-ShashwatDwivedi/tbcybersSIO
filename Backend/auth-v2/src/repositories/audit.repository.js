import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

export async function insertAuditLog({
  tenantId,
  eventType,
  actorUserId = null,
  actorIp = null,
  actorUserAgent = null,
  targetUserId = null,
  targetRoleId = null,
  targetPolicyId = null,
  productCode = null,
  resourceCode = null,
  resourceInstanceId = null,
  actionCode = null,
  permissionKey = null,
  decision = null,
  policyMatchedId = null,
  reason = null,
  contextSnapshot = null,
}) {
  await query(
    `INSERT INTO ${SCHEMA}.audit_logs (
      tenant_id, event_type, actor_user_id, actor_ip, actor_user_agent,
      target_user_id, target_role_id, target_policy_id,
      product_code, resource_code, resource_instance_id, action_code,
      permission_key, decision, policy_matched_id, reason, context_snapshot
    ) VALUES (
      $1, $2, $3, $4, $5,
      $6, $7, $8,
      $9, $10, $11, $12,
      $13, $14, $15, $16, $17::jsonb
    )`,
    [
      tenantId,
      eventType,
      actorUserId,
      actorIp,
      actorUserAgent,
      targetUserId,
      targetRoleId,
      targetPolicyId,
      productCode,
      resourceCode,
      resourceInstanceId,
      actionCode,
      permissionKey,
      decision,
      policyMatchedId,
      reason,
      contextSnapshot ? JSON.stringify(contextSnapshot) : null,
    ],
    { isWrite: true }
  );
}

export async function listAuditLogs(tenantId, { limit, offset, eventType, actorUserId }) {
  const params = [tenantId];
  let where = `tenant_id = $1`;

  if (eventType) {
    params.push(eventType);
    where += ` AND event_type = $${params.length}`;
  }
  if (actorUserId) {
    params.push(actorUserId);
    where += ` AND actor_user_id = $${params.length}`;
  }

  params.push(limit, offset);

  const result = await query(
    `SELECT id, tenant_id, event_type, actor_user_id, actor_ip,
            product_code, resource_code, resource_instance_id, action_code,
            permission_key, decision, reason, occurred_at,
            COUNT(*) OVER()::int AS total_count
     FROM ${SCHEMA}.audit_logs
     WHERE ${where}
     ORDER BY occurred_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return result.rows;
}
