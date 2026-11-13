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
  let where = `al.tenant_id = $1`;

  if (eventType) {
    params.push(eventType);
    where += ` AND al.event_type = $${params.length}`;
  }
  if (actorUserId) {
    params.push(actorUserId);
    where += ` AND al.actor_user_id = $${params.length}`;
  }

  params.push(limit, offset);

  const result = await query(
    `SELECT al.id, al.tenant_id, al.event_type, al.actor_user_id, al.actor_ip,
            al.product_code, al.resource_code, al.resource_instance_id, al.action_code,
            al.permission_key, al.decision, al.reason, al.context_snapshot, al.occurred_at,
            actor_u.username AS actor_username,
            actor_u.display_name AS actor_display_name,
            COUNT(*) OVER()::int AS total_count
     FROM ${SCHEMA}.audit_logs al
     LEFT JOIN ${SCHEMA}.users actor_u
       ON actor_u.id = al.actor_user_id AND actor_u.tenant_id = al.tenant_id
     WHERE ${where}
     ORDER BY al.occurred_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return result.rows;
}
