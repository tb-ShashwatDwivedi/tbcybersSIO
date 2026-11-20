import { Pool } from "pg";
import { fileMigrations } from "./migrations/index.js";
import { logger } from "../logger/logger.js";

const HOSTS = (process.env.PGHOST || '').split(',').map((h) => h.trim()).filter(Boolean);
const CYBERSIO_API_GATEWAY_HOSTS = (process.env.CYBERSIO_API_GATEWAY_PGHOST || '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);

const DB_CONFIG = {
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: process.env.PGDATABASE,
    port: process.env.PGPORT || 5432,
    // max: parseInt(process.env.DB_MAX_CONNECTIONS) || 300,
    // idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT) || 60000,
    // connectionTimeoutMillis: parseInt(process.env.DB_CONNECTION_TIMEOUT) || 10000,
    // acquireTimeoutMillis: parseInt(process.env.DB_ACQUIRE_TIMEOUT) || 30000,
    // allowExitOnIdle: false,
    // application_name: 'tb-pam-backend'
};

const PGSCHEMA = process.env.PGSCHEMA || 'cybersio';

/** Qualify cybersio.* placeholders for runtime schema (PGSCHEMA). */
function qualifySchema(sql, schema) {
  return sql.replaceAll('cybersio.', schema + '.');
}

// IAM schema DDL — created on startup (do not load .sql files at runtime)
const tables = [
  'CREATE SCHEMA IF NOT EXISTS cybersio;',
  `DO \$\$ BEGIN CREATE TYPE cybersio."tenant_status" AS ENUM (
  'active',
  'inactive',
  'suspended'
); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN CREATE TYPE cybersio."user_status" AS ENUM (
  'active',
  'inactive',
  'locked',
  'suspended'
); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN CREATE TYPE cybersio."auth_provider_type" AS ENUM (
  'local',
  'ldap',
  'oidc',
  'saml'
); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN CREATE TYPE cybersio."identity_source" AS ENUM (
  'local',
  'ldap',
  'oidc',
  'saml',
  'jit'
); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN CREATE TYPE cybersio."session_status" AS ENUM (
  'active',
  'revoked',
  'expired'
); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN CREATE TYPE cybersio."role_status" AS ENUM (
  'active',
  'inactive'
); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN CREATE TYPE cybersio."group_source" AS ENUM (
  'local',
  'ldap',
  'oidc',
  'saml'
); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN CREATE TYPE cybersio."scope_type" AS ENUM (
  'TENANT',
  'PRODUCT',
  'RESOURCE',
  'OBJECT',
  'ASSET'
); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN CREATE TYPE cybersio."policy_effect" AS ENUM (
  'ALLOW',
  'DENY',
  'MFA',
  'APPROVAL'
); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN CREATE TYPE cybersio."authorization_decision" AS ENUM (
  'ALLOW',
  'DENY',
  'MFA',
  'APPROVAL'
); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN CREATE TYPE cybersio."audit_event_type" AS ENUM (
  'AUTHENTICATION_SUCCESS',
  'AUTHENTICATION_FAILURE',
  'AUTHENTICATION_MFA_REQUIRED',
  'AUTHENTICATION_MFA_SUCCESS',
  'AUTHENTICATION_MFA_FAILURE',
  'IDENTITY_MAPPED',
  'USER_JIT_PROVISIONED',
  'SESSION_CREATED',
  'SESSION_REVOKED',
  'TOKEN_REFRESHED',
  'TOKEN_REUSE_DETECTED',
  'OTP_REQUESTED',
  'USER_CREATED',
  'USER_UPDATED',
  'USER_STATUS_CHANGED',
  'USER_DELETED',
  'ROLE_CREATED',
  'ROLE_UPDATED',
  'ROLE_DELETED',
  'ROLE_PERMISSION_ASSIGNED',
  'ROLE_PERMISSION_REMOVED',
  'USER_ROLE_ASSIGNED',
  'USER_ROLE_REMOVED',
  'GROUP_ROLE_ASSIGNED',
  'GROUP_ROLE_REMOVED',
  'PROFILE_ROLE_ASSIGNED',
  'PROFILE_ROLE_REMOVED',
  'PERMISSION_CREATED',
  'PERMISSION_UPDATED',
  'PERMISSION_DELETED',
  'POLICY_CREATED',
  'POLICY_UPDATED',
  'POLICY_DELETED',
  'SCOPE_CREATED',
  'SCOPE_UPDATED',
  'AUTHORIZATION_ALLOWED',
  'AUTHORIZATION_DENIED',
  'AUTHORIZATION_MFA_REQUIRED',
  'AUTHORIZATION_APPROVAL_REQUIRED',
  'SCOPE_DENIED',
  'TENANT_ACCESS_DENIED'
); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `CREATE TABLE IF NOT EXISTS cybersio."tenants" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "name" varchar(255) NOT NULL,
  "slug" varchar(100) NOT NULL,
  "status" cybersio.tenant_status NOT NULL DEFAULT 'active',
  "settings" jsonb,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now()),
  "deleted_at" timestamptz
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."auth_providers" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "name" varchar(255) NOT NULL,
  "provider_type" cybersio.auth_provider_type NOT NULL,
  "config" jsonb NOT NULL,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "priority" int NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now()),
  "deleted_at" timestamptz
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."profiles" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "product_id" uuid,
  "name" varchar(255) NOT NULL,
  "description" text,
  "attributes" jsonb,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."users" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "username" varchar(255) NOT NULL,
  "email" varchar(255) NOT NULL,
  "display_name" varchar(255),
  "organization" varchar(255),
  "status" cybersio.user_status NOT NULL DEFAULT 'active',
  "identity_source" cybersio.identity_source NOT NULL DEFAULT 'local',
  "last_login_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now()),
  "deleted_at" timestamptz
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."user_credentials" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid UNIQUE NOT NULL,
  "password_hash" text NOT NULL,
  "password_changed_at" timestamptz NOT NULL DEFAULT (now()),
  "must_change_password" boolean NOT NULL DEFAULT false,
  "failed_login_attempts" int NOT NULL DEFAULT 0,
  "locked_until" timestamptz,
  "previous_hashes" jsonb,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."password_reset_tokens" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "token_hash" varchar(255) NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "used_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."mfa_settings" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid UNIQUE NOT NULL,
  "totp_enabled" boolean NOT NULL DEFAULT false,
  "totp_secret_enc" text,
  "backup_codes_enc" text,
  "last_used_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."mfa_challenges" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "pending_session_id" uuid,
  "challenge_type" varchar(50) NOT NULL,
  "otp_hash" varchar(255),
  "attempt_count" int NOT NULL DEFAULT 0,
  "expires_at" timestamptz NOT NULL,
  "consumed_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."external_identities" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "provider_id" uuid NOT NULL,
  "provider_type" cybersio.auth_provider_type NOT NULL,
  "external_subject" varchar(500) NOT NULL,
  "external_username" varchar(255),
  "external_email" varchar(255),
  "external_groups" jsonb,
  "external_attributes" jsonb,
  "last_synced_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."user_sessions" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL,
  "jwt_id" varchar(255) UNIQUE NOT NULL,
  "status" cybersio.session_status NOT NULL DEFAULT 'active',
  "auth_provider_type" cybersio.auth_provider_type NOT NULL,
  "ip_address" inet,
  "user_agent" text,
  "device_fingerprint" varchar(255),
  "mfa_verified" boolean NOT NULL DEFAULT false,
  "expires_at" timestamptz NOT NULL,
  "last_activity_at" timestamptz NOT NULL DEFAULT (now()),
  "revoked_at" timestamptz,
  "revoked_reason" varchar(255),
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."refresh_tokens" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "session_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL,
  "token_hash" varchar(255) UNIQUE NOT NULL,
  "is_used" boolean NOT NULL DEFAULT false,
  "replaced_by" uuid,
  "expires_at" timestamptz NOT NULL,
  "used_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."service_accounts" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now()),
  "deleted_at" timestamptz
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."service_account_credentials" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "service_account_id" uuid NOT NULL,
  "key_id" varchar(100) UNIQUE NOT NULL,
  "secret_hash" varchar(255) NOT NULL,
  "description" varchar(255),
  "last_used_at" timestamptz,
  "expires_at" timestamptz,
  "revoked_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."groups" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "source" cybersio.group_source NOT NULL DEFAULT 'local',
  "external_dn" varchar(500),
  "provider_id" uuid,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."user_groups" (
  "user_id" uuid NOT NULL,
  "group_id" uuid NOT NULL,
  "source" cybersio.group_source NOT NULL DEFAULT 'local',
  "assigned_at" timestamptz NOT NULL DEFAULT (now()),
  PRIMARY KEY ("user_id", "group_id")
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."user_profiles" (
  "user_id" uuid NOT NULL,
  "profile_id" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT (now()),
  "assigned_by" uuid,
  PRIMARY KEY ("user_id", "profile_id")
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."user_attributes" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL,
  "attribute_key" varchar(100) NOT NULL,
  "attribute_value" text NOT NULL,
  "source" varchar(50) NOT NULL DEFAULT 'local',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."products" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "code" varchar(50) UNIQUE NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."resources" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "product_id" uuid NOT NULL,
  "code" varchar(100) NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."actions" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "code" varchar(100) UNIQUE NOT NULL,
  "description" text,
  "created_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."permissions" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "product_id" uuid NOT NULL,
  "resource_id" uuid NOT NULL,
  "action_id" uuid NOT NULL,
  "permission_key" varchar(300) UNIQUE NOT NULL,
  "description" text,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."roles" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "product_id" uuid,
  "name" varchar(255) NOT NULL,
  "description" text,
  "status" cybersio.role_status NOT NULL DEFAULT 'active',
  "is_system" boolean NOT NULL DEFAULT false,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now()),
  "deleted_at" timestamptz
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."role_permissions" (
  "role_id" uuid NOT NULL,
  "permission_id" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT (now()),
  "assigned_by" uuid,
  PRIMARY KEY ("role_id", "permission_id")
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."user_roles" (
  "user_id" uuid NOT NULL,
  "role_id" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT (now()),
  "assigned_by" uuid,
  "expires_at" timestamptz,
  PRIMARY KEY ("user_id", "role_id")
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."group_roles" (
  "tenant_id" uuid NOT NULL,
  "group_id" uuid NOT NULL,
  "role_id" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT (now()),
  "assigned_by" uuid,
  PRIMARY KEY ("group_id", "role_id")
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."profile_roles" (
  "tenant_id" uuid NOT NULL,
  "profile_id" uuid NOT NULL,
  "role_id" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT (now()),
  "assigned_by" uuid,
  PRIMARY KEY ("profile_id", "role_id")
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."service_account_roles" (
  "tenant_id" uuid NOT NULL,
  "service_account_id" uuid NOT NULL,
  "role_id" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT (now()),
  "assigned_by" uuid,
  PRIMARY KEY ("service_account_id", "role_id")
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."authorization_scopes" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "scope_type" cybersio.scope_type NOT NULL,
  "product_id" uuid,
  "resource_id" uuid,
  "object_type" varchar(100),
  "conditions" jsonb NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."role_scopes" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "role_id" uuid NOT NULL,
  "scope_id" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."user_scope_overrides" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "scope_id" uuid NOT NULL,
  "effect" varchar(10) NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT (now()),
  "assigned_by" uuid
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."resource_type_attributes" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "resource_id" uuid NOT NULL,
  "attribute_key" varchar(100) NOT NULL,
  "attribute_type" varchar(50) NOT NULL,
  "allowed_values" jsonb,
  "description" text,
  "created_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."resource_instance_attributes" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "product_id" uuid NOT NULL,
  "resource_id" uuid NOT NULL,
  "resource_instance_id" varchar(255) NOT NULL,
  "owner_user_id" uuid,
  "attributes" jsonb NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."policies" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "status" varchar(20) NOT NULL DEFAULT 'active',
  "priority" int NOT NULL DEFAULT 100,
  "effect" cybersio.policy_effect NOT NULL,
  "conditions" jsonb NOT NULL,
  "applies_to" jsonb,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now()),
  "deleted_at" timestamptz
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."api_routes" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "product_id" uuid NOT NULL,
  "http_method" varchar(10) NOT NULL,
  "path_pattern" varchar(500) NOT NULL,
  "description" text,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "requires_auth" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."api_route_permissions" (
  "route_id" uuid NOT NULL,
  "permission_id" uuid NOT NULL,
  "is_required" boolean NOT NULL DEFAULT true,
  PRIMARY KEY ("route_id", "permission_id")
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."api_route_policies" (
  "route_id" uuid NOT NULL,
  "policy_id" uuid NOT NULL,
  PRIMARY KEY ("route_id", "policy_id")
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."jit_provisioning_rules" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "provider_id" uuid NOT NULL,
  "rule_type" varchar(50) NOT NULL,
  "match_key" varchar(255) NOT NULL,
  "match_value" varchar(500),
  "assign_role_id" uuid,
  "assign_profile_id" uuid,
  "assign_group_id" uuid,
  "priority" int NOT NULL DEFAULT 100,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."audit_logs" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "event_type" cybersio.audit_event_type NOT NULL,
  "actor_user_id" uuid,
  "actor_service_account_id" uuid,
  "actor_ip" inet,
  "actor_user_agent" text,
  "target_user_id" uuid,
  "target_role_id" uuid,
  "target_policy_id" uuid,
  "product_code" varchar(50),
  "resource_code" varchar(100),
  "resource_instance_id" varchar(255),
  "action_code" varchar(100),
  "permission_key" varchar(300),
  "decision" cybersio.authorization_decision,
  "policy_matched_id" uuid,
  "reason" text,
  "context_snapshot" jsonb,
  "occurred_at" timestamptz NOT NULL DEFAULT (now())
)`,
  'CREATE UNIQUE INDEX IF NOT EXISTS "tenants_slug_active_unique" ON cybersio."tenants" ("slug") WHERE "deleted_at" IS NULL',
  'CREATE INDEX IF NOT EXISTS "tenants_status_idx" ON cybersio."tenants" ("status")',
  'CREATE INDEX IF NOT EXISTS "auth_providers_tenant_id_idx" ON cybersio."auth_providers" ("tenant_id")',
  `CREATE INDEX IF NOT EXISTS "auth_providers_tenant_id_provider_type_idx" ON cybersio."auth_providers" ("tenant_id", "provider_type")`,
  `CREATE INDEX IF NOT EXISTS "auth_providers_tenant_id_is_enabled_idx" ON cybersio."auth_providers" ("tenant_id", "is_enabled")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "profiles_tenant_id_product_id_name_uniq_idx" ON cybersio."profiles" ("tenant_id", "product_id", "name")`,
  'CREATE UNIQUE INDEX IF NOT EXISTS "profiles_tenant_id_id_unique" ON cybersio."profiles" ("tenant_id", "id")',
  'CREATE INDEX IF NOT EXISTS "profiles_tenant_id_idx" ON cybersio."profiles" ("tenant_id")',
  'CREATE INDEX IF NOT EXISTS "profiles_product_id_idx" ON cybersio."profiles" ("product_id")',
  `CREATE UNIQUE INDEX IF NOT EXISTS "users_tenant_username_active_unique" ON cybersio."users" ("tenant_id", "username") WHERE "deleted_at" IS NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "users_tenant_email_active_unique" ON cybersio."users" ("tenant_id", "email") WHERE "deleted_at" IS NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "users_email_global_active_unique" ON cybersio."users" (lower("email")) WHERE "deleted_at" IS NULL`,
  'CREATE UNIQUE INDEX IF NOT EXISTS "users_tenant_id_id_unique" ON cybersio."users" ("tenant_id", "id")',
  'CREATE INDEX IF NOT EXISTS "users_tenant_id_idx" ON cybersio."users" ("tenant_id")',
  'CREATE INDEX IF NOT EXISTS "users_email_idx" ON cybersio."users" ("email")',
  'CREATE INDEX IF NOT EXISTS "users_status_idx" ON cybersio."users" ("status")',
  'CREATE INDEX IF NOT EXISTS "users_tenant_id_status_idx" ON cybersio."users" ("tenant_id", "status")',
  'CREATE INDEX IF NOT EXISTS "mfa_challenges_user_id_idx" ON cybersio."mfa_challenges" ("user_id")',
  'CREATE INDEX IF NOT EXISTS "mfa_challenges_id_expires_at_idx" ON cybersio."mfa_challenges" ("id", "expires_at")',
  'CREATE INDEX IF NOT EXISTS "mfa_challenges_expires_at_idx" ON cybersio."mfa_challenges" ("expires_at")',
  `CREATE UNIQUE INDEX IF NOT EXISTS "external_identities_provider_type_provider_id_external_subject_" ON cybersio."external_identities" ("provider_type", "provider_id", "external_subject")`,
  'CREATE INDEX IF NOT EXISTS "external_identities_user_id_idx" ON cybersio."external_identities" ("user_id")',
  'CREATE INDEX IF NOT EXISTS "external_identities_provider_id_idx" ON cybersio."external_identities" ("provider_id")',
  'CREATE UNIQUE INDEX IF NOT EXISTS "user_sessions_jwt_id_uniq_idx" ON cybersio."user_sessions" ("jwt_id")',
  'CREATE INDEX IF NOT EXISTS "user_sessions_user_id_idx" ON cybersio."user_sessions" ("user_id")',
  'CREATE INDEX IF NOT EXISTS "user_sessions_tenant_id_idx" ON cybersio."user_sessions" ("tenant_id")',
  'CREATE INDEX IF NOT EXISTS "user_sessions_user_id_status_idx" ON cybersio."user_sessions" ("user_id", "status")',
  'CREATE INDEX IF NOT EXISTS "user_sessions_tenant_id_status_idx" ON cybersio."user_sessions" ("tenant_id", "status")',
  'CREATE INDEX IF NOT EXISTS "user_sessions_expires_at_idx" ON cybersio."user_sessions" ("expires_at")',
  'CREATE UNIQUE INDEX IF NOT EXISTS "refresh_tokens_token_hash_uniq_idx" ON cybersio."refresh_tokens" ("token_hash")',
  'CREATE INDEX IF NOT EXISTS "refresh_tokens_session_id_idx" ON cybersio."refresh_tokens" ("session_id")',
  'CREATE INDEX IF NOT EXISTS "refresh_tokens_user_id_is_used_idx" ON cybersio."refresh_tokens" ("user_id", "is_used")',
  'CREATE INDEX IF NOT EXISTS "refresh_tokens_expires_at_idx" ON cybersio."refresh_tokens" ("expires_at")',
  `CREATE UNIQUE INDEX IF NOT EXISTS "service_accounts_tenant_name_active_unique" ON cybersio."service_accounts" ("tenant_id", "name") WHERE "deleted_at" IS NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "service_accounts_tenant_id_id_unique" ON cybersio."service_accounts" ("tenant_id", "id")`,
  'CREATE INDEX IF NOT EXISTS "service_accounts_tenant_id_idx" ON cybersio."service_accounts" ("tenant_id")',
  `CREATE UNIQUE INDEX IF NOT EXISTS "service_account_credentials_key_id_uniq_idx" ON cybersio."service_account_credentials" ("key_id")`,
  `CREATE INDEX IF NOT EXISTS "service_account_credentials_service_account_id_idx" ON cybersio."service_account_credentials" ("service_account_id")`,
  `CREATE INDEX IF NOT EXISTS "service_account_credentials_service_account_id_revoked_at_idx" ON cybersio."service_account_credentials" ("service_account_id", "revoked_at")`,
  'CREATE UNIQUE INDEX IF NOT EXISTS "groups_tenant_id_name_uniq_idx" ON cybersio."groups" ("tenant_id", "name")',
  'CREATE UNIQUE INDEX IF NOT EXISTS "groups_tenant_id_id_unique" ON cybersio."groups" ("tenant_id", "id")',
  'CREATE INDEX IF NOT EXISTS "groups_tenant_id_idx" ON cybersio."groups" ("tenant_id")',
  'CREATE INDEX IF NOT EXISTS "groups_source_idx" ON cybersio."groups" ("source")',
  'CREATE INDEX IF NOT EXISTS "groups_provider_id_idx" ON cybersio."groups" ("provider_id")',
  'CREATE INDEX IF NOT EXISTS "user_groups_user_id_idx" ON cybersio."user_groups" ("user_id")',
  'CREATE INDEX IF NOT EXISTS "user_groups_group_id_idx" ON cybersio."user_groups" ("group_id")',
  'CREATE INDEX IF NOT EXISTS "user_profiles_user_id_idx" ON cybersio."user_profiles" ("user_id")',
  'CREATE INDEX IF NOT EXISTS "user_profiles_profile_id_idx" ON cybersio."user_profiles" ("profile_id")',
  `CREATE UNIQUE INDEX IF NOT EXISTS "user_attributes_user_id_attribute_key_uniq_idx" ON cybersio."user_attributes" ("user_id", "attribute_key")`,
  'CREATE INDEX IF NOT EXISTS "user_attributes_user_id_idx" ON cybersio."user_attributes" ("user_id")',
  'CREATE INDEX IF NOT EXISTS "user_attributes_tenant_id_idx" ON cybersio."user_attributes" ("tenant_id")',
  'CREATE UNIQUE INDEX IF NOT EXISTS "products_code_uniq_idx" ON cybersio."products" ("code")',
  'CREATE UNIQUE INDEX IF NOT EXISTS "resources_product_id_code_uniq_idx" ON cybersio."resources" ("product_id", "code")',
  'CREATE INDEX IF NOT EXISTS "resources_product_id_idx" ON cybersio."resources" ("product_id")',
  'CREATE UNIQUE INDEX IF NOT EXISTS "actions_code_uniq_idx" ON cybersio."actions" ("code")',
  `CREATE UNIQUE INDEX IF NOT EXISTS "permissions_product_id_resource_id_action_id_uniq_idx" ON cybersio."permissions" ("product_id", "resource_id", "action_id")`,
  'CREATE UNIQUE INDEX IF NOT EXISTS "permissions_permission_key_uniq_idx" ON cybersio."permissions" ("permission_key")',
  'CREATE INDEX IF NOT EXISTS "permissions_product_id_idx" ON cybersio."permissions" ("product_id")',
  'CREATE INDEX IF NOT EXISTS "permissions_resource_id_idx" ON cybersio."permissions" ("resource_id")',
  `CREATE UNIQUE INDEX IF NOT EXISTS "roles_tenant_product_name_active_unique" ON cybersio."roles" ("tenant_id", "product_id", "name") WHERE "deleted_at" IS NULL`,
  'CREATE UNIQUE INDEX IF NOT EXISTS "roles_tenant_id_id_unique" ON cybersio."roles" ("tenant_id", "id")',
  'CREATE INDEX IF NOT EXISTS "roles_tenant_id_idx" ON cybersio."roles" ("tenant_id")',
  'CREATE INDEX IF NOT EXISTS "roles_status_idx" ON cybersio."roles" ("status")',
  'CREATE INDEX IF NOT EXISTS "role_permissions_role_id_idx" ON cybersio."role_permissions" ("role_id")',
  'CREATE INDEX IF NOT EXISTS "role_permissions_permission_id_idx" ON cybersio."role_permissions" ("permission_id")',
  'CREATE INDEX IF NOT EXISTS "user_roles_user_id_idx" ON cybersio."user_roles" ("user_id")',
  'CREATE INDEX IF NOT EXISTS "user_roles_role_id_idx" ON cybersio."user_roles" ("role_id")',
  'CREATE INDEX IF NOT EXISTS "user_roles_expires_at_idx" ON cybersio."user_roles" ("expires_at")',
  'CREATE INDEX IF NOT EXISTS "group_roles_tenant_id_idx" ON cybersio."group_roles" ("tenant_id")',
  'CREATE INDEX IF NOT EXISTS "group_roles_group_id_idx" ON cybersio."group_roles" ("group_id")',
  'CREATE INDEX IF NOT EXISTS "group_roles_role_id_idx" ON cybersio."group_roles" ("role_id")',
  'CREATE INDEX IF NOT EXISTS "profile_roles_tenant_id_idx" ON cybersio."profile_roles" ("tenant_id")',
  'CREATE INDEX IF NOT EXISTS "profile_roles_profile_id_idx" ON cybersio."profile_roles" ("profile_id")',
  'CREATE INDEX IF NOT EXISTS "profile_roles_role_id_idx" ON cybersio."profile_roles" ("role_id")',
  'CREATE INDEX IF NOT EXISTS "service_account_roles_tenant_id_idx" ON cybersio."service_account_roles" ("tenant_id")',
  `CREATE INDEX IF NOT EXISTS "service_account_roles_service_account_id_idx" ON cybersio."service_account_roles" ("service_account_id")`,
  'CREATE INDEX IF NOT EXISTS "service_account_roles_role_id_idx" ON cybersio."service_account_roles" ("role_id")',
  `CREATE UNIQUE INDEX IF NOT EXISTS "authorization_scopes_tenant_id_id_unique" ON cybersio."authorization_scopes" ("tenant_id", "id")`,
  'CREATE INDEX IF NOT EXISTS "authorization_scopes_tenant_id_idx" ON cybersio."authorization_scopes" ("tenant_id")',
  `CREATE INDEX IF NOT EXISTS "authorization_scopes_tenant_id_scope_type_idx" ON cybersio."authorization_scopes" ("tenant_id", "scope_type")`,
  `CREATE INDEX IF NOT EXISTS "authorization_scopes_tenant_id_product_id_resource_id_idx" ON cybersio."authorization_scopes" ("tenant_id", "product_id", "resource_id")`,
  'CREATE INDEX IF NOT EXISTS "authorization_scopes_product_id_idx" ON cybersio."authorization_scopes" ("product_id")',
  'CREATE INDEX IF NOT EXISTS "authorization_scopes_resource_id_idx" ON cybersio."authorization_scopes" ("resource_id")',
  `CREATE UNIQUE INDEX IF NOT EXISTS "role_scopes_role_id_scope_id_uniq_idx" ON cybersio."role_scopes" ("role_id", "scope_id")`,
  'CREATE INDEX IF NOT EXISTS "role_scopes_tenant_id_idx" ON cybersio."role_scopes" ("tenant_id")',
  'CREATE INDEX IF NOT EXISTS "role_scopes_role_id_idx" ON cybersio."role_scopes" ("role_id")',
  'CREATE INDEX IF NOT EXISTS "role_scopes_scope_id_idx" ON cybersio."role_scopes" ("scope_id")',
  `CREATE UNIQUE INDEX IF NOT EXISTS "user_scope_overrides_user_id_scope_id_uniq_idx" ON cybersio."user_scope_overrides" ("user_id", "scope_id")`,
  'CREATE INDEX IF NOT EXISTS "user_scope_overrides_tenant_id_idx" ON cybersio."user_scope_overrides" ("tenant_id")',
  'CREATE INDEX IF NOT EXISTS "user_scope_overrides_user_id_idx" ON cybersio."user_scope_overrides" ("user_id")',
  'CREATE INDEX IF NOT EXISTS "user_scope_overrides_scope_id_idx" ON cybersio."user_scope_overrides" ("scope_id")',
  `CREATE UNIQUE INDEX IF NOT EXISTS "resource_type_attributes_resource_id_attribute_key_uniq_idx" ON cybersio."resource_type_attributes" ("resource_id", "attribute_key")`,
  `CREATE INDEX IF NOT EXISTS "resource_type_attributes_resource_id_idx" ON cybersio."resource_type_attributes" ("resource_id")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "resource_instance_attributes_tenant_id_product_id_resource_id_r" ON cybersio."resource_instance_attributes" ("tenant_id", "product_id", "resource_id", "resource_instance_id")`,
  `CREATE INDEX IF NOT EXISTS "resource_instance_attributes_tenant_id_idx" ON cybersio."resource_instance_attributes" ("tenant_id")`,
  `CREATE INDEX IF NOT EXISTS "resource_instance_attributes_resource_id_resource_instance_id_i" ON cybersio."resource_instance_attributes" ("resource_id", "resource_instance_id")`,
  `CREATE INDEX IF NOT EXISTS "resource_instance_attributes_tenant_id_resource_id_idx" ON cybersio."resource_instance_attributes" ("tenant_id", "resource_id")`,
  `CREATE INDEX IF NOT EXISTS "resource_instance_attributes_tenant_id_product_id_resource_id_o" ON cybersio."resource_instance_attributes" ("tenant_id", "product_id", "resource_id", "owner_user_id")`,
  `CREATE INDEX IF NOT EXISTS "resource_instance_attributes_owner_user_id_idx" ON cybersio."resource_instance_attributes" ("owner_user_id")`,
  'CREATE INDEX IF NOT EXISTS "policies_tenant_id_idx" ON cybersio."policies" ("tenant_id")',
  'CREATE INDEX IF NOT EXISTS "policies_tenant_id_status_idx" ON cybersio."policies" ("tenant_id", "status")',
  `CREATE INDEX IF NOT EXISTS "policies_tenant_id_status_priority_idx" ON cybersio."policies" ("tenant_id", "status", "priority")`,
  'CREATE INDEX IF NOT EXISTS "policies_effect_idx" ON cybersio."policies" ("effect")',
  `CREATE UNIQUE INDEX IF NOT EXISTS "api_routes_product_id_http_method_path_pattern_uniq_idx" ON cybersio."api_routes" ("product_id", "http_method", "path_pattern")`,
  'CREATE INDEX IF NOT EXISTS "api_routes_product_id_idx" ON cybersio."api_routes" ("product_id")',
  `CREATE INDEX IF NOT EXISTS "api_routes_http_method_path_pattern_idx" ON cybersio."api_routes" ("http_method", "path_pattern")`,
  'CREATE INDEX IF NOT EXISTS "api_routes_is_enabled_idx" ON cybersio."api_routes" ("is_enabled")',
  'CREATE INDEX IF NOT EXISTS "api_route_permissions_route_id_idx" ON cybersio."api_route_permissions" ("route_id")',
  `CREATE INDEX IF NOT EXISTS "api_route_permissions_permission_id_idx" ON cybersio."api_route_permissions" ("permission_id")`,
  'CREATE INDEX IF NOT EXISTS "api_route_policies_route_id_idx" ON cybersio."api_route_policies" ("route_id")',
  'CREATE INDEX IF NOT EXISTS "api_route_policies_policy_id_idx" ON cybersio."api_route_policies" ("policy_id")',
  'CREATE INDEX IF NOT EXISTS "jit_provisioning_rules_tenant_id_idx" ON cybersio."jit_provisioning_rules" ("tenant_id")',
  `CREATE INDEX IF NOT EXISTS "jit_provisioning_rules_tenant_id_provider_id_idx" ON cybersio."jit_provisioning_rules" ("tenant_id", "provider_id")`,
  `CREATE INDEX IF NOT EXISTS "jit_provisioning_rules_tenant_id_is_enabled_priority_idx" ON cybersio."jit_provisioning_rules" ("tenant_id", "is_enabled", "priority")`,
  'CREATE INDEX IF NOT EXISTS "jit_provisioning_rules_provider_id_idx" ON cybersio."jit_provisioning_rules" ("provider_id")',
  `CREATE INDEX IF NOT EXISTS "jit_provisioning_rules_assign_role_id_idx" ON cybersio."jit_provisioning_rules" ("assign_role_id")`,
  'CREATE INDEX IF NOT EXISTS "audit_logs_tenant_id_idx" ON cybersio."audit_logs" ("tenant_id")',
  'CREATE INDEX IF NOT EXISTS "audit_logs_event_type_idx" ON cybersio."audit_logs" ("event_type")',
  'CREATE INDEX IF NOT EXISTS "audit_logs_actor_user_id_idx" ON cybersio."audit_logs" ("actor_user_id")',
  'CREATE INDEX IF NOT EXISTS "audit_logs_occurred_at_idx" ON cybersio."audit_logs" ("occurred_at")',
  'CREATE INDEX IF NOT EXISTS "audit_logs_tenant_id_occurred_at_idx" ON cybersio."audit_logs" ("tenant_id", "occurred_at")',
  `CREATE INDEX IF NOT EXISTS "audit_logs_tenant_id_event_type_occurred_at_idx" ON cybersio."audit_logs" ("tenant_id", "event_type", "occurred_at")`,
  `CREATE INDEX IF NOT EXISTS "audit_logs_tenant_id_actor_user_id_occurred_at_idx" ON cybersio."audit_logs" ("tenant_id", "actor_user_id", "occurred_at")`,
  'CREATE INDEX IF NOT EXISTS "audit_logs_decision_idx" ON cybersio."audit_logs" ("decision")',
  `CREATE INDEX IF NOT EXISTS "audit_logs_tenant_id_decision_occurred_at_idx" ON cybersio."audit_logs" ("tenant_id", "decision", "occurred_at")`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."auth_providers" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."profiles" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."profiles" ADD FOREIGN KEY ("product_id") REFERENCES cybersio."products" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."users" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_credentials" ADD FOREIGN KEY ("user_id") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."mfa_settings" ADD FOREIGN KEY ("user_id") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."mfa_challenges" ADD FOREIGN KEY ("user_id") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."mfa_challenges" ADD FOREIGN KEY ("pending_session_id") REFERENCES cybersio."user_sessions" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."external_identities" ADD FOREIGN KEY ("user_id") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."external_identities" ADD FOREIGN KEY ("provider_id") REFERENCES cybersio."auth_providers" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_sessions" ADD FOREIGN KEY ("user_id") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_sessions" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."refresh_tokens" ADD FOREIGN KEY ("session_id") REFERENCES cybersio."user_sessions" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."refresh_tokens" ADD FOREIGN KEY ("user_id") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."refresh_tokens" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."refresh_tokens" ADD FOREIGN KEY ("replaced_by") REFERENCES cybersio."refresh_tokens" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."service_accounts" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."service_account_credentials" ADD FOREIGN KEY ("service_account_id") REFERENCES cybersio."service_accounts" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."groups" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."groups" ADD FOREIGN KEY ("provider_id") REFERENCES cybersio."auth_providers" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_groups" ADD FOREIGN KEY ("user_id") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_groups" ADD FOREIGN KEY ("group_id") REFERENCES cybersio."groups" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_profiles" ADD FOREIGN KEY ("user_id") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_profiles" ADD FOREIGN KEY ("profile_id") REFERENCES cybersio."profiles" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_profiles" ADD FOREIGN KEY ("assigned_by") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_attributes" ADD FOREIGN KEY ("user_id") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_attributes" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."resources" ADD FOREIGN KEY ("product_id") REFERENCES cybersio."products" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."permissions" ADD FOREIGN KEY ("product_id") REFERENCES cybersio."products" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."permissions" ADD FOREIGN KEY ("resource_id") REFERENCES cybersio."resources" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."permissions" ADD FOREIGN KEY ("action_id") REFERENCES cybersio."actions" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."roles" ADD FOREIGN KEY ("product_id") REFERENCES cybersio."products" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."roles" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."role_permissions" ADD FOREIGN KEY ("role_id") REFERENCES cybersio."roles" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."role_permissions" ADD FOREIGN KEY ("permission_id") REFERENCES cybersio."permissions" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."role_permissions" ADD FOREIGN KEY ("assigned_by") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_roles" ADD FOREIGN KEY ("user_id") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_roles" ADD FOREIGN KEY ("role_id") REFERENCES cybersio."roles" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_roles" ADD FOREIGN KEY ("assigned_by") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."group_roles" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."group_roles" ADD FOREIGN KEY ("tenant_id", "group_id") REFERENCES cybersio."groups" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."group_roles" ADD FOREIGN KEY ("tenant_id", "role_id") REFERENCES cybersio."roles" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."group_roles" ADD FOREIGN KEY ("assigned_by") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."profile_roles" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."profile_roles" ADD FOREIGN KEY ("tenant_id", "profile_id") REFERENCES cybersio."profiles" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."profile_roles" ADD FOREIGN KEY ("tenant_id", "role_id") REFERENCES cybersio."roles" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."profile_roles" ADD FOREIGN KEY ("assigned_by") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."service_account_roles" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."service_account_roles" ADD FOREIGN KEY ("tenant_id", "service_account_id") REFERENCES cybersio."service_accounts" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."service_account_roles" ADD FOREIGN KEY ("tenant_id", "role_id") REFERENCES cybersio."roles" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."service_account_roles" ADD FOREIGN KEY ("assigned_by") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."authorization_scopes" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."authorization_scopes" ADD FOREIGN KEY ("product_id") REFERENCES cybersio."products" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."authorization_scopes" ADD FOREIGN KEY ("resource_id") REFERENCES cybersio."resources" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."role_scopes" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."role_scopes" ADD FOREIGN KEY ("tenant_id", "role_id") REFERENCES cybersio."roles" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."role_scopes" ADD FOREIGN KEY ("tenant_id", "scope_id") REFERENCES cybersio."authorization_scopes" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_scope_overrides" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_scope_overrides" ADD FOREIGN KEY ("tenant_id", "user_id") REFERENCES cybersio."users" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_scope_overrides" ADD FOREIGN KEY ("tenant_id", "scope_id") REFERENCES cybersio."authorization_scopes" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."user_scope_overrides" ADD FOREIGN KEY ("assigned_by") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."resource_type_attributes" ADD FOREIGN KEY ("resource_id") REFERENCES cybersio."resources" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."resource_instance_attributes" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."resource_instance_attributes" ADD FOREIGN KEY ("product_id") REFERENCES cybersio."products" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."resource_instance_attributes" ADD FOREIGN KEY ("resource_id") REFERENCES cybersio."resources" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."resource_instance_attributes" ADD FOREIGN KEY ("tenant_id", "owner_user_id") REFERENCES cybersio."users" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."policies" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."api_routes" ADD FOREIGN KEY ("product_id") REFERENCES cybersio."products" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."api_route_permissions" ADD FOREIGN KEY ("route_id") REFERENCES cybersio."api_routes" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."api_route_permissions" ADD FOREIGN KEY ("permission_id") REFERENCES cybersio."permissions" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."api_route_policies" ADD FOREIGN KEY ("route_id") REFERENCES cybersio."api_routes" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."api_route_policies" ADD FOREIGN KEY ("policy_id") REFERENCES cybersio."policies" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."jit_provisioning_rules" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."jit_provisioning_rules" ADD FOREIGN KEY ("provider_id") REFERENCES cybersio."auth_providers" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."jit_provisioning_rules" ADD FOREIGN KEY ("assign_role_id") REFERENCES cybersio."roles" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."jit_provisioning_rules" ADD FOREIGN KEY ("assign_profile_id") REFERENCES cybersio."profiles" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."jit_provisioning_rules" ADD FOREIGN KEY ("assign_group_id") REFERENCES cybersio."groups" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."audit_logs" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."audit_logs" ADD FOREIGN KEY ("actor_user_id") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."audit_logs" ADD FOREIGN KEY ("actor_service_account_id") REFERENCES cybersio."service_accounts" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."audit_logs" ADD FOREIGN KEY ("target_user_id") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."audit_logs" ADD FOREIGN KEY ("target_role_id") REFERENCES cybersio."roles" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."audit_logs" ADD FOREIGN KEY ("target_policy_id") REFERENCES cybersio."policies" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."audit_logs" ADD FOREIGN KEY ("policy_matched_id") REFERENCES cybersio."policies" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`
].map((sql) => qualifySchema(sql, PGSCHEMA));

// Incremental migrations for existing databases (idempotent SQL only)
const migrations = [
  `DO $$ BEGIN ALTER TYPE cybersio."audit_event_type" ADD VALUE 'TENANT_CREATED'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TYPE cybersio."audit_event_type" ADD VALUE 'TENANT_UPDATED'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TYPE cybersio."audit_event_type" ADD VALUE 'TENANT_DELETED'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TYPE cybersio."audit_event_type" ADD VALUE 'OTP_REQUESTED'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TYPE cybersio."audit_event_type" ADD VALUE 'LDAP_PROVIDER_CREATED'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TYPE cybersio."audit_event_type" ADD VALUE 'LDAP_PROVIDER_UPDATED'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TYPE cybersio."audit_event_type" ADD VALUE 'LDAP_PROVIDER_DELETED'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TYPE cybersio."audit_event_type" ADD VALUE 'LDAP_PROVIDER_SYNCED'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TYPE cybersio."audit_event_type" ADD VALUE 'LDAP_AUTHENTICATION_FAILURE'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TYPE cybersio."audit_event_type" ADD VALUE 'LDAP_AUTHENTICATION_SUCCESS'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TYPE cybersio."audit_event_type" ADD VALUE 'LDAP_USER_PROVISIONED'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TYPE cybersio."audit_event_type" ADD VALUE 'PASSWORD_POLICY_UPDATED'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TYPE cybersio."audit_event_type" ADD VALUE 'PASSWORD_RESET_REQUESTED'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TYPE cybersio."audit_event_type" ADD VALUE 'PASSWORD_RESET_COMPLETED'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TYPE cybersio."audit_event_type" ADD VALUE 'LOGIN_DENIED_PASSWORD_EXPIRED'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `CREATE INDEX IF NOT EXISTS password_reset_tokens_user_id_idx ON cybersio."password_reset_tokens" ("user_id");`,
  `CREATE INDEX IF NOT EXISTS password_reset_tokens_token_hash_idx ON cybersio."password_reset_tokens" ("token_hash");`,
  `DO \$\$ BEGIN ALTER TABLE cybersio."password_reset_tokens" ADD FOREIGN KEY ("user_id") REFERENCES cybersio."users" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;`,
  `DO $$
  DECLARE dup_count int;
  BEGIN
    SELECT count(*)::int INTO dup_count FROM (
      SELECT lower(trim(email)) AS norm
      FROM cybersio."users"
      WHERE deleted_at IS NULL
      GROUP BY lower(trim(email))
      HAVING count(*) > 1
    ) d;
    IF dup_count > 0 THEN
      RAISE EXCEPTION 'users_email_global_migration: % duplicate email(s) across tenants; resolve before deploy', dup_count;
    END IF;
    UPDATE cybersio."users"
    SET email = lower(trim(email)), updated_at = now()
    WHERE deleted_at IS NULL AND email IS DISTINCT FROM lower(trim(email));
  END $$;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "users_email_global_active_unique" ON cybersio."users" (lower("email")) WHERE "deleted_at" IS NULL`,
  `DELETE FROM cybersio."mfa_challenges" old
   USING cybersio."mfa_challenges" keep
   WHERE old.challenge_type = 'email_otp'
     AND keep.challenge_type = 'email_otp'
     AND old.user_id = keep.user_id
     AND old.created_at < keep.created_at`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "mfa_challenges_user_email_otp_unique"
   ON cybersio."mfa_challenges" ("user_id")
   WHERE "challenge_type" = 'email_otp'`,
  `ALTER TABLE cybersio."auth_providers" ADD COLUMN IF NOT EXISTS "config_key" varchar(100)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "auth_providers_config_key_unique"
   ON cybersio."auth_providers" ("config_key") WHERE "config_key" IS NOT NULL AND "deleted_at" IS NULL`,
  `ALTER TABLE cybersio."external_identities" ADD COLUMN IF NOT EXISTS "external_dn" text`,
  `ALTER TABLE cybersio."external_identities" ADD COLUMN IF NOT EXISTS "external_status" varchar(50) NOT NULL DEFAULT 'active'`,
  `ALTER TABLE cybersio."external_identities" ADD COLUMN IF NOT EXISTS "deleted_at" timestamptz`,
  `ALTER TABLE cybersio."users" ADD COLUMN IF NOT EXISTS "organization" varchar(255)`,
  `ALTER TABLE cybersio."user_sessions" ADD COLUMN IF NOT EXISTS "last_activity_at" timestamptz`,
  `UPDATE cybersio."user_sessions"
   SET last_activity_at = COALESCE(updated_at, created_at, now())
   WHERE last_activity_at IS NULL`,
  `DO $$ BEGIN CREATE TYPE cybersio."license_status" AS ENUM (
  'issued', 'active', 'inactive', 'validated', 'expired', 'revoked'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN CREATE TYPE cybersio."platform_license_status" AS ENUM (
  'issued', 'active', 'validated', 'expired', 'revoked'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `CREATE TABLE IF NOT EXISTS cybersio."platform_licenses" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "license_key" varchar(150) NOT NULL,
  "start_date" timestamptz NOT NULL DEFAULT now(),
  "end_date" timestamptz NOT NULL,
  "grace_days" int NOT NULL DEFAULT 7,
  "max_admins" int NOT NULL DEFAULT 0,
  "current_admins" int NOT NULL DEFAULT 0,
  "max_users" int NOT NULL DEFAULT 0,
  "current_users" int NOT NULL DEFAULT 0,
  "max_assets" int NOT NULL DEFAULT 0,
  "current_assets" int NOT NULL DEFAULT 0,
  "status" cybersio.platform_license_status NOT NULL DEFAULT 'issued',
  "enforcement_mode" varchar(20) NOT NULL DEFAULT 'hard' CHECK ("enforcement_mode" IN ('hard', 'soft')),
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "renewal_count" int NOT NULL DEFAULT 0,
  "revoked_reason" text,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  UNIQUE ("tenant_id", "license_key")
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."product_licenses" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "product_id" uuid NOT NULL,
  "license_key" varchar(150) NOT NULL,
  "domain_name" text,
  "eps_value" int NOT NULL DEFAULT 0,
  "storage_value" numeric(12,2) NOT NULL DEFAULT 0,
  "max_assets" int NOT NULL DEFAULT 0,
  "current_assets" int NOT NULL DEFAULT 0,
  "enforcement_mode" varchar(20) NOT NULL DEFAULT 'hard' CHECK ("enforcement_mode" IN ('hard', 'soft')),
  "start_date" timestamptz NOT NULL DEFAULT now(),
  "end_date" timestamptz NOT NULL,
  "grace_days" int NOT NULL DEFAULT 7,
  "status" cybersio.license_status NOT NULL DEFAULT 'issued',
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "renewal_count" int NOT NULL DEFAULT 0,
  "revoked_reason" text,
  "warning_sent" boolean NOT NULL DEFAULT false,
  "expiry_notified" boolean NOT NULL DEFAULT false,
  "closure_notified" boolean NOT NULL DEFAULT false,
  "last_grace_email_sent" date,
  "support_start_date" timestamptz,
  "support_end_date" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  UNIQUE ("tenant_id", "license_key")
)`,
  `CREATE TABLE IF NOT EXISTS cybersio."license_audit_log" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "product_license_id" uuid,
  "product_id" uuid,
  "action" varchar(64) NOT NULL,
  "performed_by" uuid,
  "username" text,
  "details" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "ip_address" text,
  "created_at" timestamptz NOT NULL DEFAULT now()
)`,
  `ALTER TABLE cybersio."products" ADD COLUMN IF NOT EXISTS "legacy_product_id" int`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "products_legacy_product_id_uniq_idx" ON cybersio."products" ("legacy_product_id") WHERE "legacy_product_id" IS NOT NULL`,
  `ALTER TABLE cybersio."permissions" ADD COLUMN IF NOT EXISTS "license_bucket" varchar(20)`,
  `ALTER TABLE cybersio."roles" ADD COLUMN IF NOT EXISTS "product_id" uuid`,
  `UPDATE cybersio."roles" r
   SET product_id = p.id
   FROM cybersio."products" p
   WHERE r.product_id IS NULL AND p.code = 'cybersio'`,
  `DROP INDEX IF EXISTS cybersio."roles_tenant_name_active_unique"`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "roles_tenant_product_name_active_unique" ON cybersio."roles" ("tenant_id", "product_id", "name") WHERE "deleted_at" IS NULL`,
  `DO $$ BEGIN ALTER TABLE cybersio."roles" ADD FOREIGN KEY ("product_id") REFERENCES cybersio."products" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `CREATE INDEX IF NOT EXISTS "platform_licenses_tenant_id_idx" ON cybersio."platform_licenses" ("tenant_id")`,
  `CREATE INDEX IF NOT EXISTS "platform_licenses_tenant_status_idx" ON cybersio."platform_licenses" ("tenant_id", "status")`,
  `CREATE INDEX IF NOT EXISTS "product_licenses_tenant_id_idx" ON cybersio."product_licenses" ("tenant_id")`,
  `CREATE INDEX IF NOT EXISTS "product_licenses_tenant_product_idx" ON cybersio."product_licenses" ("tenant_id", "product_id")`,
  `CREATE INDEX IF NOT EXISTS "license_audit_log_tenant_id_idx" ON cybersio."license_audit_log" ("tenant_id")`,
  `DO $$ BEGIN ALTER TABLE cybersio."platform_licenses" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TABLE cybersio."product_licenses" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TABLE cybersio."product_licenses" ADD FOREIGN KEY ("product_id") REFERENCES cybersio."products" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TABLE cybersio."license_audit_log" ADD FOREIGN KEY ("tenant_id") REFERENCES cybersio."tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TABLE cybersio."license_audit_log" ADD FOREIGN KEY ("product_license_id") REFERENCES cybersio."product_licenses" ("id") ON DELETE SET NULL DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN ALTER TABLE cybersio."license_audit_log" ADD FOREIGN KEY ("product_id") REFERENCES cybersio."products" ("id") ON DELETE SET NULL DEFERRABLE INITIALLY IMMEDIATE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
];




const __isPrimary = async (pool) => {
    let client;
    try {
        client = await pool.connect();
        const res = await client.query("SELECT pg_is_in_recovery() AS is_recovery;");
        return !res.rows[0].is_recovery;
    } catch (err) {
        console.error(`------ERROR CHECKING PRIMARY STATUS FOR HOST ${pool.options.host}-----------`, err.message);
        return false;
    } finally {
        if (client) client.release();
    }
};

const __isHealthy = async (pool) => {
    let client;
    try {
        client = await pool.connect();
        await client.query("SELECT 1");
        return true;
    } catch (err) {
        console.log(`-------------POOL--------------`, pool);
        console.error(`------ERROR CHECKING HEALTH FOR HOST ${pool.options.host}-----------`, err.message);
        return false;
    } finally {
        if (client) client.release();
    }
};

const __createPool = async (host) => {
    const pool = new Pool({ ...DB_CONFIG, host });

    pool.on('error', (err) => { console.error(`----------POOL ERROR ON ${host}--------`, err.message); });

    pool.on('connect', (client) => {
        const statementTimeout = process.env.PG_STATEMENT_TIMEOUT || 60000;
        client.query(`SET statement_timeout = '${statementTimeout}ms'`).catch(err => {
            console.warn(`-------------FAILED TO SET STATEMENT TIMEOUT ON ${host}--------------------`, err.message);
        });
        client.query(`SET idle_in_transaction_session_timeout = '${statementTimeout}ms'`).catch(err => {
            console.warn(`-------------FAILED TO SET IDLE IN TRANSACTION SESSION TIMEOUT ON ${host}--------------------`, err.message);
        });
    });

    return pool;
}

let primaryDBPool = null;
let secondaryDBPool = null;

const getPrimaryDatabase = async () => {
    if (!primaryDBPool) {
        await updatePrimaryAndSecondary();
    }
    return primaryDBPool;
};

const getSecondaryDatabase = async () => {
    if (!secondaryDBPool) {
        // console.log("------SECONDARY DATABASE NOT AVAILABLE, USING PRIMARY DATABASE INSTEAD-----------");
        await updatePrimaryAndSecondary();
        return await getPrimaryDatabase();
    }
    return secondaryDBPool;
};

const pools = {};
const cybersioPools = {};
let cybersioPrimaryPool = null;

const updatePrimaryAndSecondary = async () => {
    let newPrimary = null;
    let newSecondary = null;

    for (const host of HOSTS) {
        if (!pools[host]) {
            pools[host] = new Pool({ ...DB_CONFIG, host });
        }

        const pool = pools[host];

        const healthy = await __isHealthy(pool);
        if (!healthy) {
            console.error(`Host unhealthy: ${host}`);
            continue;
        }

        const isPrimary = await __isPrimary(pool);

        if (isPrimary && !newPrimary) {
            newPrimary = pool;
        } else if (!isPrimary && !newSecondary) {
            newSecondary = pool;
        }
    }

    if (HOSTS.length === 1) {
        newPrimary = pools[HOSTS[0]];
        newSecondary = null;
    }

    primaryDBPool = newPrimary;
    secondaryDBPool = newSecondary;
};

export const query = async (text, params = [], options = {}) => {
    const start = Date.now();
    const { isWrite = false } = options;

    let pool;
    let client;

    try {
        pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();

        if (!pool) {
            throw new Error('Database pool is not available');
        }

        // For large operations, use a dedicated client to avoid connection pool exhaustion
        if (Array.isArray(params) && params.length > 100) {
            client = await pool.connect();
            const res = await client.query(text, params);

            client.release();
            return res;

        }

        // Normal query flow
        const res = await pool.query(text, params);
        const duration = Date.now() - start;

        // Log slow queries
        if (duration > 1000) {
            console.warn(`Slow query detected: ${duration}ms`, {
                query: text.substring(0, 100) + '...',
                operation: isWrite ? 'write' : 'read'
            });
        }

        return res;

    } catch (error) {
        if (client) {
            client.release();
        }

        console.error('Query error', {
            text: text.substring(0, 200) + '...',
            error: error.message,
            operation: isWrite ? 'write' : 'read',
            paramCount: Array.isArray(params) ? params.length : 0
        });

        // For connection-related errors, try to refresh connections
        if (error.message.includes('too many clients') ||
            error.message.includes('connection') ||
            error.code === 'ECONNRESET') {

            console.info('------ATTEMPTING TO REFRESH DATABASE CONNECTIONS DUE TO CONNECTION ERROR-----------');
            await updatePrimaryAndSecondary();

            // Retry the query once after updating connections
            try {
                pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();
                if (!pool) {
                    throw new Error('Database pool is still not available after refresh');
                }

                const res = await pool.query(text, params);
                console.info('------QUERY SUCCEEDED AFTER CONNECTION REFRESH-----------');
                return res;
            } catch (retryError) {
                console.error('------QUERY FAILED AFTER CONNECTION REFRESH-----------', {
                    error: retryError.message,
                    query: text.substring(0, 100) + '...'
                });
                throw retryError;
            }
        } else {
            throw error;
        }
    }
};


const createTable = async () => {
    for (const table of tables) {
        try {
            await query(table, [], { isWrite: true });
        } catch (error) {
            console.error(`------ERROR CREATING TABLE-----------`, error.message);
        }
    }

    for (const migration of migrations) {
        try {
            await query(qualifySchema(migration, PGSCHEMA), [], { isWrite: true });
        } catch (error) {
            console.error(`------ERROR EXECUTING MIGRATION-----------`, error.message);
        }
    }

    for (const migration of fileMigrations) {
        try {
            const res = await query(qualifySchema(migration, PGSCHEMA), [], { isWrite: true });
            logger.info('File migration applied', { rowCount: res.rowCount ?? 0 });
        } catch (error) {
            logger.error('File migration failed', { message: error.message });
        }
    }

    const { runSeeds } = await import('./bootstrap.js');
    await runSeeds();
}

/**
 * Runs `fn(client)` inside a BEGIN/COMMIT block on the primary pool.
 * Rolls back on any thrown error and rethrows. Client is always released.
 */
export const withTransaction = async (fn) => {
    const pool = await getPrimaryDatabase();
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    } catch (err) {
        try { await client.query('ROLLBACK'); } catch (_) { /* already aborted */ }
        throw err;
    } finally {
        client.release();
    }
};

// Closes every pool this module created. Called from the test teardown so the
// Jest process can exit cleanly; safe no-op if nothing was ever opened.
export const closeAllPools = async () => {
    primaryDBPool = null;
    secondaryDBPool = null;
    cybersioPrimaryPool = null;
    await Promise.all([
        ...Object.entries(pools).map(async ([host, pool]) => {
            try {
                await pool.end();
            } catch (err) {
                console.warn(`[db.closeAllPools] failed to close pool for ${host}:`, err.message);
            }
            delete pools[host];
        }),
        ...Object.entries(cybersioPools).map(async ([host, pool]) => {
            try {
                await pool.end();
            } catch (err) {
                console.warn(`[db.closeAllPools] failed to close Cybersio pool for ${host}:`, err.message);
            }
            delete cybersioPools[host];
        }),
    ]);
};

// Kick off schema creation on module load. Awaitable via `initReady` so the
// test harness (and any other consumer that needs to wait) can block on it.
export const initReady = createTable();
