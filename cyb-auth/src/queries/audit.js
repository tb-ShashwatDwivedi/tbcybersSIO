module.exports = {
  INSERT: `
    INSERT INTO audit_logs (
      tenant_id, event_type, actor_user_id, actor_ip, actor_user_agent,
      target_user_id, target_role_id, product_code, resource_code,
      action_code, permission_key, decision, reason, context_snapshot
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
    RETURNING *
  `,
};
