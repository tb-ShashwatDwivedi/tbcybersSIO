CREATE TYPE "tenant_status" AS ENUM (
  'active',
  'inactive',
  'suspended'
);

CREATE TYPE "user_status" AS ENUM (
  'active',
  'inactive',
  'locked',
  'suspended'
);

CREATE TYPE "auth_provider_type" AS ENUM (
  'local',
  'ldap',
  'oidc',
  'saml'
);

CREATE TYPE "identity_source" AS ENUM (
  'local',
  'ldap',
  'oidc',
  'saml',
  'jit'
);

CREATE TYPE "session_status" AS ENUM (
  'active',
  'revoked',
  'expired'
);

CREATE TYPE "role_status" AS ENUM (
  'active',
  'inactive'
);

CREATE TYPE "group_source" AS ENUM (
  'local',
  'ldap',
  'oidc',
  'saml'
);

CREATE TYPE "scope_type" AS ENUM (
  'TENANT',
  'PRODUCT',
  'RESOURCE',
  'OBJECT',
  'ASSET'
);

CREATE TYPE "policy_effect" AS ENUM (
  'ALLOW',
  'DENY',
  'MFA',
  'APPROVAL'
);

CREATE TYPE "authorization_decision" AS ENUM (
  'ALLOW',
  'DENY',
  'MFA',
  'APPROVAL'
);

CREATE TYPE "audit_event_type" AS ENUM (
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
);

CREATE TABLE "tenants" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "name" varchar(255) NOT NULL,
  "slug" varchar(100) NOT NULL,
  "status" tenant_status NOT NULL DEFAULT 'active',
  "settings" jsonb,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now()),
  "deleted_at" timestamptz
);

CREATE TABLE "auth_providers" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "name" varchar(255) NOT NULL,
  "provider_type" auth_provider_type NOT NULL,
  "config" jsonb NOT NULL,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "priority" int NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now()),
  "deleted_at" timestamptz
);

CREATE TABLE "profiles" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "product_id" uuid,
  "name" varchar(255) NOT NULL,
  "description" text,
  "attributes" jsonb,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "users" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "username" varchar(255) NOT NULL,
  "email" varchar(255) NOT NULL,
  "display_name" varchar(255),
  "status" user_status NOT NULL DEFAULT 'active',
  "identity_source" identity_source NOT NULL DEFAULT 'local',
  "last_login_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now()),
  "deleted_at" timestamptz
);

CREATE TABLE "user_credentials" (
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
);

CREATE TABLE "mfa_settings" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid UNIQUE NOT NULL,
  "totp_enabled" boolean NOT NULL DEFAULT false,
  "totp_secret_enc" text,
  "backup_codes_enc" text,
  "last_used_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "mfa_challenges" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "pending_session_id" uuid,
  "challenge_type" varchar(50) NOT NULL,
  "otp_hash" varchar(255),
  "attempt_count" int NOT NULL DEFAULT 0,
  "expires_at" timestamptz NOT NULL,
  "consumed_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "external_identities" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "provider_id" uuid NOT NULL,
  "provider_type" auth_provider_type NOT NULL,
  "external_subject" varchar(500) NOT NULL,
  "external_username" varchar(255),
  "external_email" varchar(255),
  "external_groups" jsonb,
  "external_attributes" jsonb,
  "last_synced_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "user_sessions" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL,
  "jwt_id" varchar(255) UNIQUE NOT NULL,
  "status" session_status NOT NULL DEFAULT 'active',
  "auth_provider_type" auth_provider_type NOT NULL,
  "ip_address" inet,
  "user_agent" text,
  "device_fingerprint" varchar(255),
  "mfa_verified" boolean NOT NULL DEFAULT false,
  "expires_at" timestamptz NOT NULL,
  "revoked_at" timestamptz,
  "revoked_reason" varchar(255),
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "refresh_tokens" (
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
);

CREATE TABLE "service_accounts" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now()),
  "deleted_at" timestamptz
);

CREATE TABLE "service_account_credentials" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "service_account_id" uuid NOT NULL,
  "key_id" varchar(100) UNIQUE NOT NULL,
  "secret_hash" varchar(255) NOT NULL,
  "description" varchar(255),
  "last_used_at" timestamptz,
  "expires_at" timestamptz,
  "revoked_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "groups" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "source" group_source NOT NULL DEFAULT 'local',
  "external_dn" varchar(500),
  "provider_id" uuid,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "user_groups" (
  "user_id" uuid NOT NULL,
  "group_id" uuid NOT NULL,
  "source" group_source NOT NULL DEFAULT 'local',
  "assigned_at" timestamptz NOT NULL DEFAULT (now()),
  PRIMARY KEY ("user_id", "group_id")
);

CREATE TABLE "user_profiles" (
  "user_id" uuid NOT NULL,
  "profile_id" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT (now()),
  "assigned_by" uuid,
  PRIMARY KEY ("user_id", "profile_id")
);

CREATE TABLE "user_attributes" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL,
  "attribute_key" varchar(100) NOT NULL,
  "attribute_value" text NOT NULL,
  "source" varchar(50) NOT NULL DEFAULT 'local',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "products" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "code" varchar(50) UNIQUE NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "resources" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "product_id" uuid NOT NULL,
  "code" varchar(100) NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "actions" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "code" varchar(100) UNIQUE NOT NULL,
  "description" text,
  "created_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "permissions" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "product_id" uuid NOT NULL,
  "resource_id" uuid NOT NULL,
  "action_id" uuid NOT NULL,
  "permission_key" varchar(300) UNIQUE NOT NULL,
  "description" text,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "roles" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "status" role_status NOT NULL DEFAULT 'active',
  "is_system" boolean NOT NULL DEFAULT false,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now()),
  "deleted_at" timestamptz
);

CREATE TABLE "role_permissions" (
  "role_id" uuid NOT NULL,
  "permission_id" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT (now()),
  "assigned_by" uuid,
  PRIMARY KEY ("role_id", "permission_id")
);

CREATE TABLE "user_roles" (
  "user_id" uuid NOT NULL,
  "role_id" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT (now()),
  "assigned_by" uuid,
  "expires_at" timestamptz,
  PRIMARY KEY ("user_id", "role_id")
);

CREATE TABLE "group_roles" (
  "tenant_id" uuid NOT NULL,
  "group_id" uuid NOT NULL,
  "role_id" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT (now()),
  "assigned_by" uuid,
  PRIMARY KEY ("group_id", "role_id")
);

CREATE TABLE "profile_roles" (
  "tenant_id" uuid NOT NULL,
  "profile_id" uuid NOT NULL,
  "role_id" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT (now()),
  "assigned_by" uuid,
  PRIMARY KEY ("profile_id", "role_id")
);

CREATE TABLE "service_account_roles" (
  "tenant_id" uuid NOT NULL,
  "service_account_id" uuid NOT NULL,
  "role_id" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT (now()),
  "assigned_by" uuid,
  PRIMARY KEY ("service_account_id", "role_id")
);

CREATE TABLE "authorization_scopes" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "scope_type" scope_type NOT NULL,
  "product_id" uuid,
  "resource_id" uuid,
  "object_type" varchar(100),
  "conditions" jsonb NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "role_scopes" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "role_id" uuid NOT NULL,
  "scope_id" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "user_scope_overrides" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "scope_id" uuid NOT NULL,
  "effect" varchar(10) NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT (now()),
  "assigned_by" uuid
);

CREATE TABLE "resource_type_attributes" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "resource_id" uuid NOT NULL,
  "attribute_key" varchar(100) NOT NULL,
  "attribute_type" varchar(50) NOT NULL,
  "allowed_values" jsonb,
  "description" text,
  "created_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "resource_instance_attributes" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "product_id" uuid NOT NULL,
  "resource_id" uuid NOT NULL,
  "resource_instance_id" varchar(255) NOT NULL,
  "owner_user_id" uuid,
  "attributes" jsonb NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "policies" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "status" varchar(20) NOT NULL DEFAULT 'active',
  "priority" int NOT NULL DEFAULT 100,
  "effect" policy_effect NOT NULL,
  "conditions" jsonb NOT NULL,
  "applies_to" jsonb,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now()),
  "deleted_at" timestamptz
);

CREATE TABLE "api_routes" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "product_id" uuid NOT NULL,
  "http_method" varchar(10) NOT NULL,
  "path_pattern" varchar(500) NOT NULL,
  "description" text,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "requires_auth" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "api_route_permissions" (
  "route_id" uuid NOT NULL,
  "permission_id" uuid NOT NULL,
  "is_required" boolean NOT NULL DEFAULT true,
  PRIMARY KEY ("route_id", "permission_id")
);

CREATE TABLE "api_route_policies" (
  "route_id" uuid NOT NULL,
  "policy_id" uuid NOT NULL,
  PRIMARY KEY ("route_id", "policy_id")
);

CREATE TABLE "jit_provisioning_rules" (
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
);

CREATE TABLE "audit_logs" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "tenant_id" uuid NOT NULL,
  "event_type" audit_event_type NOT NULL,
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
  "decision" authorization_decision,
  "policy_matched_id" uuid,
  "reason" text,
  "context_snapshot" jsonb,
  "occurred_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE UNIQUE INDEX "tenants_slug_active_unique" ON "tenants" ("slug") WHERE "deleted_at" IS NULL;

CREATE INDEX ON "tenants" ("status");

CREATE INDEX ON "auth_providers" ("tenant_id");

CREATE INDEX ON "auth_providers" ("tenant_id", "provider_type");

CREATE INDEX ON "auth_providers" ("tenant_id", "is_enabled");

CREATE UNIQUE INDEX ON "profiles" ("tenant_id", "product_id", "name");

CREATE UNIQUE INDEX "profiles_tenant_id_id_unique" ON "profiles" ("tenant_id", "id");

CREATE INDEX ON "profiles" ("tenant_id");

CREATE INDEX ON "profiles" ("product_id");

CREATE UNIQUE INDEX "users_tenant_username_active_unique" ON "users" ("tenant_id", "username") WHERE "deleted_at" IS NULL;

CREATE UNIQUE INDEX "users_tenant_email_active_unique" ON "users" ("tenant_id", "email") WHERE "deleted_at" IS NULL;

CREATE UNIQUE INDEX "users_tenant_id_id_unique" ON "users" ("tenant_id", "id");

CREATE INDEX ON "users" ("tenant_id");

CREATE INDEX ON "users" ("email");

CREATE INDEX ON "users" ("status");

CREATE INDEX ON "users" ("tenant_id", "status");

CREATE INDEX ON "mfa_challenges" ("user_id");

CREATE INDEX ON "mfa_challenges" ("id", "expires_at");

CREATE INDEX ON "mfa_challenges" ("expires_at");

CREATE UNIQUE INDEX ON "external_identities" ("provider_type", "provider_id", "external_subject");

CREATE INDEX ON "external_identities" ("user_id");

CREATE INDEX ON "external_identities" ("provider_id");

CREATE UNIQUE INDEX ON "user_sessions" ("jwt_id");

CREATE INDEX ON "user_sessions" ("user_id");

CREATE INDEX ON "user_sessions" ("tenant_id");

CREATE INDEX ON "user_sessions" ("user_id", "status");

CREATE INDEX ON "user_sessions" ("tenant_id", "status");

CREATE INDEX ON "user_sessions" ("expires_at");

CREATE UNIQUE INDEX ON "refresh_tokens" ("token_hash");

CREATE INDEX ON "refresh_tokens" ("session_id");

CREATE INDEX ON "refresh_tokens" ("user_id", "is_used");

CREATE INDEX ON "refresh_tokens" ("expires_at");

CREATE UNIQUE INDEX "service_accounts_tenant_name_active_unique" ON "service_accounts" ("tenant_id", "name") WHERE "deleted_at" IS NULL;

CREATE UNIQUE INDEX "service_accounts_tenant_id_id_unique" ON "service_accounts" ("tenant_id", "id");

CREATE INDEX ON "service_accounts" ("tenant_id");

CREATE UNIQUE INDEX ON "service_account_credentials" ("key_id");

CREATE INDEX ON "service_account_credentials" ("service_account_id");

CREATE INDEX ON "service_account_credentials" ("service_account_id", "revoked_at");

CREATE UNIQUE INDEX ON "groups" ("tenant_id", "name");

CREATE UNIQUE INDEX "groups_tenant_id_id_unique" ON "groups" ("tenant_id", "id");

CREATE INDEX ON "groups" ("tenant_id");

CREATE INDEX ON "groups" ("source");

CREATE INDEX ON "groups" ("provider_id");

CREATE INDEX ON "user_groups" ("user_id");

CREATE INDEX ON "user_groups" ("group_id");

CREATE INDEX ON "user_profiles" ("user_id");

CREATE INDEX ON "user_profiles" ("profile_id");

CREATE UNIQUE INDEX ON "user_attributes" ("user_id", "attribute_key");

CREATE INDEX ON "user_attributes" ("user_id");

CREATE INDEX ON "user_attributes" ("tenant_id");

CREATE UNIQUE INDEX ON "products" ("code");

CREATE UNIQUE INDEX ON "resources" ("product_id", "code");

CREATE INDEX ON "resources" ("product_id");

CREATE UNIQUE INDEX ON "actions" ("code");

CREATE UNIQUE INDEX ON "permissions" ("product_id", "resource_id", "action_id");

CREATE UNIQUE INDEX ON "permissions" ("permission_key");

CREATE INDEX ON "permissions" ("product_id");

CREATE INDEX ON "permissions" ("resource_id");

CREATE UNIQUE INDEX "roles_tenant_name_active_unique" ON "roles" ("tenant_id", "name") WHERE "deleted_at" IS NULL;

CREATE UNIQUE INDEX "roles_tenant_id_id_unique" ON "roles" ("tenant_id", "id");

CREATE INDEX ON "roles" ("tenant_id");

CREATE INDEX ON "roles" ("status");

CREATE INDEX ON "role_permissions" ("role_id");

CREATE INDEX ON "role_permissions" ("permission_id");

CREATE INDEX ON "user_roles" ("user_id");

CREATE INDEX ON "user_roles" ("role_id");

CREATE INDEX ON "user_roles" ("expires_at");

CREATE INDEX ON "group_roles" ("tenant_id");

CREATE INDEX ON "group_roles" ("group_id");

CREATE INDEX ON "group_roles" ("role_id");

CREATE INDEX ON "profile_roles" ("tenant_id");

CREATE INDEX ON "profile_roles" ("profile_id");

CREATE INDEX ON "profile_roles" ("role_id");

CREATE INDEX ON "service_account_roles" ("tenant_id");

CREATE INDEX ON "service_account_roles" ("service_account_id");

CREATE INDEX ON "service_account_roles" ("role_id");

CREATE UNIQUE INDEX "authorization_scopes_tenant_id_id_unique" ON "authorization_scopes" ("tenant_id", "id");

CREATE INDEX ON "authorization_scopes" ("tenant_id");

CREATE INDEX ON "authorization_scopes" ("tenant_id", "scope_type");

CREATE INDEX ON "authorization_scopes" ("tenant_id", "product_id", "resource_id");

CREATE INDEX ON "authorization_scopes" ("product_id");

CREATE INDEX ON "authorization_scopes" ("resource_id");

CREATE UNIQUE INDEX ON "role_scopes" ("role_id", "scope_id");

CREATE INDEX ON "role_scopes" ("tenant_id");

CREATE INDEX ON "role_scopes" ("role_id");

CREATE INDEX ON "role_scopes" ("scope_id");

CREATE UNIQUE INDEX ON "user_scope_overrides" ("user_id", "scope_id");

CREATE INDEX ON "user_scope_overrides" ("tenant_id");

CREATE INDEX ON "user_scope_overrides" ("user_id");

CREATE INDEX ON "user_scope_overrides" ("scope_id");

CREATE UNIQUE INDEX ON "resource_type_attributes" ("resource_id", "attribute_key");

CREATE INDEX ON "resource_type_attributes" ("resource_id");

CREATE UNIQUE INDEX ON "resource_instance_attributes" ("tenant_id", "product_id", "resource_id", "resource_instance_id");

CREATE INDEX ON "resource_instance_attributes" ("tenant_id");

CREATE INDEX ON "resource_instance_attributes" ("resource_id", "resource_instance_id");

CREATE INDEX ON "resource_instance_attributes" ("tenant_id", "resource_id");

CREATE INDEX ON "resource_instance_attributes" ("tenant_id", "product_id", "resource_id", "owner_user_id");

CREATE INDEX ON "resource_instance_attributes" ("owner_user_id");

CREATE INDEX ON "policies" ("tenant_id");

CREATE INDEX ON "policies" ("tenant_id", "status");

CREATE INDEX ON "policies" ("tenant_id", "status", "priority");

CREATE INDEX ON "policies" ("effect");

CREATE UNIQUE INDEX ON "api_routes" ("product_id", "http_method", "path_pattern");

CREATE INDEX ON "api_routes" ("product_id");

CREATE INDEX ON "api_routes" ("http_method", "path_pattern");

CREATE INDEX ON "api_routes" ("is_enabled");

CREATE INDEX ON "api_route_permissions" ("route_id");

CREATE INDEX ON "api_route_permissions" ("permission_id");

CREATE INDEX ON "api_route_policies" ("route_id");

CREATE INDEX ON "api_route_policies" ("policy_id");

CREATE INDEX ON "jit_provisioning_rules" ("tenant_id");

CREATE INDEX ON "jit_provisioning_rules" ("tenant_id", "provider_id");

CREATE INDEX ON "jit_provisioning_rules" ("tenant_id", "is_enabled", "priority");

CREATE INDEX ON "jit_provisioning_rules" ("provider_id");

CREATE INDEX ON "jit_provisioning_rules" ("assign_role_id");

CREATE INDEX ON "audit_logs" ("tenant_id");

CREATE INDEX ON "audit_logs" ("event_type");

CREATE INDEX ON "audit_logs" ("actor_user_id");

CREATE INDEX ON "audit_logs" ("occurred_at");

CREATE INDEX ON "audit_logs" ("tenant_id", "occurred_at");

CREATE INDEX ON "audit_logs" ("tenant_id", "event_type", "occurred_at");

CREATE INDEX ON "audit_logs" ("tenant_id", "actor_user_id", "occurred_at");

CREATE INDEX ON "audit_logs" ("decision");

CREATE INDEX ON "audit_logs" ("tenant_id", "decision", "occurred_at");

COMMENT ON TABLE "tenants" IS 'Platform-level tenancy anchor. One row per customer/organisation. slug is the stable external identifier.';

COMMENT ON COLUMN "tenants"."slug" IS 'URL-safe lowercase identifier. E.g. acme-corp. Immutable after creation. Uniqueness enforced by partial index tenants_slug_active_unique WHERE deleted_at IS NULL — soft-deleted slugs may be reused.';

COMMENT ON COLUMN "tenants"."settings" IS 'Tenant-level overrides: {"session_ttl_seconds":3600,"mfa_required":false,"allowed_auth_providers":["ldap","local"],"password_policy":{...}}';

COMMENT ON COLUMN "auth_providers"."config" IS 'Stored encrypted at application layer. LDAP: {url, bind_dn, bind_password_enc, base_dn, user_filter, group_filter, attr_map:{uid,email,groups}}. OIDC: {discovery_url, client_id, client_secret_enc, scopes, claim_mappings}. SAML: {metadata_url, sp_entity_id, cert_enc, attr_mappings}.';

COMMENT ON COLUMN "auth_providers"."priority" IS 'Lower = tried first when multiple providers exist for a tenant.';

COMMENT ON TABLE "profiles" IS 'A profile is a named authorization bundle (e.g. l1_user for tbsoar). Users hold zero or more profiles via user_profiles. Each profile grants roles via profile_roles. Aligns with gateway profile + profile_user_mapping.';

COMMENT ON COLUMN "profiles"."product_id" IS 'FK → products.id. Optional product scope (matches gateway profile.product_name). NULL = tenant-wide profile.';

COMMENT ON COLUMN "profiles"."attributes" IS 'Profile-level authorization metadata used by the policy engine. E.g. {"clearance_tier":"L3","department":"SOC","tier":"l1"}.';

COMMENT ON TABLE "users" IS 'Unified internal identity. Created after any authentication method succeeds and identity mapping completes. Profile assignments live in user_profiles (many-to-many). Never trust identity claims from client payloads — always derive from authenticated session.';

COMMENT ON COLUMN "users"."deleted_at" IS 'Soft delete. Unique constraints on (tenant_id, username/email) should use partial indexes WHERE deleted_at IS NULL.';

COMMENT ON TABLE "user_credentials" IS 'Isolated from users table to allow credential operations without loading full user context. One row = one local user.';

COMMENT ON COLUMN "user_credentials"."password_hash" IS 'Argon2id hash with per-user salt embedded. NEVER store plaintext, MD5, or SHA-1 hashes.';

COMMENT ON COLUMN "user_credentials"."locked_until" IS 'Account locked until this timestamp after N consecutive failures. NULL = not locked.';

COMMENT ON COLUMN "user_credentials"."previous_hashes" IS 'Array of last N Argon2id hashes for password reuse prevention. Purge oldest when max depth is exceeded.';

COMMENT ON TABLE "mfa_settings" IS 'MFA is an authorization outcome trigger (§40 of FRS), not an authentication bypass. This table tracks enrollment state used when a policy decides MFA is required.';

COMMENT ON COLUMN "mfa_settings"."totp_secret_enc" IS 'AES-256-GCM encrypted TOTP secret (RFC 6238). NULL if not enrolled.';

COMMENT ON COLUMN "mfa_settings"."backup_codes_enc" IS 'AES-256-GCM encrypted JSON array of hashed single-use backup codes.';

COMMENT ON TABLE "mfa_challenges" IS 'Ephemeral. Created when a policy returns MFA. Consumed once OTP is verified. Unconsumed expired challenges are dead.';

COMMENT ON COLUMN "mfa_challenges"."pending_session_id" IS 'FK → user_sessions.id. The session awaiting MFA verification.';

COMMENT ON COLUMN "mfa_challenges"."challenge_type" IS 'totp | backup_code | email_otp';

COMMENT ON COLUMN "mfa_challenges"."otp_hash" IS 'SHA-256 hash of OTP for non-TOTP challenges. NULL for TOTP (validated client-side via shared secret).';

COMMENT ON COLUMN "mfa_challenges"."attempt_count" IS 'Prevent brute-force. Lock after N attempts.';

COMMENT ON COLUMN "mfa_challenges"."consumed_at" IS 'Set when successfully consumed. Prevents replay.';

COMMENT ON TABLE "external_identities" IS 'Bridge between external IdP identity and internal CyberSIO user. Created at first login (JIT) or on explicit admin mapping. The unique constraint on (provider_type, provider_id, external_subject) is the key integrity guard.';

COMMENT ON COLUMN "external_identities"."provider_type" IS 'Denormalized from auth_providers for fast lookup without join.';

COMMENT ON COLUMN "external_identities"."external_subject" IS 'Canonical external identifier: OIDC sub claim, LDAP DN (dn=...), SAML NameID.';

COMMENT ON COLUMN "external_identities"."external_groups" IS 'Array of raw external group names from last login/sync. ["SOC-Analysts","Domain Users"]. Used for JIT group/role mapping.';

COMMENT ON COLUMN "external_identities"."external_attributes" IS 'Raw claims from IdP at last login. Used as source for ABAC subject attribute seeding. PII-sensitive.';

COMMENT ON COLUMN "external_identities"."last_synced_at" IS 'Updated on every successful authentication or background LDAP sync.';

COMMENT ON TABLE "user_sessions" IS 'Each login creates one session row. JWT middleware validates jwt_id against this table on every request. Expired or revoked sessions → DENY immediately. Never allow short-circuit past this check.';

COMMENT ON COLUMN "user_sessions"."tenant_id" IS 'Denormalized for fast tenant-scoped session queries.';

COMMENT ON COLUMN "user_sessions"."jwt_id" IS 'jti claim value. Used for O(1) JWT revocation lookup. Indexed.';

COMMENT ON COLUMN "user_sessions"."device_fingerprint" IS 'Optional browser/device fingerprint. Used for anomaly detection.';

COMMENT ON COLUMN "user_sessions"."mfa_verified" IS 'Set to true after MFA challenge is passed within this session.';

COMMENT ON COLUMN "user_sessions"."revoked_reason" IS 'logout | admin_revoke | reuse_detected | password_changed | tenant_suspended';

COMMENT ON TABLE "refresh_tokens" IS 'Implements RFC-style refresh token rotation. On reuse of a used token: revoke entire session family, emit TOKEN_REUSE_DETECTED audit event. This detects refresh token theft.';

COMMENT ON COLUMN "refresh_tokens"."token_hash" IS 'SHA-256 hash of the actual token bytes. Never store the plaintext token.';

COMMENT ON COLUMN "refresh_tokens"."is_used" IS 'Token rotation: mark used on redemption; issue new token.';

COMMENT ON COLUMN "refresh_tokens"."replaced_by" IS 'FK → refresh_tokens.id. Chains the token family for reuse detection. NULL = latest in family.';

COMMENT ON TABLE "service_accounts" IS 'Represents a non-human principal (microservice, CI runner, automation script). Assigned roles like a user. Authenticated via API key credentials, not JWT sessions.';

COMMENT ON COLUMN "service_account_credentials"."key_id" IS 'Public identifier. Sent as the "username" in Authorization header. Never secret.';

COMMENT ON COLUMN "service_account_credentials"."secret_hash" IS 'Argon2id hash of the actual API secret. Never store plaintext.';

COMMENT ON COLUMN "service_account_credentials"."description" IS 'Human-readable label for the key (e.g. "prod-deployment-key").';

COMMENT ON COLUMN "service_account_credentials"."expires_at" IS 'NULL = non-expiring (discouraged for production).';

COMMENT ON TABLE "groups" IS 'Groups aggregate users. Role assignments on a group propagate to all members. Synced groups refresh membership on every login and on background LDAP sync jobs.';

COMMENT ON COLUMN "groups"."external_dn" IS 'LDAP DN or external group identifier used for sync matching. NULL for local groups.';

COMMENT ON COLUMN "groups"."provider_id" IS 'FK → auth_providers.id. Populated for synced groups. NULL for local groups.';

COMMENT ON COLUMN "user_groups"."source" IS 'How the membership was established.';

COMMENT ON TABLE "user_profiles" IS 'Effective roles include union of profile_roles for ALL profiles assigned to the user. Replacing profiles for a product: delete old user_profiles rows for that product scope, insert new ones — same pattern as gateway mapUsersToProfile.';

COMMENT ON COLUMN "user_profiles"."assigned_by" IS 'FK → users.id. Admin or JIT rule that created the assignment.';

COMMENT ON TABLE "user_attributes" IS 'Flat key-value store for ABAC subject attributes. Updated on login from external_identities.external_attributes per configured mappings. Policy engine resolves these as subject.* namespace.';

COMMENT ON COLUMN "user_attributes"."attribute_key" IS 'Normalized lowercase key. E.g. department, clearance, location, team';

COMMENT ON COLUMN "user_attributes"."source" IS 'local | ldap | oidc | saml | admin — tracks origin for trust level decisions';

COMMENT ON TABLE "products" IS 'Global product catalog. Not tenant-scoped. New products self-register by inserting here, then registering their resources and actions. No redesign of the core engine required.';

COMMENT ON COLUMN "products"."code" IS 'Canonical lowercase. E.g. tbsoar, tbsiem, tbpam, tbnac, tbsyslog, patch, tbva, tbiam. Immutable.';

COMMENT ON TABLE "resources" IS 'Resource type catalog per product. Global. Products register resource types here. resource.code is always lowercase.';

COMMENT ON COLUMN "resources"."code" IS 'Canonical lowercase resource type. E.g. playbook, incident, connection, credential, endpoint, scan, patch';

COMMENT ON TABLE "actions" IS 'Global action vocabulary. Shared across all products. Products reuse existing actions where possible. New actions can be registered without schema changes.';

COMMENT ON COLUMN "actions"."code" IS 'Canonical lowercase. E.g. read, create, update, delete, execute, approve, connect, rotate, deploy, rollback, isolate. For per-user visibility, register paired actions: read_own/read_any, execute_own/execute_any, view_own/view_any, cancel_own/cancel_any. _own = caller must match resource_instance_attributes.owner_user_id; _any = tenant-wide visibility within scope. Products seed both action rows and matching permissions per resource.';

COMMENT ON TABLE "permissions" IS 'Fundamental RBAC unit. One row = one atomic entitlement. Permissions are NEVER tenant-scoped. Roles (which ARE tenant-scoped) aggregate permissions. This allows tenants to compose roles from the global permission catalog without owning the catalog.';

COMMENT ON COLUMN "permissions"."permission_key" IS 'Computed canonical key: lower(product.code) || "." || lower(resource.code) || "." || lower(action.code). E.g. tbsoar.playbook.execute. Used for O(1) lookup in the permission resolver. Maintained at insert time.';

COMMENT ON TABLE "roles" IS 'Tenant-configured role definitions. E.g. SOC_ANALYST, PAM_OPERATOR, AUDITOR per tenant. Roles aggregate permissions via role_permissions. The same role name in two tenants is independent — they can have different permission sets.';

COMMENT ON COLUMN "roles"."is_system" IS 'System roles (SUPER_ADMIN, AUDITOR) cannot be deleted by tenant admins. Managed by platform only.';

COMMENT ON TABLE "role_permissions" IS 'Many-to-many: role has many permissions; one permission can be assigned to many roles. This is the primary RBAC relationship that permission resolvers traverse. Transactional: role permission changes must be atomic.';

COMMENT ON COLUMN "role_permissions"."assigned_by" IS 'FK → users.id. Admin who assigned this permission to the role. NULL for seeded system data.';

COMMENT ON TABLE "user_roles" IS 'Direct user-role assignment. Check expires_at on every authorization evaluation — do not rely only on cache TTL for time-bound roles.';

COMMENT ON COLUMN "user_roles"."assigned_by" IS 'FK → users.id. NULL for JIT-provisioned assignments.';

COMMENT ON COLUMN "user_roles"."expires_at" IS 'Optional time-bound assignment. NULL = permanent. Authorization engine must check this.';

COMMENT ON TABLE "group_roles" IS 'Roles inherited by all members of a group. Effective roles of a user = union(user_roles, group_roles via user_groups, profile_roles via user_profiles).';

COMMENT ON COLUMN "group_roles"."assigned_by" IS 'FK → users.id.';

COMMENT ON TABLE "profile_roles" IS 'Roles inherited from the user profile. Changing a profile role instantly affects all users with that profile. Powerful — use with care.';

COMMENT ON COLUMN "profile_roles"."assigned_by" IS 'FK → users.id.';

COMMENT ON COLUMN "service_account_roles"."assigned_by" IS 'FK → users.id.';

COMMENT ON TABLE "authorization_scopes" IS 'Example: a PAM_OPERATOR role might have tbpam.connection.connect permission AND a scope restricting it to asset_ids=[server-10, server-11]. Accessing server-99 = DENY even with the permission. Scope type hierarchy: TENANT > PRODUCT > RESOURCE > OBJECT > ASSET.';

COMMENT ON COLUMN "authorization_scopes"."product_id" IS 'FK → products.id. NULL = tenant-level scope applies to all products.';

COMMENT ON COLUMN "authorization_scopes"."resource_id" IS 'FK → resources.id. NULL = applies to all resources within the product.';

COMMENT ON COLUMN "authorization_scopes"."object_type" IS 'Type of object for OBJECT/ASSET scopes. E.g. server, playbook, incident.';

COMMENT ON COLUMN "authorization_scopes"."conditions" IS 'Structured scope definition. Examples: {"asset_ids":["server-10","server-11"]} | {"tag_filter":{"environment":"prod"}} | {"all":true} for unrestricted within scope_type | {"none":true} for deny-all.';

COMMENT ON TABLE "role_scopes" IS 'Binds a scope constraint to a role. A user with this role can only operate within this scope for the relevant product/resource. Multiple scopes on a role = union (user can act within ANY of the attached scopes).';

COMMENT ON TABLE "user_scope_overrides" IS 'Per-user scope exceptions ONLY (expand or shrink role-derived asset/product scopes). Explicit DENY overrides take precedence over role-derived ALLOW scopes. NOT for resource ownership — ownership is enforced via resource_instance_attributes.owner_user_id + _own/_any permission pairs. Do not introduce a parallel ownership override mechanism here.';

COMMENT ON COLUMN "user_scope_overrides"."effect" IS 'ALLOW = expand scope for this user beyond their role. DENY = restrict scope for this user below their role.';

COMMENT ON COLUMN "user_scope_overrides"."assigned_by" IS 'FK → users.id.';

COMMENT ON TABLE "resource_type_attributes" IS 'Schema-level documentation of ABAC attributes for a resource type. Policy editors use this to discover what resource.* attributes are available when writing conditions.';

COMMENT ON COLUMN "resource_type_attributes"."attribute_key" IS 'E.g. criticality, classification, environment, owner';

COMMENT ON COLUMN "resource_type_attributes"."attribute_type" IS 'string | number | boolean | enum';

COMMENT ON COLUMN "resource_type_attributes"."allowed_values" IS 'For enum type: ["HIGH","MEDIUM","LOW","CRITICAL"]. NULL for open-ended types.';

COMMENT ON TABLE "resource_instance_attributes" IS 'ABAC resource attributes at instance level. Product services sync these via an internal API endpoint when resource attributes change. The policy engine reads from this table to evaluate resource.* conditions. GIN index on attributes JSONB is warranted only if JSON key queries are frequent.';

COMMENT ON COLUMN "resource_instance_attributes"."resource_instance_id" IS 'The object ID as known to the product system. E.g. playbook ID "block-ip", incident ID "INC-1042".';

COMMENT ON COLUMN "resource_instance_attributes"."owner_user_id" IS 'FK → users.id (same tenant). Populated by product services when syncing instance attributes (VA scan, SOAR playbook run, PAM session). Enables O(1) "is this mine?" checks and indexed "list my resources" queries. NULL = legacy/unowned row: default-deny for _own permissions — only holders of the matching _any permission may access. Never treat NULL owner as world-readable.';

COMMENT ON COLUMN "resource_instance_attributes"."attributes" IS 'E.g. {"criticality":"CRITICAL","classification":"CONFIDENTIAL","environment":"prod","team":"soc-team","requires_approval":true}. Do not store owner_user_id only in JSONB — use the dedicated column.';

COMMENT ON TABLE "policies" IS 'Policy precedence (FRS §39): DENY > MFA > APPROVAL > ALLOW. Lower priority number evaluated first. Policies are evaluated after RBAC succeeds. One matching DENY policy short-circuits — no further evaluation. Example: IF subject.clearance != HIGH AND resource.criticality = CRITICAL THEN DENY.';

COMMENT ON COLUMN "policies"."status" IS 'active | inactive';

COMMENT ON COLUMN "policies"."priority" IS 'Lower number = higher priority. Deterministic tie-breaking: same priority resolved by created_at ASC then id ASC. Documents the evaluation order unambiguously.';

COMMENT ON COLUMN "policies"."conditions" IS 'Structured condition tree. Root: {"all":[...]} (AND) or {"any":[...]} (OR). Leaf node: {"attribute":"subject.department","operator":"equals","value":"SOC","value_type":"static"}. value_type: static (default) compares attribute to a literal; attribute_ref compares two runtime attributes (e.g. resource.owner_user_id equals subject.id). Supported operators: equals, not_equals, in, not_in, greater_than, less_than, starts_with, contains. No eval(), no lambdas, no arbitrary code. Prefer _own/_any permissions for ownership; use attribute_ref for team/shared-resource rules.';

COMMENT ON COLUMN "policies"."applies_to" IS 'Optional filter: when to even consider this policy. E.g. {"products":["tbsoar"],"resources":["playbook"],"actions":["execute"]}. NULL = consider for all requests. Used as a pre-filter before full condition evaluation.';

COMMENT ON TABLE "api_routes" IS 'API routes are first-class authorization targets. Registering a route here makes it available for permission binding and policy attachment. Unregistered routes with requires_auth=true must be treated as DENY by the middleware (fail-closed for unconfigured routes).';

COMMENT ON COLUMN "api_routes"."http_method" IS 'GET | POST | PUT | PATCH | DELETE | * (wildcard matches any method)';

COMMENT ON COLUMN "api_routes"."path_pattern" IS 'Express-style path pattern. E.g. /tbsoar/playbooks/:id/execute. :param segments match any URL segment. Pattern matching is done at runtime — DB stores the registered pattern.';

COMMENT ON COLUMN "api_routes"."requires_auth" IS 'false only for genuinely public endpoints like /health, /metrics. Default true.';

COMMENT ON TABLE "api_route_permissions" IS 'Declares what permission(s) a caller must have to access an API route. Evaluated before scope and ABAC checks. Example: POST /tbsoar/playbooks/:id/execute requires tbsoar.playbook.execute.';

COMMENT ON COLUMN "api_route_permissions"."is_required" IS 'true = permission is mandatory. Multiple required permissions = AND. For OR semantics across entirely different endpoints, use separate route registrations.';

COMMENT ON TABLE "api_route_policies" IS 'Route-specific policy bindings. Policies here are always evaluated when this route matches, regardless of applies_to on the policy itself. Useful for route-specific MFA or approval requirements.';

COMMENT ON TABLE "jit_provisioning_rules" IS 'JIT provisioning is NOT implicit access grant. Without matching rules, a provisioned user gets no roles, no profile, and no group memberships. Fail-safe: unmatched users are created with status=active but zero entitlements. Admin must explicitly grant access if no JIT rule matches.';

COMMENT ON COLUMN "jit_provisioning_rules"."rule_type" IS 'group_match | attribute_match. group_match: check if external_groups contains match_key. attribute_match: check if external_attributes[match_key] == match_value.';

COMMENT ON COLUMN "jit_provisioning_rules"."match_key" IS 'External group name for group_match. Attribute key for attribute_match. E.g. "SOC-Analysts" or "department".';

COMMENT ON COLUMN "jit_provisioning_rules"."match_value" IS 'Required for attribute_match. E.g. "SOC" when match_key="department". NULL for group_match.';

COMMENT ON COLUMN "jit_provisioning_rules"."assign_role_id" IS 'FK → roles.id. Role to assign if rule matches. NULL = no role assignment from this rule.';

COMMENT ON COLUMN "jit_provisioning_rules"."assign_profile_id" IS 'FK → profiles.id. Profile to assign if rule matches. NULL = no profile assignment.';

COMMENT ON COLUMN "jit_provisioning_rules"."assign_group_id" IS 'FK → groups.id. Local group to add user to if rule matches. NULL = no group assignment.';

COMMENT ON COLUMN "jit_provisioning_rules"."priority" IS 'Lower = evaluated first. All matching rules are applied (not first-match).';

COMMENT ON TABLE "audit_logs" IS 'APPEND ONLY. Never UPDATE or DELETE rows. FK references here use NO ACTION — audit records must survive even if referenced roles/users/policies are deleted (soft-delete the source, not the audit). For high-volume deployments: use PostgreSQL declarative table partitioning PARTITION BY RANGE (occurred_at) with monthly partitions. Index on (tenant_id, occurred_at) is the primary query path for compliance reporting.';

COMMENT ON COLUMN "audit_logs"."actor_user_id" IS 'FK → users.id. NULL for system or service account events.';

COMMENT ON COLUMN "audit_logs"."actor_service_account_id" IS 'FK → service_accounts.id. Populated for M2M events.';

COMMENT ON COLUMN "audit_logs"."target_user_id" IS 'FK → users.id. Subject of admin operations (e.g. who received a role assignment).';

COMMENT ON COLUMN "audit_logs"."target_role_id" IS 'FK → roles.id. Role that was created/modified/assigned/removed.';

COMMENT ON COLUMN "audit_logs"."target_policy_id" IS 'FK → policies.id. Policy that was created/modified or triggered decision.';

COMMENT ON COLUMN "audit_logs"."product_code" IS 'Denormalized product code. E.g. tbsoar. Faster queries without join.';

COMMENT ON COLUMN "audit_logs"."resource_code" IS 'Denormalized resource code. E.g. playbook.';

COMMENT ON COLUMN "audit_logs"."resource_instance_id" IS 'Specific resource instance involved. E.g. block-ip.';

COMMENT ON COLUMN "audit_logs"."action_code" IS 'Denormalized action code. E.g. execute.';

COMMENT ON COLUMN "audit_logs"."permission_key" IS 'Denormalized permission key. E.g. tbsoar.playbook.execute.';

COMMENT ON COLUMN "audit_logs"."decision" IS 'ALLOW | DENY | MFA | APPROVAL. NULL for non-authorization lifecycle events.';

COMMENT ON COLUMN "audit_logs"."policy_matched_id" IS 'FK → policies.id. Policy that determined the authorization outcome. NULL if no policy was the deciding factor.';

COMMENT ON COLUMN "audit_logs"."reason" IS 'Human-readable decision reason. No secrets, tokens, or credentials.';

COMMENT ON COLUMN "audit_logs"."context_snapshot" IS 'Non-secret request context at decision time: {source_ip, device_trust, mfa_status, session_id, scope_matched, tenant_id}. MUST NOT contain JWT, passwords, or credentials.';

ALTER TABLE "auth_providers" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "profiles" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "profiles" ADD FOREIGN KEY ("product_id") REFERENCES "products" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "users" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_credentials" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "mfa_settings" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "mfa_challenges" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "mfa_challenges" ADD FOREIGN KEY ("pending_session_id") REFERENCES "user_sessions" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "external_identities" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "external_identities" ADD FOREIGN KEY ("provider_id") REFERENCES "auth_providers" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_sessions" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_sessions" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "refresh_tokens" ADD FOREIGN KEY ("session_id") REFERENCES "user_sessions" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "refresh_tokens" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "refresh_tokens" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "refresh_tokens" ADD FOREIGN KEY ("replaced_by") REFERENCES "refresh_tokens" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "service_accounts" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "service_account_credentials" ADD FOREIGN KEY ("service_account_id") REFERENCES "service_accounts" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "groups" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "groups" ADD FOREIGN KEY ("provider_id") REFERENCES "auth_providers" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_groups" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_groups" ADD FOREIGN KEY ("group_id") REFERENCES "groups" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_profiles" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_profiles" ADD FOREIGN KEY ("profile_id") REFERENCES "profiles" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_profiles" ADD FOREIGN KEY ("assigned_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_attributes" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_attributes" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "resources" ADD FOREIGN KEY ("product_id") REFERENCES "products" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "permissions" ADD FOREIGN KEY ("product_id") REFERENCES "products" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "permissions" ADD FOREIGN KEY ("resource_id") REFERENCES "resources" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "permissions" ADD FOREIGN KEY ("action_id") REFERENCES "actions" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "roles" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "role_permissions" ADD FOREIGN KEY ("role_id") REFERENCES "roles" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "role_permissions" ADD FOREIGN KEY ("permission_id") REFERENCES "permissions" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "role_permissions" ADD FOREIGN KEY ("assigned_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_roles" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_roles" ADD FOREIGN KEY ("role_id") REFERENCES "roles" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_roles" ADD FOREIGN KEY ("assigned_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "group_roles" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "group_roles" ADD FOREIGN KEY ("tenant_id", "group_id") REFERENCES "groups" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "group_roles" ADD FOREIGN KEY ("tenant_id", "role_id") REFERENCES "roles" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "group_roles" ADD FOREIGN KEY ("assigned_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "profile_roles" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "profile_roles" ADD FOREIGN KEY ("tenant_id", "profile_id") REFERENCES "profiles" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "profile_roles" ADD FOREIGN KEY ("tenant_id", "role_id") REFERENCES "roles" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "profile_roles" ADD FOREIGN KEY ("assigned_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "service_account_roles" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "service_account_roles" ADD FOREIGN KEY ("tenant_id", "service_account_id") REFERENCES "service_accounts" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "service_account_roles" ADD FOREIGN KEY ("tenant_id", "role_id") REFERENCES "roles" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "service_account_roles" ADD FOREIGN KEY ("assigned_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "authorization_scopes" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "authorization_scopes" ADD FOREIGN KEY ("product_id") REFERENCES "products" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "authorization_scopes" ADD FOREIGN KEY ("resource_id") REFERENCES "resources" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "role_scopes" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "role_scopes" ADD FOREIGN KEY ("tenant_id", "role_id") REFERENCES "roles" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "role_scopes" ADD FOREIGN KEY ("tenant_id", "scope_id") REFERENCES "authorization_scopes" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_scope_overrides" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_scope_overrides" ADD FOREIGN KEY ("tenant_id", "user_id") REFERENCES "users" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_scope_overrides" ADD FOREIGN KEY ("tenant_id", "scope_id") REFERENCES "authorization_scopes" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_scope_overrides" ADD FOREIGN KEY ("assigned_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "resource_type_attributes" ADD FOREIGN KEY ("resource_id") REFERENCES "resources" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "resource_instance_attributes" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "resource_instance_attributes" ADD FOREIGN KEY ("product_id") REFERENCES "products" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "resource_instance_attributes" ADD FOREIGN KEY ("resource_id") REFERENCES "resources" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "resource_instance_attributes" ADD FOREIGN KEY ("tenant_id", "owner_user_id") REFERENCES "users" ("tenant_id", "id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "policies" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "api_routes" ADD FOREIGN KEY ("product_id") REFERENCES "products" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "api_route_permissions" ADD FOREIGN KEY ("route_id") REFERENCES "api_routes" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "api_route_permissions" ADD FOREIGN KEY ("permission_id") REFERENCES "permissions" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "api_route_policies" ADD FOREIGN KEY ("route_id") REFERENCES "api_routes" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "api_route_policies" ADD FOREIGN KEY ("policy_id") REFERENCES "policies" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "jit_provisioning_rules" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "jit_provisioning_rules" ADD FOREIGN KEY ("provider_id") REFERENCES "auth_providers" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "jit_provisioning_rules" ADD FOREIGN KEY ("assign_role_id") REFERENCES "roles" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "jit_provisioning_rules" ADD FOREIGN KEY ("assign_profile_id") REFERENCES "profiles" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "jit_provisioning_rules" ADD FOREIGN KEY ("assign_group_id") REFERENCES "groups" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "audit_logs" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "audit_logs" ADD FOREIGN KEY ("actor_user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "audit_logs" ADD FOREIGN KEY ("actor_service_account_id") REFERENCES "service_accounts" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "audit_logs" ADD FOREIGN KEY ("target_user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "audit_logs" ADD FOREIGN KEY ("target_role_id") REFERENCES "roles" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "audit_logs" ADD FOREIGN KEY ("target_policy_id") REFERENCES "policies" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "audit_logs" ADD FOREIGN KEY ("policy_matched_id") REFERENCES "policies" ("id") DEFERRABLE INITIALLY IMMEDIATE;

-- =============================================================================
-- OWNERSHIP MODEL (application convention — enforce in auth middleware + products)
-- =============================================================================
-- 1. Products sync resource_instance_attributes.owner_user_id when creating scans,
--    playbook runs, PAM sessions, etc.
-- 2. Register _own/_any action pairs in actions + permissions for affected resources.
-- 3. Authorization: holder of foo.read_own may access row iff owner_user_id = subject.id;
--    holder of foo.read_any may access any row in tenant (still subject to scopes/policies).
-- 4. NULL owner_user_id: default-deny for _own; only _any holders may access (legacy rows).
-- 5. user_scope_overrides adjusts scope boundaries only — never ownership.
--
-- Example actions to seed (after products/resources exist):
--   tbva.scan:        read_own, read_any, execute_own, execute_any, cancel_own, cancel_any
--   tbsoar.playbook:  view_own, view_any, execute_own, execute_any
--   tbpam.session:    view_own, view_any, connect_own, connect_any
-- =============================================================================
