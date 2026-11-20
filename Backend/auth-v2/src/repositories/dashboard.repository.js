import { query } from '../database/pool.js';
import { env } from '../config/env.js';
import { CYBERSIO_PRODUCT_CODE } from '../config/constants.js';
import { sqlUserHoldsSuperAdmin, SUPER_ADMIN_ROLE_NAME } from '../lib/super-admin-sql.js';

const SCHEMA = env.pgSchema;

export async function getTenantKpiCounts(tenantId) {
  const result = await query(
    `SELECT
       (SELECT COUNT(*)::int FROM ${SCHEMA}.users u
        WHERE u.tenant_id = $1 AND u.deleted_at IS NULL
          AND NOT ${sqlUserHoldsSuperAdmin('u.id', 'u.tenant_id')}) AS users_total,
       (SELECT COUNT(*)::int FROM ${SCHEMA}.users u
        WHERE u.tenant_id = $1 AND u.deleted_at IS NULL AND u.status = 'active'
          AND NOT ${sqlUserHoldsSuperAdmin('u.id', 'u.tenant_id')}) AS users_active,
       (SELECT COUNT(*)::int FROM ${SCHEMA}.roles
        WHERE tenant_id = $1 AND deleted_at IS NULL AND name <> '${SUPER_ADMIN_ROLE_NAME}') AS roles,
       (SELECT COUNT(*)::int FROM ${SCHEMA}.permissions p
        INNER JOIN ${SCHEMA}.products prod ON prod.id = p.product_id
        WHERE prod.code = $2 AND p.is_enabled = true) AS permissions,
       (SELECT COUNT(*)::int FROM ${SCHEMA}.authorization_scopes
        WHERE tenant_id = $1) AS scopes,
       (SELECT COUNT(*)::int FROM ${SCHEMA}.policies
        WHERE tenant_id = $1) AS policies_total,
       (SELECT COUNT(*)::int FROM ${SCHEMA}.policies
        WHERE tenant_id = $1 AND status = 'active') AS policies_active,
       (SELECT COUNT(*)::int FROM ${SCHEMA}.groups
        WHERE tenant_id = $1) AS groups`,
    [tenantId, CYBERSIO_PRODUCT_CODE]
  );
  return result.rows[0];
}

export async function listAuditLogsDetailed(tenantId, filters) {
  const {
    limit,
    offset,
    eventType,
    actorUserId,
    decision,
    occurredFrom,
    occurredTo,
  } = filters;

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
  if (decision) {
    params.push(decision);
    where += ` AND al.decision = $${params.length}`;
  }
  if (occurredFrom) {
    params.push(occurredFrom);
    where += ` AND al.occurred_at >= $${params.length}`;
  }
  if (occurredTo) {
    params.push(occurredTo);
    where += ` AND al.occurred_at <= $${params.length}`;
  }

  params.push(limit, offset);

  const result = await query(
    `SELECT al.id, al.tenant_id, al.event_type, al.actor_user_id, al.actor_ip,
            al.target_user_id, al.target_role_id, al.target_policy_id,
            al.product_code, al.resource_code, al.resource_instance_id, al.action_code,
            al.permission_key, al.decision, al.reason, al.context_snapshot, al.occurred_at,
            actor_u.username AS actor_username,
            actor_u.display_name AS actor_display_name,
            target_u.username AS target_user_username,
            target_u.display_name AS target_user_display_name,
            tr.name AS target_role_name,
            tp.name AS target_policy_name,
            COUNT(*) OVER()::int AS total_count
     FROM ${SCHEMA}.audit_logs al
     LEFT JOIN ${SCHEMA}.users actor_u ON actor_u.id = al.actor_user_id
     LEFT JOIN ${SCHEMA}.users target_u ON target_u.id = al.target_user_id
     LEFT JOIN ${SCHEMA}.roles tr ON tr.id = al.target_role_id
     LEFT JOIN ${SCHEMA}.policies tp ON tp.id = al.target_policy_id
     WHERE ${where}
     ORDER BY al.occurred_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return result.rows;
}
