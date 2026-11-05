-- Phase 0 + Phase 1: identity foundation + RBAC core (13 tables)

CREATE TYPE "tenant_status" AS ENUM ('active', 'inactive', 'suspended');
CREATE TYPE "user_status" AS ENUM ('active', 'inactive', 'locked', 'suspended');
CREATE TYPE "identity_source" AS ENUM ('local', 'ldap', 'oidc', 'saml', 'jit');
CREATE TYPE "auth_provider_type" AS ENUM ('local', 'ldap', 'oidc', 'saml');
CREATE TYPE "session_status" AS ENUM ('active', 'revoked', 'expired');
CREATE TYPE "role_status" AS ENUM ('active', 'inactive');
CREATE TYPE "authorization_decision" AS ENUM ('ALLOW', 'DENY', 'MFA', 'APPROVAL');

CREATE TYPE "audit_event_type" AS ENUM (
  'AUTHENTICATION_SUCCESS',
  'AUTHENTICATION_FAILURE',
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
  'PERMISSION_CREATED',
  'PERMISSION_UPDATED',
  'PERMISSION_DELETED',
  'AUTHORIZATION_ALLOWED',
  'AUTHORIZATION_DENIED',
  'TENANT_ACCESS_DENIED'
);

-- Phase 0
CREATE TABLE "tenants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" varchar(255) NOT NULL,
  "slug" varchar(100) UNIQUE NOT NULL,
  "status" tenant_status NOT NULL DEFAULT 'active',
  "settings" jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "deleted_at" timestamptz
);

CREATE TABLE "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "username" varchar(255) NOT NULL,
  "email" varchar(255) NOT NULL,
  "display_name" varchar(255),
  "status" user_status NOT NULL DEFAULT 'active',
  "identity_source" identity_source NOT NULL DEFAULT 'local',
  "last_login_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "deleted_at" timestamptz
);

CREATE TABLE "user_credentials" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid UNIQUE NOT NULL,
  "password_hash" text NOT NULL,
  "password_changed_at" timestamptz NOT NULL DEFAULT now(),
  "must_change_password" boolean NOT NULL DEFAULT false,
  "failed_login_attempts" int NOT NULL DEFAULT 0,
  "locked_until" timestamptz,
  "previous_hashes" jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE "user_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL,
  "jwt_id" varchar(255) UNIQUE NOT NULL,
  "status" session_status NOT NULL DEFAULT 'active',
  "auth_provider_type" auth_provider_type NOT NULL DEFAULT 'local',
  "ip_address" inet,
  "user_agent" text,
  "device_fingerprint" varchar(255),
  "mfa_verified" boolean NOT NULL DEFAULT false,
  "expires_at" timestamptz NOT NULL,
  "revoked_at" timestamptz,
  "revoked_reason" varchar(255),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE "refresh_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "session_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL,
  "token_hash" varchar(255) UNIQUE NOT NULL,
  "is_used" boolean NOT NULL DEFAULT false,
  "replaced_by" uuid,
  "expires_at" timestamptz NOT NULL,
  "used_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE "audit_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "event_type" audit_event_type NOT NULL,
  "actor_user_id" uuid,
  "actor_ip" inet,
  "actor_user_agent" text,
  "target_user_id" uuid,
  "target_role_id" uuid,
  "product_code" varchar(50),
  "resource_code" varchar(100),
  "resource_instance_id" varchar(255),
  "action_code" varchar(100),
  "permission_key" varchar(300),
  "decision" authorization_decision,
  "reason" text,
  "context_snapshot" jsonb,
  "occurred_at" timestamptz NOT NULL DEFAULT now()
);

-- Phase 1
CREATE TABLE "products" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "code" varchar(50) UNIQUE NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE "resources" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "product_id" uuid NOT NULL,
  "code" varchar(100) NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE "actions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "code" varchar(100) UNIQUE NOT NULL,
  "description" text,
  "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE "permissions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "product_id" uuid NOT NULL,
  "resource_id" uuid NOT NULL,
  "action_id" uuid NOT NULL,
  "permission_key" varchar(300) UNIQUE NOT NULL,
  "description" text,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE "roles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "status" role_status NOT NULL DEFAULT 'active',
  "is_system" boolean NOT NULL DEFAULT false,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "deleted_at" timestamptz
);

CREATE TABLE "role_permissions" (
  "role_id" uuid NOT NULL,
  "permission_id" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT now(),
  "assigned_by" uuid,
  PRIMARY KEY ("role_id", "permission_id")
);

CREATE TABLE "user_roles" (
  "user_id" uuid NOT NULL,
  "role_id" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT now(),
  "assigned_by" uuid,
  "expires_at" timestamptz,
  PRIMARY KEY ("user_id", "role_id")
);

-- Indexes
CREATE UNIQUE INDEX ON "tenants" ("slug");
CREATE INDEX ON "tenants" ("status");
CREATE UNIQUE INDEX ON "users" ("tenant_id", "email") WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX ON "users" ("tenant_id", "username") WHERE "deleted_at" IS NULL;
CREATE INDEX ON "user_sessions" ("user_id");
CREATE INDEX ON "user_sessions" ("tenant_id");
CREATE INDEX ON "user_sessions" ("status");
CREATE INDEX ON "refresh_tokens" ("session_id");
CREATE INDEX ON "refresh_tokens" ("user_id");
CREATE INDEX ON "audit_logs" ("tenant_id");
CREATE INDEX ON "audit_logs" ("event_type");
CREATE INDEX ON "audit_logs" ("occurred_at");
CREATE UNIQUE INDEX ON "resources" ("product_id", "code");
CREATE INDEX ON "permissions" ("product_id");
CREATE INDEX ON "permissions" ("permission_key");
CREATE UNIQUE INDEX ON "roles" ("tenant_id", "name") WHERE "deleted_at" IS NULL;

-- Foreign keys (phase 0+1 only)
ALTER TABLE "users" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id");
ALTER TABLE "user_credentials" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id");
ALTER TABLE "user_sessions" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id");
ALTER TABLE "user_sessions" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id");
ALTER TABLE "refresh_tokens" ADD FOREIGN KEY ("session_id") REFERENCES "user_sessions" ("id");
ALTER TABLE "refresh_tokens" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id");
ALTER TABLE "refresh_tokens" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id");
ALTER TABLE "refresh_tokens" ADD FOREIGN KEY ("replaced_by") REFERENCES "refresh_tokens" ("id");
ALTER TABLE "audit_logs" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id");
ALTER TABLE "audit_logs" ADD FOREIGN KEY ("actor_user_id") REFERENCES "users" ("id");
ALTER TABLE "audit_logs" ADD FOREIGN KEY ("target_user_id") REFERENCES "users" ("id");
ALTER TABLE "audit_logs" ADD FOREIGN KEY ("target_role_id") REFERENCES "roles" ("id");
ALTER TABLE "resources" ADD FOREIGN KEY ("product_id") REFERENCES "products" ("id");
ALTER TABLE "permissions" ADD FOREIGN KEY ("product_id") REFERENCES "products" ("id");
ALTER TABLE "permissions" ADD FOREIGN KEY ("resource_id") REFERENCES "resources" ("id");
ALTER TABLE "permissions" ADD FOREIGN KEY ("action_id") REFERENCES "actions" ("id");
ALTER TABLE "roles" ADD FOREIGN KEY ("tenant_id") REFERENCES "tenants" ("id");
ALTER TABLE "role_permissions" ADD FOREIGN KEY ("role_id") REFERENCES "roles" ("id");
ALTER TABLE "role_permissions" ADD FOREIGN KEY ("permission_id") REFERENCES "permissions" ("id");
ALTER TABLE "role_permissions" ADD FOREIGN KEY ("assigned_by") REFERENCES "users" ("id");
ALTER TABLE "user_roles" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id");
ALTER TABLE "user_roles" ADD FOREIGN KEY ("role_id") REFERENCES "roles" ("id");
ALTER TABLE "user_roles" ADD FOREIGN KEY ("assigned_by") REFERENCES "users" ("id");
