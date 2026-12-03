# CyberSIO Auth/RBAC — Implementation Progress

**Last updated:** 2026-12-02  

### 2026-12-02 — Work Architecture reverse-engineering (Auth v2)
- Generated `Work_Architecture_CyberSIO_Auth_v2.xlsx` (index, 17 feature worksheets, evidence index) via `scripts/generate_work_architecture_workbook.py`.
- Playwright MCP screenshots embedded in diagram sections (`docs/architecture-workbook/png/*.png`); Mermaid sources kept under `docs/architecture-workbook/mermaid/`.
- Supporting MD: `CyberSIO_Auth_v2_*.md` in service root.

**Last updated:** 2026-11-17  

### 2026-11-17 — License routes in OpenAPI
- Added **License** tag, schemas, and all `/v2/api/licenses*` paths to `src/docs/openapi.js` (SUPER_ADMIN + optional `tenantId` query).
- `swagger.test.js` asserts `/v2/api/licenses` is documented.

### 2026-11-17 — RBAC bugs (excl. permission product filter)
- **Permissions inactive filter:** `permission.controller.list` uses `parsePermissionIncludeDisabled` (`inactive` → disabled rows).
- **My Profile roles:** tb-rbac `Profile.jsx` refetches `GET /v2/api/auth/me` on mount.
- **SUPER_ADMIN lockout:** `assertSuperAdminRetention` on user role/status update + delete (platform tenant); fixed `userHasNamedRole` SQL typo (`SELECT 1p`).

### 2026-11-13 — platform-super-admin.js restore
- Added missing `src/lib/platform-super-admin.js` (SUPER_ADMIN guards for roles/groups/profiles and user visibility).
- `userHasNamedRole` on user repository; `findRolesByIds` now returns `name` for role-id guard.

 ### 2026-11-13 — Unit test case sheet rechecked
- Re-ran Jest. 26 suites / 103 tests passed. Suites that import `src/lib/platform-super-admin.js` cannot load because that file is missing (`platform-super-admin`, `profile.service`, `user-get`, `user-update-roles`, `swagger`). `role-system-update` aborts when `role.service` pulls in the database pool.
- Updated `unit_test_ cases/tb-Cybersio_Unit_Test_Case_21102026.csv`: passing cases are **Done**; rows with no assertion are **Not covered**; rows whose suite cannot run are **Blocked**. Added UTC-101–UTC-140 for super-admin evaluate, audit actor snapshot, and the other passing suites.

### 2026-11-13 — SUPER_ADMIN full catalog + flow notes
- `SUPER_ADMIN` now receives **all enabled catalog permissions** (all products) on seed + every `syncPlatformSuperAdminPermissions()` run (`grantAllEnabledPermissionsToRole`).
- `/authorization/evaluate` treats `SUPER_ADMIN` like route middleware (allow any product key).
- **Flow review (start → end):** Bootstrap order is sound (schema → catalog → license products → platform seed → super-admin sync). Gaps that remain intentional/deferred: ABAC policies and scopes are not enforced at authorize time; `requirePermission` still short-circuits on role name (DB grants should match for `/auth/me`). Login doc diagram still mentions `tenantSlug` but API rejects it (email-only).

### 2026-11-13 — Implicit state machine inventory
- Documented in agent chat: auth session/refresh/OTP/reset/credential lockout, IAM entity lifecycles, LDAP sync & external identity, license status, and schema-only/deferred FSMs (policy MFA/APPROVAL, `session_status=expired`, token reuse).

### 2026-11-13 — Audit username on export / list
- Verified: `GET /audit-logs` returned only `actor_user_id` (no join); `recordAudit` did not denormalize username into `context_snapshot` (unlike `license_audit_log`).
- Fix: join actor user on list; snapshot `actorUsername`/`actorDisplayName`/`actorEmail` from `req.user`; log successful `export`-permission routes on response `finish`; `formatAuditLogMessage` falls back to snapshot actor.

**Last updated (prior):** 2026-09-23  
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
- [x] Generator script: `scripts/generate-pool-schema.js` (regenerate from `new_docs/new_cybersio_schema.sql`)
- [x] Transaction helper: `withTransaction()` for atomic writes
- [x] Reference schema & phased plan in `new_docs/`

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

- [x] Permission catalog seed from `new_docs/rbac_permissions` (tbSIEM, tbSOAR, CyberSIO + IAM resources under `cybersio`)
- [x] Platform tenant: `platform` (slug via `PLATFORM_TENANT_SLUG`; legacy `default` still supported for sync)
- [x] Platform admin: `admin` / `ChangeMe123!` with `SUPER_ADMIN` role + **all enabled catalog permissions** (every product)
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
    │       roles    SUPER_ADMIN → all enabled catalog permissions (all products)
    │       users    admin + credentials + user_roles
    │
    └─► syncPlatformSuperAdminPermissions()  — backfill new catalog keys on SUPER_ADMIN
```

### 2. Login → session → API (any tenant)

Every user belongs to **one tenant**. Login uses globally unique **email**; tenant resolves from user row.

```text
POST /api/auth/login  { email, password }
    │
    ├─► Resolve user by global email ──► load tenant from user.tenant_id ──► reject if tenant inactive
    │
    ├─► Platform license check (skipped for SUPER_ADMIN) ──► verify user_credentials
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
│  full catalog (products)│                         │ cybersio.* EXCEPT     │
│                         │                         │  cybersio.tenant.*    │
│ user: admin           │                         │ optional bootstrap    │
└───────────────────────┘                         │ admin on create       │
                                                  └───────────────────────┘
```

### 4. Role capabilities

```text
SUPER_ADMIN (platform tenant)
    ├─► POST /api/tenants     create/suspend customer tenants
    ├─► GET  /api/tenants     list all tenants
    └─► full IAM + all product permissions inside platform tenant

TENANT_ADMIN (customer tenant)
    ├─► POST /api/users, /roles, /groups, /profiles  (own tenant only)
    ├─► GET  /api/permissions
    └─► NO cybersio.tenant.* — cannot create other tenants
```

---

## Documentation

- [x] OpenAPI 3.0 spec: `src/docs/openapi.js` (~all endpoints documented)
- [x] Swagger UI: `/api-docs` + `/api-docs.json` (disabled in production)
- [x] Figma → API mapping: `new_docs/figma-api-mapping.md`
- [x] Phased rollout plan: `new_docs/auth_rbac_service_phased_approach.md`
- [x] Full schema reference: `new_docs/new_cybersio_schema.sql`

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
