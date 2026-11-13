/**
 * Human-readable one-line summary for dashboard activity feed.
 */
export function formatAuditLogMessage(row) {
  const snapshot = row.context_snapshot;
  const snapshotActor =
    snapshot && typeof snapshot === 'object'
      ? snapshot.actorDisplayName || snapshot.actorUsername
      : null;
  const actor = row.actor_display_name || row.actor_username || snapshotActor || 'System';
  const targetUser = row.target_user_display_name || row.target_user_username;
  const targetRole = row.target_role_name;
  const policyName = row.target_policy_name;
  const resource = row.resource_code;
  const action = row.action_code;
  const reason = row.reason;

  switch (row.event_type) {
    case 'AUTHENTICATION_SUCCESS':
      return `${actor} signed in`;
    case 'AUTHENTICATION_FAILURE':
      return reason ? `Sign-in failed (${reason})` : 'Sign-in failed';
    case 'AUTHENTICATION_MFA_REQUIRED':
      return `${actor} MFA challenge required`;
    case 'AUTHENTICATION_MFA_SUCCESS':
      return `${actor} passed MFA`;
    case 'AUTHENTICATION_MFA_FAILURE':
      return `${actor} failed MFA`;
    case 'OTP_REQUESTED':
      return `${actor} requested email login code`;
    case 'SESSION_REVOKED':
      return `${actor} signed out`;
    case 'TOKEN_REFRESHED':
      return `${actor} refreshed session token`;
    case 'USER_CREATED':
      return targetUser ? `${actor} created user ${targetUser}` : `${actor} created a user`;
    case 'USER_UPDATED':
      return targetUser ? `${actor} updated user ${targetUser}` : `${actor} updated a user`;
    case 'USER_STATUS_CHANGED':
      return targetUser ? `${actor} changed status for ${targetUser}` : `${actor} changed a user status`;
    case 'USER_DELETED':
      return targetUser ? `${actor} deleted user ${targetUser}` : `${actor} deleted a user`;
    case 'ROLE_CREATED':
      return targetRole ? `${actor} created role ${targetRole}` : `${actor} created a role`;
    case 'ROLE_UPDATED':
      return targetRole ? `${actor} updated role ${targetRole}` : `${actor} updated a role`;
    case 'ROLE_DELETED':
      return targetRole ? `${actor} deleted role ${targetRole}` : `${actor} deleted a role`;
    case 'ROLE_PERMISSION_ASSIGNED':
      return targetRole ? `${actor} updated permissions on role ${targetRole}` : `${actor} updated role permissions`;
    case 'ROLE_PERMISSION_REMOVED':
      return targetRole ? `${actor} removed permissions from role ${targetRole}` : `${actor} removed role permissions`;
    case 'POLICY_CREATED':
      return policyName ? `${actor} created policy ${policyName}` : `${actor} created a policy`;
    case 'POLICY_UPDATED':
      return policyName ? `${actor} updated policy ${policyName}` : `${actor} updated a policy`;
    case 'POLICY_DELETED':
      return policyName ? `${actor} deleted policy ${policyName}` : `${actor} disabled or deleted a policy`;
    case 'SCOPE_CREATED':
      return `${actor} created an authorization scope`;
    case 'SCOPE_UPDATED':
      return `${actor} updated an authorization scope`;
    case 'TENANT_CREATED':
      return `${actor} created a tenant`;
    case 'TENANT_UPDATED':
      return `${actor} updated a tenant`;
    case 'TENANT_DELETED':
      return `${actor} deleted a tenant`;
    case 'LDAP_PROVIDER_CREATED':
      return reason || `${actor} created an LDAP provider`;
    case 'LDAP_PROVIDER_UPDATED':
      return reason || `${actor} updated an LDAP provider`;
    case 'LDAP_PROVIDER_DELETED':
      return reason || `${actor} deleted an LDAP provider`;
    case 'LDAP_PROVIDER_SYNCED':
      return reason || `${actor} ran LDAP directory sync`;
    case 'LDAP_AUTHENTICATION_SUCCESS':
      return `${actor} signed in via LDAP/AD`;
    case 'LDAP_AUTHENTICATION_FAILURE':
      return reason ? `LDAP sign-in failed (${reason})` : 'LDAP sign-in failed';
    case 'LDAP_USER_PROVISIONED':
      return targetUser
        ? `${actor} provisioned LDAP user ${targetUser}`
        : reason || `${actor} provisioned a user from LDAP`;
    case 'AUTHORIZATION_ALLOWED':
      return resource && action
        ? `${actor} allowed ${resource}.${action}`
        : `${actor} authorization allowed`;
    case 'AUTHORIZATION_DENIED':
      return resource && action
        ? `${actor} denied ${resource}.${action}`
        : `${actor} authorization denied`;
    case 'AUTHORIZATION_MFA_REQUIRED':
      return `${actor} authorization requires MFA`;
    case 'AUTHORIZATION_APPROVAL_REQUIRED':
      return `${actor} requested approval${action ? ` for ${action}` : ''}`;
    default:
      if (reason) return reason;
      return row.event_type.replaceAll('_', ' ').toLowerCase();
  }
}
