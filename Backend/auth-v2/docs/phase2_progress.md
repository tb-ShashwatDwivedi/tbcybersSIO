# CyberSIO Auth/RBAC — Implementation Progress

**Last updated:** 2026-09-23  
**Service:** `cybersio-auth-new` — unified IAM / RBAC backend for CyberSIO SaaS

---

## Project status (summary)

- Express.js backend scaffolded and running (`npm run dev` / `npm start`)
- Full IAM schema (37 tables) applied on startup via `src/database/pool.js` — no runtime `.sql` file loading
- Core Phases **P0–P2** APIs implemented; P3+ tables exist in schema but logic is partial or deferred
- Platform tenant + SUPER_ADMIN seeded on first boot (`PLATFORM_TENANT_SLUG=platform`)
- Permissions seeded from RBAC catalog (tbSIEM, tbSOAR, CyberSIO) — IAM uses `cybersio.*` keys
- Swagger/OpenAPI docs available at `/api-docs` (non-production)
- Jest test suites passing (app-error, http-response, swagger)

---

## Architecture

- **Stack:** Node.js (ESM), Express, PostgreSQL (`pg`), raw SQL, Argon2, JWT, Helmet, CORS, rate limiting
- **Pattern:** `routes → controllers → services → repositories` (single route file: `src/routes/index.js`)
- **Database:** HA connection pool in `src/database/pool.js` with primary/secondary failover support
- **Multi-tenant:** `tenant_id` on tenant-scoped tables; tenant resolved from JWT / request context
- **No ORM** — parameterized, schema-qualified queries (`cybersio.*` via `PGSCHEMA`)

---

## Database & bootstrap

- [x] Full schema DDL in `pool.js` `tables` array (~256 idempotent statements: types, tables, indexes, FKs)
- [x] `migrations` array in `pool.js` for future incremental schema changes (empty, with example)
- [x] `qualifySchema()` — runtime schema name from `PGSCHEMA` env var
- [x] Idempotent seeds on every startup (`bootstrap.js` → permissions + defaults)
- [x] Generator script: `scripts/generate-pool-schema.js` (regenerate from `docs/artifacts/new_cybersio_schema.sql`)
- [x] Transaction helper: `withTransaction()` for atomic writes
- [x] Reference schema & phased plan in `docs/artifacts/`

---

## Authentication (P0)

- [x] `POST /api/auth/login` — email + password, tenant from user email, Argon2 verify
- [x] `POST /api/auth/refresh` — refresh token rotation with reuse detection
- [x] `POST /api/auth/logout` — session revoke
- [x] `GET /api/auth/me` — current user + effective permissions
- [x] JWT access + opaque refresh tokens; sessions in `user_sessions` / `refresh_tokens`
- [x] Failed login / auth events written to `audit_logs`
- [ ] MFA login flow (`mfa_settings`, `mfa_challenges` — tables only)
- [ ] LDAP / OIDC / SAML providers (`auth_providers` — tables only)

---

## IAM APIs (CRUD)

| Module | Endpoints | RBAC guard (`cybersio.*`) | Status |
|--------|-----------|------------------------|--------|
| Health | `GET /api/health` | — | Done |
| Tenants | `GET/POST/PATCH/DELETE /api/tenants` | `tenant.*` | Done |
| Users | `GET/POST/PATCH/DELETE /api/users` | `user.*` | Done |
| Roles | `GET/POST/PATCH/DELETE /api/roles` | `role.*` | Done |
| Permissions | `GET /api/permissions` | `permission.read` | Done |
| Groups | `GET/POST/PATCH/DELETE /api/groups` | `group.*` | Done |
| Profiles | `GET/POST/PATCH/DELETE /api/profiles` | `profile.*` | Done |
| Scopes | `GET/POST/PATCH/DELETE /api/scopes` | `scope.*` | Done (CRUD) |
| Policies | `GET/POST/PATCH/DELETE /api/policies` | `policy.*` | Done (CRUD) |
| Authorization | `POST /api/authorization/evaluate` | `authorization.read` | Done (RBAC only) |
| Audit logs | `GET /api/audit-logs` | `audit_log.read` | Done |

---

## RBAC & authorization

- [x] Global permission catalog: `products` → `resources` → `actions` → `permissions`
- [x] Tenant-scoped roles with `role_permissions` assignment (via role create/update)
- [x] Direct user roles (`user_roles`) on user create
- [x] Group role inheritance (`group_roles` + `user_groups`)
- [x] Profile role inheritance (`profile_roles` + `user_profiles`)
- [x] Effective permission resolver: union of user + group + profile roles
- [x] `requirePermission()` middleware on protected routes
- [x] `permission_key` format: `{product}.{resource}.{action}` (e.g. `cybersio.user.read`)
- [ ] Full ABAC policy evaluation at authorize time (policies stored; engine not wired)
- [ ] Scope enforcement in authorization (scopes CRUD exists; not evaluated on access)
- [ ] `_own` / `_any` ownership checks via `resource_instance_attributes.owner_user_id`
- [ ] API route registry (`api_routes`, `api_route_permissions`) — deferred

---

## Security & middleware

- [x] `authenticate` — JWT validation, session check
- [x] `requirePermission` — RBAC gate per route
- [x] `tenant-context` — tenant isolation from token
- [x] `request-id` — correlation ID per request
- [x] Centralized `error-handler` + `AppError` hierarchy
- [x] Rate limiting on login/refresh (100 req / 15 min)
- [x] Helmet + CORS + JSON body limit

---

## Seeding & defaults

- [x] Permission catalog seed from `docs/artifacts/rbac_permissions` (tbSIEM, tbSOAR, CyberSIO + IAM resources under `cybersio`)
- [x] Platform tenant: `platform` (slug via `PLATFORM_TENANT_SLUG`; legacy `default` still supported for sync)
- [x] Platform admin: `admin` / `ChangeMe123!` with `SUPER_ADMIN` role + all `cybersio.*` permissions (incl. `cybersio.tenant.*`)
- [x] Legacy `tbiam.*` permissions purged on startup
- [x] Idempotent — safe to run on every server start

---

## Tenant & bootstrap flow (diagrams)

### 1. Server startup → platform tenant → SUPER_ADMIN

Runs once on first boot (skipped if platform tenant slug already exists).

```text
Server start (pool.js initReady)
    │
    ├─► Apply schema (tables + migrations)
    │
    ├─► Seed global permission catalog
    │       tbsiem.*, tbsoar.*, cybersio.* (IAM + product UI)
    │
    ├─► purgeLegacyTbiamPermissions()  — remove deprecated tbiam.*
    │
    ├─► seedDefaults()  [only if platform tenant missing]
    │       tenants  slug=platform, settings.is_platform=true
    │       roles    SUPER_ADMIN → all cybersio.* (incl. cybersio.tenant.*)
    │       users    admin + credentials + user_roles
    │
    └─► syncPlatformSuperAdminPermissions()  — backfill new cybersio.* on SUPER_ADMIN
```

### 2. Login → session → API (any tenant)

Every user belongs to **one tenant**. Login uses globally unique **email**; tenant resolves from user row.

```text
POST /api/auth/login  { email, password }
    │
    ├─► Resolve tenants by slug ──► reject if missing / not active
    │
    ├─► Resolve user by global email ──► load tenant from user.tenant_id ──► verify user_credentials
    │
    ├─► Create user_sessions + refresh_tokens
    │
    └─► Return JWT { sub, tenantId, username }
            │
            ▼
Protected API request  (Authorization: Bearer <accessToken>)
    │
    ├─► authenticate middleware ──► load user + tenantId from JWT
    │
    ├─► requirePermission ──► resolve effective permissions for (userId, tenantId)
    │       user_roles ∪ group_roles ∪ profile_roles → role_permissions → permission_key
    │
    └─► Controller runs in tenant scope (queries always filter by tenant_id)
```

### 3. Platform hierarchy: platform super admin → customer tenants → tenant admins

```text
┌─────────────────────────────────────────────────────────────────────────┐
│  GLOBAL CATALOG: tbsiem.* │ tbsoar.* │ cybersio.* (permissions)         │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
        ┌───────────────────────────┴───────────────────────────┐
        ▼                                                         ▼
┌───────────────────────┐                         ┌───────────────────────┐
│ PLATFORM TENANT       │                         │ CUSTOMER TENANT       │
│ slug: platform        │   POST /api/tenants     │ slug: acme-corp       │
│ settings.is_platform  │ ───────────────────────►│ TENANT_ADMIN role     │
├───────────────────────┤                         ├───────────────────────┤
│ SUPER_ADMIN           │                         │ users, roles, groups  │
│  all cybersio.*       │                         │ cybersio.* EXCEPT     │
│  incl. tenant.*       │                         │  cybersio.tenant.*    │
│ user: admin           │                         │ optional bootstrap    │
└───────────────────────┘                         │ admin on create       │
                                                  └───────────────────────┘
```

### 4. Role capabilities

```text
SUPER_ADMIN (platform tenant)
    ├─► POST /api/tenants     create/suspend customer tenants
    ├─► GET  /api/tenants     list all tenants
    └─► full cybersio.* IAM inside platform tenant

TENANT_ADMIN (customer tenant)
    ├─► POST /api/users, /roles, /groups, /profiles  (own tenant only)
    ├─► GET  /api/permissions
    └─► NO cybersio.tenant.* — cannot create other tenants
```

---

## Documentation

- [x] OpenAPI 3.0 spec: `src/docs/openapi.js` (~all endpoints documented)
- [x] Swagger UI: `/api-docs` + `/api-docs.json` (disabled in production)
- [x] Figma → API mapping: `docs/artifacts/auth-v2-master.md (Part C)`
- [x] Phased rollout plan: `docs/artifacts/auth-v2-master.md (Part B)`
- [x] Full schema reference: `docs/artifacts/new_cybersio_schema.sql`

---

## Tests

- [x] `app-error.test.js` — error classes
- [x] `http-response.test.js` — response helpers
- [x] `swagger.test.js` — OpenAPI + Swagger UI routes
- [ ] Integration tests for auth flow / RBAC (not yet)

---

## Tooling & scripts

- [x] `scripts/scaffold-backend.sh` — directory layout generator
- [x] `scripts/generate-pool-schema.js` — sync `pool.js` schema from SQL reference
- [x] `npm run dev` — watch mode
- [x] `npm test` — Jest

---

## Not started / deferred

- [ ] MFA (TOTP, challenges, enforced login step)
- [ ] External identity providers (LDAP, OIDC, SAML) per tenant
- [ ] JIT provisioning rules
- [ ] Service accounts + API key auth (gateway has legacy version)
- [ ] Access requests (Figma Requests page)
- [ ] Platform / product licensing (discussed; lives in gateway today)
- [ ] Gateway migration / cutover from `dist-api-gateway`
- [ ] `access_requests` table & API
- [ ] Role assignment on user update (only on create today)
- [ ] User ↔ group / profile membership assignment APIs (read on user detail; limited write)

---

## Environment variables

| Variable | Purpose |
|----------|---------|
| `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` | PostgreSQL |
| `PGSCHEMA` | Schema name (default: `cybersio`) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Token signing |
| `JWT_ACCESS_TTL_SECONDS`, `JWT_REFRESH_TTL_SECONDS` | Token lifetimes |
| `DEFAULT_TENANT_SLUG`, `DEFAULT_ADMIN_*` | Bootstrap admin |
| `CORS_ORIGIN`, `LOG_DIR`, `LOG_LEVEL`, `PORT` | Runtime config |

---

## Phased plan alignment

| Phase | Capability | Backend status |
|-------|------------|----------------|
| **P0** | Multitenancy, users, sessions, audit | **Done** |
| **P1** | RBAC core (roles, permissions, catalog) | **Done** |
| **P2** | Profiles (many per user, profile_roles) | **Done** (CRUD + inheritance) |
| **P3** | MFA | Schema only |
| **P4+** | Scopes, ABAC policies, service accounts, IdP | Partial / deferred |


# CyberSIO Auth/RBAC — Implementation Progress

**Last updated:** 2026-09-23  
**Service:** `cybersio-auth-new` — unified IAM / RBAC backend for CyberSIO SaaS

---

## Project status (summary)

- Express.js backend scaffolded and running (`npm run dev` / `npm start`)
- Full IAM schema (37 tables) applied on startup via `src/database/pool.js` — no runtime `.sql` file loading
- Core Phases **P0–P2** APIs implemented; P3+ tables exist in schema but logic is partial or deferred
- Platform tenant + SUPER_ADMIN seeded on first boot (`PLATFORM_TENANT_SLUG=platform`)
- Permissions seeded from RBAC catalog (tbSIEM, tbSOAR, CyberSIO) — IAM uses `cybersio.*` keys
- Swagger/OpenAPI docs available at `/api-docs` (non-production)
- Jest test suites passing (app-error, http-response, swagger)

---

## Architecture

- **Stack:** Node.js (ESM), Express, PostgreSQL (`pg`), raw SQL, Argon2, JWT, Helmet, CORS, rate limiting
- **Pattern:** `routes → controllers → services → repositories` (single route file: `src/routes/index.js`)
- **Database:** HA connection pool in `src/database/pool.js` with primary/secondary failover support
- **Multi-tenant:** `tenant_id` on tenant-scoped tables; tenant resolved from JWT / request context
- **No ORM** — parameterized, schema-qualified queries (`cybersio.*` via `PGSCHEMA`)

---

## Database & bootstrap

- [x] Full schema DDL in `pool.js` `tables` array (~256 idempotent statements: types, tables, indexes, FKs)
- [x] `migrations` array in `pool.js` for future incremental schema changes (empty, with example)
- [x] `qualifySchema()` — runtime schema name from `PGSCHEMA` env var
- [x] Idempotent seeds on every startup (`bootstrap.js` → permissions + defaults)
- [x] Generator script: `scripts/generate-pool-schema.js` (regenerate from `docs/artifacts/new_cybersio_schema.sql`)
- [x] Transaction helper: `withTransaction()` for atomic writes
- [x] Reference schema & phased plan in `docs/artifacts/`

---

## Authentication (P0)

- [x] `POST /api/auth/login` — email + password, tenant from user email, Argon2 verify
- [x] `POST /api/auth/refresh` — refresh token rotation with reuse detection
- [x] `POST /api/auth/logout` — session revoke
- [x] `GET /api/auth/me` — current user + effective permissions
- [x] JWT access + opaque refresh tokens; sessions in `user_sessions` / `refresh_tokens`
- [x] Failed login / auth events written to `audit_logs`
- [ ] MFA login flow (`mfa_settings`, `mfa_challenges` — tables only)
- [ ] LDAP / OIDC / SAML providers (`auth_providers` — tables only)

---

## IAM APIs (CRUD)

| Module | Endpoints | RBAC guard (`cybersio.*`) | Status |
|--------|-----------|------------------------|--------|
| Health | `GET /api/health` | — | Done |
| Tenants | `GET/POST/PATCH/DELETE /api/tenants` | `tenant.*` | Done |
| Users | `GET/POST/PATCH/DELETE /api/users` | `user.*` | Done |
| Roles | `GET/POST/PATCH/DELETE /api/roles` | `role.*` | Done |
| Permissions | `GET /api/permissions` | `permission.read` | Done |
| Groups | `GET/POST/PATCH/DELETE /api/groups` | `group.*` | Done |
| Profiles | `GET/POST/PATCH/DELETE /api/profiles` | `profile.*` | Done |
| Scopes | `GET/POST/PATCH/DELETE /api/scopes` | `scope.*` | Done (CRUD) |
| Policies | `GET/POST/PATCH/DELETE /api/policies` | `policy.*` | Done (CRUD) |
| Authorization | `POST /api/authorization/evaluate` | `authorization.read` | Done (RBAC only) |
| Audit logs | `GET /api/audit-logs` | `audit_log.read` | Done |

---

## RBAC & authorization

- [x] Global permission catalog: `products` → `resources` → `actions` → `permissions`
- [x] Tenant-scoped roles with `role_permissions` assignment (via role create/update)
- [x] Direct user roles (`user_roles`) on user create
- [x] Group role inheritance (`group_roles` + `user_groups`)
- [x] Profile role inheritance (`profile_roles` + `user_profiles`)
- [x] Effective permission resolver: union of user + group + profile roles
- [x] `requirePermission()` middleware on protected routes
- [x] `permission_key` format: `{product}.{resource}.{action}` (e.g. `cybersio.user.read`)
- [ ] Full ABAC policy evaluation at authorize time (policies stored; engine not wired)
- [ ] Scope enforcement in authorization (scopes CRUD exists; not evaluated on access)
- [ ] `_own` / `_any` ownership checks via `resource_instance_attributes.owner_user_id`
- [ ] API route registry (`api_routes`, `api_route_permissions`) — deferred

---

## Security & middleware

- [x] `authenticate` — JWT validation, session check
- [x] `requirePermission` — RBAC gate per route
- [x] `tenant-context` — tenant isolation from token
- [x] `request-id` — correlation ID per request
- [x] Centralized `error-handler` + `AppError` hierarchy
- [x] Rate limiting on login/refresh (100 req / 15 min)
- [x] Helmet + CORS + JSON body limit

---

## Seeding & defaults

- [x] Permission catalog seed from `docs/artifacts/rbac_permissions` (tbSIEM, tbSOAR, CyberSIO + IAM resources under `cybersio`)
- [x] Platform tenant: `platform` (slug via `PLATFORM_TENANT_SLUG`; legacy `default` still supported for sync)
- [x] Platform admin: `admin` / `ChangeMe123!` with `SUPER_ADMIN` role + all `cybersio.*` permissions (incl. `cybersio.tenant.*`)
- [x] Legacy `tbiam.*` permissions purged on startup
- [x] Idempotent — safe to run on every server start

---

## Tenant & bootstrap flow (diagrams)

### 1. Server startup → platform tenant → SUPER_ADMIN

Runs once on first boot (skipped if platform tenant slug already exists).

```text
Server start (pool.js initReady)
    │
    ├─► Apply schema (tables + migrations)
    │
    ├─► Seed global permission catalog
    │       tbsiem.*, tbsoar.*, cybersio.* (IAM + product UI)
    │
    ├─► purgeLegacyTbiamPermissions()  — remove deprecated tbiam.*
    │
    ├─► seedDefaults()  [only if platform tenant missing]
    │       tenants  slug=platform, settings.is_platform=true
    │       roles    SUPER_ADMIN → all cybersio.* (incl. cybersio.tenant.*)
    │       users    admin + credentials + user_roles
    │
    └─► syncPlatformSuperAdminPermissions()  — backfill new cybersio.* on SUPER_ADMIN
```

### 2. Login → session → API (any tenant)

Every user belongs to **one tenant**. Login uses globally unique **email**; tenant resolves from user row.

```text
POST /api/auth/login  { email, password }
    │
    ├─► Resolve tenants by slug ──► reject if missing / not active
    │
    ├─► Resolve user by global email ──► load tenant from user.tenant_id ──► verify user_credentials
    │
    ├─► Create user_sessions + refresh_tokens
    │
    └─► Return JWT { sub, tenantId, username }
            │
            ▼
Protected API request  (Authorization: Bearer <accessToken>)
    │
    ├─► authenticate middleware ──► load user + tenantId from JWT
    │
    ├─► requirePermission ──► resolve effective permissions for (userId, tenantId)
    │       user_roles ∪ group_roles ∪ profile_roles → role_permissions → permission_key
    │
    └─► Controller runs in tenant scope (queries always filter by tenant_id)
```

### 3. Platform hierarchy: platform super admin → customer tenants → tenant admins

```text
┌─────────────────────────────────────────────────────────────────────────┐
│  GLOBAL CATALOG: tbsiem.* │ tbsoar.* │ cybersio.* (permissions)         │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
        ┌───────────────────────────┴───────────────────────────┐
        ▼                                                         ▼
┌───────────────────────┐                         ┌───────────────────────┐
│ PLATFORM TENANT       │                         │ CUSTOMER TENANT       │
│ slug: platform        │   POST /api/tenants     │ slug: acme-corp       │
│ settings.is_platform  │ ───────────────────────►│ TENANT_ADMIN role     │
├───────────────────────┤                         ├───────────────────────┤
│ SUPER_ADMIN           │                         │ users, roles, groups  │
│  all cybersio.*       │                         │ cybersio.* EXCEPT     │
│  incl. tenant.*       │                         │  cybersio.tenant.*    │
│ user: admin           │                         │ optional bootstrap    │
└───────────────────────┘                         │ admin on create       │
                                                  └───────────────────────┘
```

### 4. Role capabilities

```text
SUPER_ADMIN (platform tenant)
    ├─► POST /api/tenants     create/suspend customer tenants
    ├─► GET  /api/tenants     list all tenants
    └─► full cybersio.* IAM inside platform tenant

TENANT_ADMIN (customer tenant)
    ├─► POST /api/users, /roles, /groups, /profiles  (own tenant only)
    ├─► GET  /api/permissions
    └─► NO cybersio.tenant.* — cannot create other tenants
```

---

## Documentation

- [x] OpenAPI 3.0 spec: `src/docs/openapi.js` (~all endpoints documented)
- [x] Swagger UI: `/api-docs` + `/api-docs.json` (disabled in production)
- [x] Figma → API mapping: `docs/artifacts/auth-v2-master.md (Part C)`
- [x] Phased rollout plan: `docs/artifacts/auth-v2-master.md (Part B)`
- [x] Full schema reference: `docs/artifacts/new_cybersio_schema.sql`

---

## Tests

- [x] `app-error.test.js` — error classes
- [x] `http-response.test.js` — response helpers
- [x] `swagger.test.js` — OpenAPI + Swagger UI routes
- [ ] Integration tests for auth flow / RBAC (not yet)

---

## Tooling & scripts

- [x] `scripts/scaffold-backend.sh` — directory layout generator
- [x] `scripts/generate-pool-schema.js` — sync `pool.js` schema from SQL reference
- [x] `npm run dev` — watch mode
- [x] `npm test` — Jest

---

## Not started / deferred

- [ ] MFA (TOTP, challenges, enforced login step)
- [ ] External identity providers (LDAP, OIDC, SAML) per tenant
- [ ] JIT provisioning rules
- [ ] Service accounts + API key auth (gateway has legacy version)
- [ ] Access requests (Figma Requests page)
- [ ] Platform / product licensing (discussed; lives in gateway today)
- [ ] Gateway migration / cutover from `dist-api-gateway`
- [ ] `access_requests` table & API
- [ ] Role assignment on user update (only on create today)
- [ ] User ↔ group / profile membership assignment APIs (read on user detail; limited write)

---

## Environment variables

| Variable | Purpose |
|----------|---------|
| `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` | PostgreSQL |
| `PGSCHEMA` | Schema name (default: `cybersio`) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Token signing |
| `JWT_ACCESS_TTL_SECONDS`, `JWT_REFRESH_TTL_SECONDS` | Token lifetimes |
| `DEFAULT_TENANT_SLUG`, `DEFAULT_ADMIN_*` | Bootstrap admin |
| `CORS_ORIGIN`, `LOG_DIR`, `LOG_LEVEL`, `PORT` | Runtime config |

---

## Phased plan alignment

| Phase | Capability | Backend status |
|-------|------------|----------------|
| **P0** | Multitenancy, users, sessions, audit | **Done** |
| **P1** | RBAC core (roles, permissions, catalog) | **Done** |
| **P2** | Profiles (many per user, profile_roles) | **Done** (CRUD + inheritance) |
| **P3** | MFA | Schema only |
| **P4+** | Scopes, ABAC policies, service accounts, IdP | Partial / deferred |

