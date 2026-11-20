import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

export const SUPER_ADMIN_ROLE_NAME = 'SUPER_ADMIN';

/** Intent: list/count SQL must omit SUPER_ADMIN holders without a second query. */
export function sqlUserHoldsSuperAdmin(userIdSql, tenantIdSql) {
  return `EXISTS (
    SELECT 1
    FROM ${SCHEMA}.user_roles hidden_sa_ur
    INNER JOIN ${SCHEMA}.roles hidden_sa_r ON hidden_sa_r.id = hidden_sa_ur.role_id
    WHERE hidden_sa_ur.user_id = ${userIdSql}
      AND hidden_sa_r.tenant_id = ${tenantIdSql}
      AND hidden_sa_r.name = '${SUPER_ADMIN_ROLE_NAME}'
      AND hidden_sa_r.deleted_at IS NULL
  )`;
}
