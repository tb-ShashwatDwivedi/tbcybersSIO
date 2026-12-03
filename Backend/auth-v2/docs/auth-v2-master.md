# CyberSIO auth-v2 — Master Documentation

> Single consolidated guide: architecture figures, phased rollout, Figma mapping, Notification Engine, RBAC FRS implementation spec, and artifact index.  
> **Updated:** 2026-12-03 (merged `new_docs/` + `docs/architecture-workbook/`).

### Quick navigation

| Part | Contents |
|------|----------|
| A | Runtime architecture (diagrams) |
| B | Phased rollout plan |
| C | Figma → API mapping |
| D | Notification Engine API |
| E | RBAC / authorization implementation spec |
| F | SQL, DBML, permission seed, legacy gateway snapshots |

---

## Part A — Runtime architecture

Evidence-backed figures (auth-v2 `src/`). PNG sources live under `docs/diagrams/`.

### System context

Frontend → API Gateway → auth-v2; PostgreSQL, Notification Engine, tbPAM, LDAP.

![System context](diagrams/01-system-overview.png)

### Login sequence

POST /v2/api/auth/login.

![Login sequence](diagrams/02-login-sequence.png)

### Token validation

Bearer / cookie access token on protected routes.

![Token validation](diagrams/03-token-validation.png)

### Refresh flow

POST /v2/api/auth/refresh with rotation.

![Refresh flow](diagrams/04-refresh.png)

### Session states

Server-side session lifecycle.

![Session states](diagrams/05-session-states.png)

### RBAC resolution

Roles, profiles, permissions → authorization.

![RBAC resolution](diagrams/10-rbac.png)


---

## Part B — CyberSIO Auth/RBAC Service — Phased Rollout Plan

**Date:** 2026-09-12  
**Full schema reference:** `docs/artifacts/auth_rbac_service.dbml`  
**Source requirements:** `docs/artifacts/cybersio_rbac_cursor_implementation_spec.md`  
**Current gateway:** `Backend/dist-api-gateway/`
   
> Terminology: **Auth/RBAC Service** = this new unified service.  
> **tbIAM** = separate CyberSIO product (Keycloak/OIDC in `.env` as `IAM_*`). Not the same thing.

---

## 1. Executive Summary

The full DBML schema has **36 tables**. That is correct for the long-term SaaS target, but **you do not need all of it on day one**.

### Build now (Phases 0–4)

| Priority | Capability | Tables |
|----------|------------|--------|
| **P0** | Multitenancy foundation | `tenants`, `users`, `user_credentials`, `user_sessions`, `refresh_tokens`, `audit_logs` |
| **P1** | RBAC core | `products`, `resources`, `actions`, `permissions`, `roles`, `role_permissions`, `user_roles` |
| **P2** | Profiles (many per user) | `profiles`, `user_profiles`, `profile_roles` |
| **P3** | MFA | `mfa_settings`, `mfa_challenges` |

### Defer (Phases 5+)

| Deferred | Why wait |
|----------|----------|
| ABAC (`policies`, `user_attributes`, `resource_*_attributes`) | You said not needed now |
| API route registry (`api_routes`, `api_route_permissions`) | Product middleware can call `authorize(product, resource, action)` directly |
| Scopes (`authorization_scopes`, `role_scopes`, `user_scope_overrides`) | Object-level restrictions; needed for PAM asset scoping later |
| Service accounts | Gateway already has `service_accounts` + `api_keys`; migrate when M2M auth moves to Auth/RBAC service |
| OIDC/SAML/LDAP providers in DB | Phase 5; today LDAP is `.env` JSON, OIDC is `IAM_*` env vars |
| JIT provisioning rules | After external identity tables exist |

**Phase 0–4 = 18 tables.** The rest stay in the full DBML as the north-star schema.

---

## 2. Schema Review (Honest)

### What is solid for Phase 0–4

- **`tenant_id` on every tenant-scoped table** — correct SaaS model.
- **Global permission catalog** (`products` → `resources` → `actions` → `permissions`) — tenants compose roles from a shared catalog; no per-tenant permission sprawl.
- **Roles are tenant-scoped** — `SOC_ANALYST` in tenant A ≠ tenant B.
- **Sessions server-side** (`user_sessions.jwt_id`) — matches gateway pattern today; revocation works immediately.
- **MFA split** (`mfa_settings` + `mfa_challenges`) — cleaner than MFA columns on `users` (current gateway approach).

### What to simplify or defer in implementation

| Table / concept | Verdict |
|-----------------|---------|
| `service_accounts` + `service_account_credentials` + `service_account_roles` | **Defer.** Gateway already has equivalent tables. |
| `user_scope_overrides` | **Defer.** Scope/ABAC feature. |
| `authorization_scopes` + `role_scopes` | **Defer.** Needed when PAM/tbSOAR object restrictions matter. |
| `policies` + ABAC tables | **Defer.** Explicitly out of scope for now. |
| `api_routes` + bindings | **Defer.** Middleware passes `product.resource.action` directly. |
| `user_attributes` | **Defer.** ABAC only. |
| `jit_provisioning_rules` | **Defer until LDAP/OIDC in DB.** |
| `group_roles` / `groups` | **Phase 5** if LDAP group→role mapping is required early; else after core RBAC works. |

### Profiles — resolved: many per user

**Decision:** Users can hold **multiple profiles** (matches gateway `profile_user_mapping`).

**Today in gateway** (`db.js`):

```text
profile(profile_name, product_name)        -- e.g. tbsoar + l1_user
profile_user_mapping(user_id, profile_id)  -- many profiles per user
```

**New schema:**

```text
profiles(tenant_id, product_id, name, attributes)
user_profiles(user_id, profile_id)         -- many-to-many
profile_roles(profile_id, role_id)         -- each profile grants roles
```

| | Gateway | New schema |
|--|---------|------------|
| Scope | Per product | Per tenant + optional `product_id` |
| Cardinality | Many per user | Many per user (`user_profiles`) |
| Role inheritance | Implicit via product UX | Explicit via `profile_roles` |

**Phase 2 migration:** Gateway `profile` rows → `profiles` (map `product_name` → `product_id`). `profile_user_mapping` → `user_profiles` 1:1. Seed `profile_roles` from known role patterns per profile tier.

---

## 3. What Are Profiles, Service Accounts, and User Scope Overrides?

### Profiles (`profiles` + `user_profiles` + `profile_roles`)

**What they are:** Named **authorization bundles** — a user can hold **multiple** profiles (e.g. different product contexts).

**What they do:**

1. Link users to profiles via `user_profiles` (many-to-many).
2. Each profile grants roles via `profile_roles`.
3. Carry **metadata** in `profiles.attributes` and optional `product_id` (tbsoar, tbpam, etc.).
4. Changing a profile's roles updates every user who has that profile.

**Example:**

```text
Profile: "l1_user" (tenant: acme, product: tbsoar)
  profile_roles → SOC_ANALYST role

Profile: "operator" (tenant: acme, product: tbpam)
  profile_roles → PAM_OPERATOR role

User: alice@acme.com
  user_profiles → [l1_user/tbsoar, operator/tbpam]
  Effective roles = union of all profile_roles ∪ user_roles ∪ group_roles
```

**Why you need them now:** Gateway already uses product profiles for tbSOAR. The new model generalizes that into tenant-aware role inheritance — cleaner for SaaS than duplicating role assignments per user.

**What they are NOT:** They are not permissions. `SOC-L1-Analyst` is not `tbsiem.alert.read`. The profile → role → permission chain must stay explicit.

---

### Service accounts (`service_accounts` + `service_account_credentials` + `service_account_roles`)

**What they are:** **Non-human identities** for machine-to-machine access — microservices, sync jobs, CI pipelines, internal integrations.

**What they do:**

1. Authenticate with **API key** (`key_id` + secret) instead of username/password + JWT session.
2. Get **roles** via `service_account_roles` — same permission model as users.
3. Appear in **audit logs** as `actor_service_account_id` (who did this automated action?).

**CyberSIO examples:**

| Use case | Today | With service accounts |
|----------|-------|------------------------|
| tbPAM user sync queue | Gateway `internalAuth` middleware | Dedicated SA with `tbpam.user.sync` permission |
| License cron job | Runs inside gateway | SA calling license APIs |
| tb-rbac admin API from automation | Shared admin JWT | Scoped SA with only `cyb.admin` permissions |

**Why defer:** Gateway **already has** `service_accounts` + `api_keys` (no `tenant_id`, no RBAC roles). Moving them is a **lift-and-shift** in Phase 7+, not a blocker for human user login + RBAC.

**Brutal honesty:** If you build service accounts in the new service before migrating gateway's tables, you will have **two** service account systems. Pick one owner and migrate once.

---

### User scope overrides (`user_scope_overrides`)

**What they are:** Per-user **exceptions** to role-defined access boundaries — the "WHERE" dimension, not the "WHAT" dimension.

**What they do:**

| `effect` | Meaning |
|----------|---------|
| `ALLOW` | User can access resources **outside** their role's normal scope |
| `DENY` | User is **blocked** from resources their role would otherwise allow |

**Example (PAM — future Phase 6):**

```text
Role PAM_OPERATOR has permission: tbpam.connection.connect
Role scope: asset_ids = [server-10, server-11]

user_scope_overrides:
  user=bob, scope=server-99-only, effect=ALLOW
  → Bob can also connect to server-99 (one-off contractor access)

  user=carol, scope=server-10, effect=DENY
  → Carol has the role but is explicitly blocked from server-10
```

**Why defer:** Scopes are useless without `authorization_scopes` + `role_scopes` + object-level authorization in product APIs. That is ABAC/scope territory. For Phase 0–4, **permission check only** (`has permission_key?` → ALLOW/DENY) is enough.

**Brutal honesty:** This table is an operational foot-gun if used heavily (hundreds of per-user overrides). Prefer `group_roles` and `profile_roles` for the 95% case. Keep overrides for break-glass and contractor edge cases.

---

## 4. Current Gateway vs New Service (from `.env` + `db.js`)

### What stays in API Gateway

| Concern | Evidence in gateway |
|---------|---------------------|
| Routing / proxy | `TBSIEM_SERVICE_URL`, `TBPAM_SERVICE_URL`, … in `.env` |
| Rate limiting | `RATE_LIMIT_*` |
| TLS | `HTTPS_CERT`, `HTTPS_KEY` |
| License enforcement | `LICENSE_HMAC_SECRET`, `product_licenses` |
| Circuit breaker / HA targets | `SERVICE_*_TIMEOUT_MS`, `LOAD_BALANCE_STRATEGY` |
| CORS | `ALLOWED_ORIGINS` |

### What moves to Auth/RBAC Service

| Concern | Today | Target |
|---------|-------|--------|
| Users / credentials | `users`, `user_credentials` in gateway DB | Auth/RBAC DB, `tenant_id` |
| Sessions / JWT | `user_sessions`, `JWT_SECRET` in gateway | Auth/RBAC issues tokens; gateway validates signature + calls introspection OR trusts short-lived JWT |
| Roles | `roles`, `user_roles` (INT ids, no tenant) | `roles`, `user_roles` (UUID, tenant-scoped) |
| MFA | Columns on `users` + `modules/mfa/` | `mfa_settings`, `mfa_challenges` |
| LDAP | `LDAP_CONFIGS` JSON in `.env` | `auth_providers` (provider_type=ldap) per tenant |
| OIDC/SSO | `IAM_*` env vars → Keycloak | `auth_providers` (provider_type=oidc) — **tbIAM product stays separate**; Auth/RBAC consumes it as an IdP |
| RBAC checks | `RBAC_SERVICE_URL` → old Casbin service | Native permission resolver in Auth/RBAC service |
| Profiles | `profile`, `profile_user_mapping` (product-scoped) | `profiles`, `user_profiles`, `profile_roles` |

### Database topology (Phase 0)

```text
┌─────────────────────┐         ┌──────────────────────────────┐
│  API Gateway        │         │  Auth/RBAC Service           │
│  (dist-api-gateway) │ ──HTTP──│  (new service, port TBD)      │
│                     │         │                              │
│  - proxy only       │         │  - login, sessions, MFA      │
│  - license          │         │  - users, roles, permissions │
│  - rate limit       │         │  - authorize()               │
└─────────┬───────────┘         └──────────────┬───────────────┘
          │                                    │
          ▼                                    ▼
   gateway_db (postgres)              auth_rbac_db (postgres)
   - licenses                         - tenants, users, roles
   - product_licenses                 - permissions, sessions
   - cybersio_audit_logs (gateway)    - audit_logs (auth events)
```

**Shared DB is a later consolidation option.** For Phase 0, a **separate database** (`auth_rbac` or schema `auth`) reduces migration risk. Gateway stops writing users/roles; reads go through Auth/RBAC APIs.

### Env vars that change

| Current `.env` | Phase 0–4 action |
|----------------|------------------|
| `PGHOST`, `PGDATABASE` | Gateway keeps its DB; Auth/RBAC gets `AUTH_PG*` vars |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Move to Auth/RBAC; gateway gets `AUTH_SERVICE_URL` + optional `JWT_PUBLIC_KEY` for validation |
| `RBAC_SERVICE_URL` | Replace with `AUTH_RBAC_SERVICE_URL` (same service does auth + RBAC) |
| `LDAP_CONFIGS` | Phase 5: migrate JSON → `auth_providers` rows per tenant |
| `IAM_*` | Phase 5: OIDC provider config in `auth_providers`; gateway drops SSO callback handlers gradually |
| `MAX_CONCURRENT_SESSIONS` | Move to `tenants.settings` or Auth/RBAC config |

---

## 5. Phased Implementation

### Phase 0 — Multitenancy + Identity Foundation

**Goal:** Tenants exist. Users belong to tenants. Sessions work. Gateway stops owning user data.

**Tables to create:**

```text
tenants
users
user_credentials
user_sessions
refresh_tokens
audit_logs (subset of event types: auth + user lifecycle)
```

**Deliverables:**

- [ ] New Auth/RBAC service skeleton (Express, same patterns as gateway)
- [ ] Migrations for Phase 0 tables
- [ ] Seed: one `default` tenant for existing single-tenant installs
- [ ] APIs: `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`
- [ ] JWT claims: `sub`, `tenant_id`, `session_id`, `jti` — **no permission list in token** (per FRS §30)
- [ ] Gateway: proxy `/api/auth/*` → Auth/RBAC service (or strip gateway auth routes)
- [ ] Data migration: gateway `users` → `users` + `user_credentials` with `tenant_id = default`

**Explicitly NOT in Phase 0:**

- Roles, permissions, profiles, MFA, LDAP, OIDC

**Exit criteria:**

- Local login works end-to-end through gateway → Auth/RBAC
- Session revoke on logout works
- `tenant_id` present on every user row
- Cross-tenant request with wrong `tenant_id` → 403

---

### Phase 1 — Permissions + Roles (RBAC Core)

**Goal:** Atomic permissions. Tenant roles. User role assignment. Basic `authorize()` check.

**Tables to add:**

```text
products
resources
actions
permissions
roles
role_permissions
user_roles
```

**Deliverables:**

- [ ] Seed global catalog: tbSIEM, tbSOAR, tbPAM, tbNAC, tbSyslog, patch, tbVA (+ initial resources/actions from FRS §6)
- [ ] Seed system roles per tenant: `super_admin`, `admin`, `user` (map from gateway `roles` table)
- [ ] APIs: CRUD roles, assign permissions to role, assign role to user
- [ ] `GET /api/v1/authorization/check?product=&resource=&action=`
- [ ] `POST /api/v1/authorization/evaluate` (body: product, resource, action)
- [ ] Permission resolver: `user → roles → role_permissions → permission_key`
- [ ] Migrate gateway `user_roles` / `roles` → new tables (name mapping doc)
- [ ] Deprecate `RBAC_SERVICE_URL` Casbin service for permission checks
- [ ] `tb-rbac` frontend: point to new APIs

**Authorization logic (Phase 1 only):**

```text
1. Validate session / JWT
2. Resolve tenant_id (must match user's tenant)
3. Resolve effective roles (user_roles only — no groups/profiles yet)
4. Resolve effective permissions
5. Match permission_key
6. ALLOW or DENY
7. Audit
```

**No scope. No ABAC. No MFA gate on authorize (MFA is Phase 3).**

**Exit criteria:**

- Scenario 1 & 2 from FRS §52 pass (valid RBAC + missing permission)
- Role assignment change → next request reflects new permissions (no stale cache bypass)
- `tb-rbac` Roles UI works against new service

---

### Phase 2 — Profiles

**Goal:** Profile-based role inheritance. Migrate gateway product profiles.

**Tables to add:**

```text
profiles          -- requires products from Phase 1 (product_id FK)
user_profiles     -- many-to-many user ↔ profile
profile_roles
```

**Deliverables:**

- [ ] APIs: CRUD profiles, assign roles to profile, assign/unassign profiles to user (bulk per product, like gateway `mapUsersToProfile`)
- [ ] Effective role resolution: `user_roles ∪ profile_roles(via user_profiles) ∪ group_roles` (groups in Phase 5)
- [ ] Migration script: gateway `profile` → `profiles`, `profile_user_mapping` → `user_profiles` (direct 1:1)
- [ ] Seed `profile_roles` for existing tiers: `l1_user`, `l2_user`, `soc_manager` (tbsoar)
- [ ] `GET /auth/me` returns `profiles[]` + effective permissions (for frontend UX)

**Exit criteria:**

- User with multiple profiles inherits union of all profile roles
- Replacing a user's tbsoar profile does not remove their tbpam profile
- Changing profile_roles updates all users with that profile on next request

---

### Phase 3 — MFA

**Goal:** TOTP enrollment, login step-up, session `mfa_verified` flag.

**Tables to add:**

```text
mfa_settings
mfa_challenges
```

**Deliverables:**

- [ ] Port gateway `modules/mfa/` logic to Auth/RBAC service (same crypto: `ENCRYPTION_KEY`, otplib)
- [ ] APIs: enroll, verify, disable (admin), challenge/verify during login
- [ ] `user_sessions.mfa_verified` — set after successful challenge
- [ ] Tenant-level `tenants.settings.mfa_required` for mandatory MFA
- [ ] Migration: `users.totp_*` columns → `mfa_settings` rows
- [ ] Notification engine integration stays gateway-side or moves with MFA service (`.env`: `NOTIFICATION_ENGINE_*`)

**MFA in Phase 3 is authentication step-up only.** Policy-driven MFA (`policies` effect=MFA) is Phase 6.

**Exit criteria:**

- Enroll TOTP → login requires OTP → session marked `mfa_verified`
- Admin can reset MFA for a user
- MFA secrets never in audit logs

---

### Phase 4 — Groups + LDAP Identity (Optional next)

**Goal:** LDAP login moves from `.env` to per-tenant `auth_providers`. Group → role mapping.

**Tables:**

```text
auth_providers
external_identities
groups
user_groups
group_roles
jit_provisioning_rules (optional)
```

**Maps from gateway `.env`:**

```text
LDAP_CONFIGS[].id        → auth_providers.name + config
LDAP_DEFAULT_ROLE        → jit_provisioning_rules or default role assignment
LDAP_USE_GROUP_ROLE_MAPPING → group_roles + jit rules
```

**Exit criteria:**

- LDAP login via Auth/RBAC (gateway proxies)
- AD group `SOC-Analysts` → CyberSIO group → role assignment

---

### Phase 5 — OIDC / SAML (tbIAM as IdP)

**Tables:** reuse `auth_providers`, `external_identities`

**Maps from gateway `.env`:**

```text
IAM_BASE_URL, IAM_REALM_CLIENTS → auth_providers (oidc)
sso_users / sso_user_sessions   → users + external_identities + user_sessions
```

**Note:** tbIAM remains a **product**. Auth/RBAC treats it as an external OIDC provider, same as Azure AD would be.

---

### Phase 6 — Scopes (Object-level authorization)

**Tables:**

```text
authorization_scopes
role_scopes
user_scope_overrides
```

**When:** PAM connection restrictions, SOAR playbook asset eligibility, cross-tenant object checks.

---

### Phase 7 — ABAC + Policies

**Tables:**

```text
policies
user_attributes
resource_type_attributes
resource_instance_attributes
```

**When:** Clearance levels, criticality checks, approval/MFA as policy outcomes.

---

### Phase 8 — API Route Registry

**Tables:**

```text
api_routes
api_route_permissions
api_route_policies
```

**When:** Central route catalog needed for gateway-level enforcement or auto-generated API docs with auth metadata.

---

### Phase 9 — Service Accounts (M2M)

**Tables:**

```text
service_accounts
service_account_credentials
service_account_roles
```

**When:** Migrate gateway `service_accounts` + `api_keys`; assign RBAC roles to automation principals.

---

## 6. Phase 0–4 Table Checklist (Quick Reference)

```text
PHASE 0 (6 tables)
  tenants
  users
  user_credentials
  user_sessions
  refresh_tokens
  audit_logs

PHASE 1 (+7 tables = 13 total)
  products
  resources
  actions
  permissions
  roles
  role_permissions
  user_roles

PHASE 2 (+3 tables = 16 total)
  profiles
  user_profiles
  profile_roles

PHASE 3 (+2 tables = 18 total)
  mfa_settings
  mfa_challenges

── STOP HERE for MVP ──

PHASE 4+ (remaining 19 tables in full schema)
  auth_providers, external_identities, groups, user_groups, group_roles,
  jit_provisioning_rules, authorization_scopes, role_scopes, user_scope_overrides,
  user_attributes, resource_type_attributes, resource_instance_attributes,
  policies, api_routes, api_route_permissions, api_route_policies,
  service_accounts, service_account_credentials, service_account_roles
```

---

## 7. Risks and Mitigations

| Risk | Mitigation |
|------|------------|
| Profile migration | `profile` + `profile_user_mapping` maps 1:1 to `profiles` + `user_profiles`; seed `profile_roles` separately |
| Dual DB during transition | Gateway reads users via Auth/RBAC API only; no dual-writes |
| Stale permissions in cache | Invalidate on role/permission change; short JWT TTL (15m matches current `JWT_EXPIRES_IN=150m` — consider shortening) |
| LDAP secrets in `.env` today | Phase 4 moves to `auth_providers.config` encrypted at app layer |
| `JWT_SECRET=supersecretkey` in `.env` | Rotate on cutover; use asymmetric JWT (RS256) for gateway validation without shared secret |
| Old Casbin RBAC still running | Phase 1 exit = disable `RBAC_SERVICE_URL` proxy for permission checks |

---

## 8. Suggested Next Step

1. **Approve** Phase 0–3 scope (profiles: many per user — confirmed).
3. **Create** `auth_rbac_phase0.sql` migration with only Phase 0 tables.
4. **Scaffold** Auth/RBAC service repo/folder under `Backend/` (alongside `dist-api-gateway`).

Once approved, invoke the **writing-plans** skill for Phase 0 implementation tasks.

---

## Part C — Figma → Backend API Mapping

| Figma Screen | Resource | API Endpoints | Permission (cybersio) | Tables | Audit Event |
|---|---|---|---|---|---|
| Users | user | GET/POST/PATCH/DELETE `/api/users` | user.read/create/update/delete | users, user_credentials, user_roles | USER_* |
| Groups | group | GET/POST/PATCH/DELETE `/api/groups` | group.* | groups, user_groups, group_roles | — |
| Profiles | profile | GET/POST/PATCH/DELETE `/api/profiles` | profile.* | profiles, user_profiles, profile_roles | — |
| Roles | role | GET/POST/PATCH/DELETE `/api/roles` | role.* | roles, role_permissions, user_roles | ROLE_* |
| Permissions | permission | GET `/api/permissions` | permission.read | permissions, products, resources, actions | — |
| Scopes | scope | GET/POST/PATCH/DELETE `/api/scopes` | scope.* | authorization_scopes, role_scopes | SCOPE_* |
| Policies | policy | GET/POST/PATCH/DELETE `/api/policies` | policy.* | policies | POLICY_* |
| Access Evaluation | authorization | POST `/api/authorization/evaluate` | authorization.read | audit_logs | AUTHORIZATION_* |
| Authorization Logs / Audit | audit_log | GET `/api/audit-logs` | audit_log.read | audit_logs | — |
| Login (implicit) | auth | POST `/api/auth/login`, `/refresh`, `/logout`, GET `/me` | — | user_sessions, refresh_tokens | AUTHENTICATION_* |
| Tenants (platform) | tenant | GET/POST/PATCH/DELETE `/api/tenants` | tenant.* | tenants, roles, users | TENANT_* |

---

## Part D — Notification Engine — Brief API Reference

Service root: `notification-engine` (Express). Default port: **9443** (HTTPS when `certs/server.key` and `certs/server.cert` exist; otherwise HTTP).

## Common

### Authentication

All routes under `/notifications` require header:

```http
X-API-Key: <key from API_KEYS env>
```

| Status | Body |
|--------|------|
| 401 | `{ "success": false, "message": "Unauthorized" }` |
| 503 | `{ "success": false, "message": "API keys are not configured" }` |

### Response envelope

**Success**

```json
{
  "success": true,
  "message": "…",
  "data": { }
}
```

**Error**

```json
{
  "success": false,
  "message": "…",
  "error": [ ]
}
```

`error` is optional (e.g. validation details: `{ "path": "field", "message": "…" }`).

---

## Health (no API key)

### `GET /health`

**Response 200**

```json
{
  "status": "OK",
  "timestamp": "2026-10-14T06:00:00.000Z"
}
```

---

## Email configuration

### `GET /notifications/emailSetup`

**Response 200**

```json
{
  "success": true,
  "message": "Email configuration retrieved successfully",
  "data": {
    "email": {
      "smtp_provider": "outlook",
      "host": "smtp.office365.com",
      "port": 587,
      "username": "user@example.com",
      "from_address": "user@example.com",
      "from_name": "Alerts",
      "secure": false,
      "tls_mode": "starttls",
      "updated_at": "2026-10-01T07:11:31.199Z"
    }
  }
}
```

Password is never returned.

**Response 404**

```json
{
  "success": false,
  "message": "Email configuration not found"
}
```

### `POST /notifications/emailSetup`

**Content-Type:** `multipart/form-data` or `application/x-www-form-urlencoded` (parsed by `multer().none()`).

**Body:** flat fields, or nested `email` as object / JSON string.

**Request example (JSON shape; send as form fields or JSON if your client posts JSON before form middleware — typical clients use form fields):**

```json
{
  "smtp_provider": "custom",
  "host": "smtp.example.com",
  "port": 587,
  "secure": false,
  "tls_mode": "starttls",
  "username": "user@example.com",
  "password": "secret",
  "from_address": "noreply@example.com",
  "from_name": "Notification Engine"
}
```

| Field | Notes |
|-------|--------|
| `smtp_provider` | `gmail` \| `outlook` \| `custom` (default `gmail`) |
| `host` | Required for meaningful `custom` SMTP |
| `port` | 1–65535 (default `587`) |
| `tls_mode` / `tlsMode` | `ssl` \| `starttls` \| `opportunistic` \| `plain` |
| `require_tls` / `requireTls`, `ignore_tls` / `ignoreTls` | boolean |
| `username`, `password` | optional; either or both may be saved |
| `from_address`, `from_name` | optional; `from_address` defaults to `username` when set |

**Response 200**

```json
{
  "success": true,
  "message": "Email configuration saved successfully",
  "data": {
    "smtp_provider": "custom",
    "username": "user@example.com",
    "from_address": "noreply@example.com",
    "port": 587,
    "secure": false,
    "tls_mode": "starttls"
  }
}
```

**Response 400** — Joi validation

```json
{
  "success": false,
  "message": "Validation failed",
  "error": [
    { "path": "smtp_provider", "message": "…" }
  ]
}
```

**Response 400** — invalid `email` JSON string

```json
{
  "success": false,
  "message": "Invalid \"email\" JSON string"
}
```

---

## Send email

### `POST /notifications/emails`

**Content-Type:** `multipart/form-data` (supports file attachments).

**Fields**

| Field | Required | Notes |
|-------|----------|--------|
| `to` | yes | email, comma-separated list, or array (max 50) |
| `subject` | yes | 1–500 chars |
| `body` | yes | HTML; sanitized server-side |
| `cc`, `bcc` | no | same formats as `to` |
| `reply_to` / `replyTo` | no | email |
| `in_reply_to` / `inReplyTo` | no | Message-ID |
| `references` | no | space-separated Message-IDs |
| `message_id` / `messageId` | no | Message-ID |
| `priority` | no | `high` \| `normal` \| `low` |
| `attachments` | no | files (max 5 default; blocked dangerous extensions) |

**Request example (multipart fields)**

```
to=user@example.com
subject=Test
body=<p>Hello</p>
priority=normal
```

**Response 202** (default `EMAIL_SEND_ASYNC=true`)

```json
{
  "success": true,
  "message": "Email sent successfully",
  "data": {
    "mode": "async",
    "messageId": "<…@…>",
    "accepted": ["user@example.com"],
    "rejected": []
  }
}
```

**Response 200** (`EMAIL_SEND_ASYNC=false`)

```json
{
  "success": true,
  "message": "Email sent successfully",
  "data": {
    "messageId": "<…@…>",
    "accepted": ["user@example.com"],
    "rejected": []
  }
}
```

**Response 503** — no stored email config / missing credentials for send

```json
{
  "success": false,
  "message": "Email configuration not found. Please call /notifications/emailSetup first."
}
```

---

## SMS configuration

### `GET /notifications/smsSetup`

**Response 200**

```json
{
  "success": true,
  "message": "SMS configuration retrieved successfully",
  "data": {
    "sender_id": "+919876543210",
    "updated_at": "2026-10-01T07:11:31.199Z",
    "credentials": {
      "account_sid": "ACxxxxxxxx"
    }
  }
}
```

`auth_token` is never returned.

**Response 404**

```json
{
  "success": false,
  "message": "SMS configuration not found"
}
```

### `POST /notifications/smsSetup`

**Content-Type:** `application/json`

**Request**

```json
{
  "credentials": {
    "account_sid": "ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
    "auth_token": "your_auth_token"
  },
  "sender_id": "+919876543210"
}
```

`sender_id` must be E.164 (e.g. `+919876543210`).

**Response 200**

```json
{
  "success": true,
  "message": "SMS configuration saved successfully",
  "data": {
    "sender_id": "+919876543210"
  }
}
```

---

## Send SMS

### `POST /notifications/sms`

**Content-Type:** `application/json`

**Request**

```json
{
  "to": "+919876543210",
  "message": "Your alert text"
}
```

**Response 202**

```json
{
  "success": true,
  "message": "SMS accepted for delivery",
  "data": {
    "sid": "SMxxxxxxxx",
    "status": "queued"
  }
}
```

---

## Endpoint summary

| Method | Path | Auth | Body |
|--------|------|------|------|
| GET | `/health` | no | — |
| GET | `/notifications/emailSetup` | yes | — |
| POST | `/notifications/emailSetup` | yes | form / urlencoded |
| POST | `/notifications/emails` | yes | multipart |
| GET | `/notifications/smsSetup` | yes | — |
| POST | `/notifications/smsSetup` | yes | JSON |
| POST | `/notifications/sms` | yes | JSON |

Full detail: `notification-engine/docs/API_DOCUMENTATION.md`.

---

## Part E — CyberSIO RBAC & Authorization Layer

## Cursor IDE Implementation Specification

> **Purpose:** This document is the implementation-oriented
> specification for building the CyberSIO Identity, RBAC, ABAC, Policy,
> Scope, Authorization, API Enforcement, and Audit layer.
>
> **Source of truth:** CyberSIO RBAC & Authorization FRS dated
> 10-09-2026 and the provided CyberSIO Identity & Access Architecture
> diagram.

------------------------------------------------------------------------

# 1. Objective

Implement a centralized Identity & Access Management and Authorization
layer for CyberSIO.

The system must:

1.  Authenticate users through:

    -   Local DB
    -   AD/LDAP
    -   OIDC
    -   SAML

2.  Map external identities to CyberSIO users.

3.  Resolve tenant and user context.

4.  Associate users with:

    -   Groups
    -   Profiles
    -   Attributes
    -   Roles

5.  Resolve RBAC permissions.

6.  Represent permissions atomically as:

``` text
Product + Resource + Action
```

Canonical format:

``` text
product.resource.action
```

Example:

``` text
tbsoar.playbook.execute
```

7.  Evaluate resource and scope restrictions.

8.  Evaluate ABAC attributes and business/security policies.

9.  Produce a final authorization decision:

``` text
ALLOW
DENY
MFA
APPROVAL
```

10. Enforce the decision before a protected CyberSIO product resource is
    accessed.

11. Audit authorization-related activity.

------------------------------------------------------------------------

# 2. Architectural Principle

Authentication and authorization MUST remain separate concerns.

``` text
Authentication
    |
    v
Who is the user?
    |
    v
CyberSIO Identity
    |
    v
Authorization
    |
    +--> What can the user do?
    +--> On which resource?
    +--> Within which scope?
    +--> Under which contextual conditions?
```

AD/LDAP, OIDC, SAML, and Local DB establish identity.

The authorization layer determines access.

------------------------------------------------------------------------

# 3. High-Level Architecture

``` text
+----------------------+
|        User          |
| Admin / Analyst /    |
| Operator / Auditor   |
+----------+-----------+
           |
           | Login / API Request
           v
+----------------------+
|   CyberSIO Frontend  |
|      Web / API / CLI |
+----------+-----------+
           |
           | HTTPS
           v
+----------------------+
|      API Gateway     |
|----------------------|
| Routing              |
| Rate Limiting        |
| Token Validation     |
| Tenant Resolution    |
+----------+-----------+
           |
           v
========================================================
                 CYBERSIO IAM / AUTHORIZATION
========================================================

 Stage 1
+------------------------------------------------------+
| Authentication Service                               |
|                                                      |
| Local DB | AD/LDAP | OIDC/SAML IdP                  |
+-------------------------+----------------------------+
                          |
                          v
                  User Authenticated

 Stage 2
+------------------------------------------------------+
| Identity Mapping / JIT Provisioning                  |
|                                                      |
| External Identity                                    |
|        |                                             |
|        v                                             |
| Match Existing User?                                 |
|   Yes -> Map                                         |
|   No  -> JIT Provision                                |
|                                                      |
| Group / Attribute Mapping                            |
+-------------------------+----------------------------+
                          |
                          v
                    CyberSIO User

 Stage 3
+------------------------------------------------------+
| User / Tenant Context                                |
|                                                      |
| Tenant | Groups | Profile | Attributes               |
+-------------------------+----------------------------+
                          |
                          v

 Stage 4
+------------------------------------------------------+
| RBAC                                                 |
|                                                      |
| User                                                  |
|   |                                                  |
|   +--> Groups                                         |
|   +--> Profile                                        |
|          |                                            |
|          v                                            |
|        Roles                                          |
|          |                                            |
|          v                                            |
|      Permissions                                     |
+-------------------------+----------------------------+
                          |
                          v

 Stage 5
+------------------------------------------------------+
| Resource & Scope                                     |
|                                                      |
| Tenant Scope                                         |
| Product Scope                                        |
| Resource Scope                                       |
| Object / Asset Scope                                 |
+-------------------------+----------------------------+
                          |
                          v

 Stage 6
+------------------------------------------------------+
| ABAC Attributes                                      |
|                                                      |
| Subject      Resource       Environment              |
| Department   Criticality    Source IP                |
| Clearance    Environment    Time                     |
| Location     Owner          Device Trust             |
| Team         Classification MFA Status               |
+-------------------------+----------------------------+
                          |
                          v

 Stage 7
+------------------------------------------------------+
| Policy / Authorization Engine                        |
|                                                      |
| RBAC Permission                                      |
|       +                                              |
| Resource / Scope                                     |
|       +                                              |
| ABAC Attributes                                      |
|       +                                              |
| Security / Business Policies                          |
|       |                                              |
|       v                                              |
| Policy Evaluation                                    |
+-------------------------+----------------------------+
                          |
             +------------+------------+------------+
             |            |            |            |
             v            v            v            v
           ALLOW        DENY         MFA        APPROVAL

========================================================

                          |
                          v
                    Product API
                          |
                          v
                 Protected Resource
                          |
                          v
                    Audit Service
```

------------------------------------------------------------------------

# 4. Supported CyberSIO Products

The authorization model must be product-independent and extensible.

Initial products:

``` text
tbSIEM
tbSOAR
tbPAM
tbNAC
tbSyslog
Patch
VA
tbIAM
```

Do NOT hard-code authorization logic separately inside every product.

New products must be able to register:

``` text
Product
    |
    +--> Resources
          |
          +--> Actions
```

without redesigning the authorization model.

------------------------------------------------------------------------

# 5. Core Authorization Model

The fundamental relationship is:

``` text
USER
  |
  +--> GROUP
  |
  +--> PROFILE
  |
  +--> ATTRIBUTES
  |
  v
ROLE
  |
  v
PERMISSIONS
  |
  v
RESOURCE + SCOPE
  |
  v
POLICIES
  |
  v
POLICY / AUTHORIZATION ENGINE
  |
  v
ALLOW / DENY / MFA / APPROVAL
```

Important:

-   Roles are NOT permissions.
-   Roles aggregate permissions.
-   Permissions are atomic.
-   Scope is evaluated separately.
-   RBAC and ABAC work together.
-   Authentication is separate from authorization.
-   Tenant isolation must always be preserved.
-   Authorization decisions must be auditable.

------------------------------------------------------------------------

# 6. Permission Model

A permission consists of:

``` text
Product
Resource
Action
```

Canonical identifier:

``` text
product.resource.action
```

Example:

``` text
tbsoar.playbook.execute
```

## Initial Permission Catalog

  Product   Resource     Actions
  --------- ------------ ------------------------
  tbSIEM    Alert        READ, UPDATE, DELETE
  tbSOAR    Incident     READ, UPDATE
  tbSOAR    Playbook     EXECUTE, APPROVE
  tbPAM     Connection   READ, CONNECT, CREATE
  tbPAM     Credential   ROTATE
  tbNAC     Endpoint     READ, ISOLATE
  tbVA      Scan         READ, EXECUTE
  Patch     Patch        READ, DEPLOY, ROLLBACK

Examples:

``` text
tbsIEM.alert.read
tbsiem.alert.update
tbsiem.alert.delete

tbsoar.incident.read
tbsoar.incident.update

tbsoar.playbook.execute
tbsoar.playbook.approve

tbpam.connection.read
tbpam.connection.connect
tbpam.connection.create

tbpam.credential.rotate

tbnac.endpoint.read
tbnac.endpoint.isolate

tbva.scan.read
tbva.scan.execute

patch.patch.read
patch.patch.deploy
patch.patch.rollback
```

Use normalized lowercase canonical identifiers in APIs and storage.

------------------------------------------------------------------------

# 7. RBAC Design

## User

A CyberSIO user represents the internal identity after authentication
and identity mapping.

A user may have:

-   tenant
-   profile
-   groups
-   attributes
-   roles
-   external identity mappings

## Group

Groups can originate from:

-   Local DB
-   AD/LDAP
-   OIDC claims
-   SAML attributes

Groups may be mapped to CyberSIO roles.

## Profile

A profile represents authorization-related user context.

It may contain:

-   organizational information
-   authorization metadata
-   profile-specific attributes

## Role

A role is a collection of permissions.

Example:

``` text
SOC_ANALYST
    |
    +--> tbsiem.alert.read
    +--> tbsiem.alert.update
    +--> tbsoar.incident.read
    +--> tbsoar.incident.update
```

Do not make:

``` text
SOC_ANALYST
```

a permission.

Correct:

``` text
Role
  -> Permission
```

------------------------------------------------------------------------

# 8. Recommended Data Model

Use a relational model suitable for PostgreSQL.

## tenants

``` text
id
name
slug
status
created_at
updated_at
```

## users

``` text
id
tenant_id
username
email
status
profile_id
created_at
updated_at
```

## external_identities

``` text
id
user_id
provider_type
provider_id
external_subject
external_username
metadata
created_at
updated_at
```

Unique mapping should prevent the same external identity from being
mapped ambiguously.

Recommended uniqueness:

``` text
(provider_type, provider_id, external_subject)
```

------------------------------------------------------------------------

# 9. Groups

## groups

``` text
id
tenant_id
name
description
source
created_at
updated_at
```

## user_groups

``` text
user_id
group_id
```

Recommended unique constraint:

``` text
(user_id, group_id)
```

------------------------------------------------------------------------

# 10. Profiles

## profiles

``` text
id
tenant_id
name
description
attributes
created_at
updated_at
```

## user_profiles

``` text
user_id
profile_id
```

If the application requires exactly one profile per user, enforce that
at the database/application layer.

------------------------------------------------------------------------

# 11. Roles

## roles

``` text
id
tenant_id
name
description
status
created_at
updated_at
```

Examples:

``` text
SOC_ANALYST
SOC_ADMIN
PAM_OPERATOR
PAM_ADMIN
NAC_OPERATOR
VA_OPERATOR
PATCH_OPERATOR
AUDITOR
```

## user_roles

``` text
user_id
role_id
```

## group_roles

``` text
group_id
role_id
```

## profile_roles

``` text
profile_id
role_id
```

The effective roles of a user should be resolved from the supported
identity/group/profile relationships.

------------------------------------------------------------------------

# 12. Permissions

## permissions

``` text
id
product
resource
action
permission_key
description
created_at
updated_at
```

Recommended unique constraint:

``` text
(product, resource, action)
```

Recommended canonical key:

``` text
LOWER(product) || '.' || LOWER(resource) || '.' || LOWER(action)
```

Example:

``` text
tbsoar.playbook.execute
```

------------------------------------------------------------------------

# 13. Role Permissions

## role_permissions

``` text
role_id
permission_id
```

Recommended unique constraint:

``` text
(role_id, permission_id)
```

Effective permission resolution:

``` text
User
  |
  +--> Direct Roles
  +--> Group Roles
  +--> Profile Roles
           |
           v
        Roles
           |
           v
     Role Permissions
           |
           v
 Effective Permissions
```

------------------------------------------------------------------------

# 14. Resource and Scope Model

Permission and scope MUST be separate authorization dimensions.

A valid permission does not automatically mean access to every resource.

Supported scopes:

``` text
Tenant Scope
Product Scope
Resource Scope
Object / Asset Scope
```

Example:

``` text
Permission:
tbpam.connection.connect

Scope:
tenant = tenant-1
product = tbpam
resource = connection
asset_ids = [server-10, server-11]
```

The user can have the permission but still be denied access to:

``` text
server-99
```

if it is outside the user's permitted scope.

------------------------------------------------------------------------

# 15. Scope Data Model

Recommended generic model:

## authorization_scopes

``` text
id
tenant_id
scope_type
product
resource
object_type
object_id
conditions
created_at
updated_at
```

Possible scope types:

``` text
TENANT
PRODUCT
RESOURCE
OBJECT
ASSET
```

Avoid embedding product-specific scope tables into the core
authorization engine unless a product genuinely requires specialized
data.

The core engine should evaluate normalized scope context.

------------------------------------------------------------------------

# 16. ABAC Model

ABAC adds contextual conditions to RBAC.

Use three categories.

## Subject Attributes

``` text
department
clearance
location
team
```

## Resource Attributes

``` text
criticality
environment
owner
classification
```

## Environment Attributes

``` text
source_ip
time
device_trust
mfa_status
```

The architecture should allow additional attributes without changing the
policy engine schema.

Prefer JSONB or a normalized attribute model where appropriate.

------------------------------------------------------------------------

# 17. Policy Model

Policies represent business/security conditions.

A policy can evaluate:

``` text
RBAC permissions
+
Scope
+
Subject attributes
+
Resource attributes
+
Environment attributes
```

A policy may produce:

``` text
ALLOW
DENY
REQUIRE_MFA
REQUIRE_APPROVAL
```

------------------------------------------------------------------------

# 18. Policy Data Model

## policies

``` text
id
tenant_id
name
description
status
priority
effect
conditions
actions
created_at
updated_at
```

Possible effects:

``` text
ALLOW
DENY
MFA
APPROVAL
```

Store conditions in a structured representation.

Example:

``` json
{
  "all": [
    {
      "attribute": "subject.department",
      "operator": "equals",
      "value": "SOC"
    },
    {
      "attribute": "resource.criticality",
      "operator": "in",
      "value": ["HIGH", "CRITICAL"]
    }
  ]
}
```

Do not use arbitrary executable code as policy conditions.

------------------------------------------------------------------------

# 19. Authorization Request

Every protected request should be converted into a normalized
authorization request.

Example:

``` json
{
  "subject": {
    "userId": "user-123",
    "tenantId": "tenant-1",
    "groups": ["SOC-Analysts"],
    "roles": ["SOC_ANALYST"],
    "attributes": {
      "department": "SOC",
      "clearance": "HIGH",
      "location": "DELHI"
    }
  },
  "action": "execute",
  "product": "tbsoar",
  "resource": "playbook",
  "resourceId": "block-ip",
  "scope": {
    "tenantId": "tenant-1",
    "assetId": "endpoint-100"
  },
  "environment": {
    "sourceIp": "10.10.10.10",
    "deviceTrust": "TRUSTED",
    "mfaStatus": true
  }
}
```

------------------------------------------------------------------------

# 20. Authorization Engine

Create a central authorization service/engine.

Conceptually:

``` text
authorize(request)
    |
    +--> Validate identity
    |
    +--> Resolve tenant
    |
    +--> Load user context
    |
    +--> Resolve roles
    |
    +--> Resolve effective permissions
    |
    +--> Match Product/Resource/Action
    |
    +--> Evaluate scope
    |
    +--> Load applicable policies
    |
    +--> Evaluate ABAC
    |
    +--> Determine MFA / Approval
    |
    +--> Produce final decision
    |
    +--> Emit audit event
    |
    v
Decision
```

------------------------------------------------------------------------

# 21. Authorization Decision

Recommended normalized response:

``` json
{
  "decision": "ALLOW",
  "userId": "user-123",
  "tenantId": "tenant-1",
  "permission": "tbsoar.playbook.execute",
  "product": "tbsoar",
  "resource": "playbook",
  "action": "execute",
  "resourceId": "block-ip",
  "scopeMatched": true,
  "policyMatched": true,
  "requiresMfa": false,
  "requiresApproval": false,
  "reason": "Permission, scope and policy checks passed"
}
```

For denial:

``` json
{
  "decision": "DENY",
  "permission": "tbsoar.playbook.execute",
  "reason": "Required permission not assigned"
}
```

For MFA:

``` json
{
  "decision": "MFA",
  "reason": "Policy requires MFA"
}
```

For approval:

``` json
{
  "decision": "APPROVAL",
  "reason": "Policy requires approval"
}
```

------------------------------------------------------------------------

# 22. Evaluation Order

Use a deterministic evaluation pipeline.

Recommended order:

``` text
1. Authentication / Token Validation
2. Tenant Resolution
3. Identity Resolution
4. User Context Loading
5. Role Resolution
6. Permission Resolution
7. Permission Match
8. Resource Resolution
9. Scope Evaluation
10. ABAC Attribute Resolution
11. Policy Evaluation
12. MFA / Approval Evaluation
13. Final Decision
14. Audit
15. Product API Execution
```

If a mandatory earlier check fails, short-circuit where safe.

Example:

``` text
No valid JWT
    -> reject

User not found
    -> DENY

Permission missing
    -> DENY

Tenant mismatch
    -> DENY

Scope mismatch
    -> DENY

Policy requires MFA
    -> MFA

Policy requires approval
    -> APPROVAL

Everything passes
    -> ALLOW
```

------------------------------------------------------------------------

# 23. API Gateway

The API Gateway is responsible for:

``` text
HTTPS
Routing
Rate Limiting
JWT Validation
Tenant Resolution
```

The Gateway should NOT contain the complete authorization business
logic.

Keep authorization in the Authorization Service/Engine.

Flow:

``` text
Client
  |
  v
API Gateway
  |
  +--> Validate JWT
  |
  +--> Resolve tenant
  |
  v
Product API
  |
  v
Authorization Service
  |
  v
Decision
  |
  +--> DENY / MFA / APPROVAL
  |
  +--> ALLOW
          |
          v
     Business Logic
```

------------------------------------------------------------------------

# 24. Product API Enforcement

Every protected product API must enforce authorization before executing
the operation.

Preferred middleware/interceptor pattern:

``` text
HTTP Request
     |
     v
Authentication Middleware
     |
     v
Authorization Middleware
     |
     v
Product Controller
     |
     v
Service
     |
     v
Database / Resource
```

Do not rely only on frontend permission checks.

Frontend checks are for UX.

Backend authorization is the security boundary.

------------------------------------------------------------------------

# 25. Authorization Middleware

Example conceptual API:

``` typescript
authorize({
  product: "tbsoar",
  resource: "playbook",
  action: "execute",
  getResourceContext: async (req) => {
    return {
      resourceId: req.params.playbookId
    };
  }
});
```

Middleware should:

1.  Extract authenticated identity.
2.  Resolve tenant.
3.  Build authorization context.
4.  Call Authorization Service.
5.  Stop request if decision is DENY/MFA/APPROVAL.
6.  Continue only for ALLOW.

------------------------------------------------------------------------

# 26. Example: SOAR Playbook Execution

Request:

``` http
POST /tbsoar/playbooks/block-ip/execute
```

Required permission:

``` text
tbsoar.playbook.execute
```

User example:

``` text
External AD User
      |
      v
SOC-Analysts Group
      |
      v
SOC_ANALYST Role
      |
      +--> tbsiem.alert.read
      +--> tbsiem.alert.update
      +--> tbsoar.incident.read
      +--> tbsoar.incident.update
```

The user does NOT have:

``` text
tbsoar.playbook.execute
```

Therefore:

``` text
DENY
```

Even though the user has:

``` text
tbsoar.incident.read
tbsoar.incident.update
```

Those permissions must not implicitly grant playbook execution.

------------------------------------------------------------------------

# 27. SOAR Playbook Execution With Permission

If:

``` text
tbsoar.playbook.execute
```

is present, continue to:

``` text
Tenant Check
     |
     v
Scope Check
     |
     v
ABAC Check
     |
     v
Policy Check
```

Potential policy conditions:

``` text
Playbook approval required
Target restrictions
Asset eligibility
MFA requirement
Department
Clearance
Device trust
Source IP
Time
```

Possible result:

``` text
ALLOW
DENY
MFA
APPROVAL
```

------------------------------------------------------------------------

# 28. Authentication Flow

The authentication flow is:

``` text
User
 |
 v
CyberSIO Login
 |
 v
Authentication Service
 |
 +--> Local DB
 |
 +--> AD/LDAP
 |
 +--> OIDC
 |
 +--> SAML IdP
 |
 v
User Authenticated
 |
 v
Identity Mapping
 |
 v
CyberSIO User
 |
 v
Create Session
 |
 v
JWT Token
 |
 v
CyberSIO UI
```

Authentication providers should be implemented behind a common
interface.

Conceptually:

``` typescript
interface AuthenticationProvider {
  authenticate(credentials: unknown): Promise<ExternalIdentity>;
}
```

Implementations:

``` text
LocalAuthenticationProvider
LdapAuthenticationProvider
OidcAuthenticationProvider
SamlAuthenticationProvider
```

------------------------------------------------------------------------

# 29. Identity Mapping / JIT Provisioning

After successful external authentication:

``` text
External Identity
       |
       v
Find Existing CyberSIO User
       |
   +---+---+
   |       |
  YES      NO
   |       |
   v       v
 Map      JIT Provision
   |       |
   +---+---+
       |
       v
 CyberSIO User
       |
       v
 Group / Attribute Mapping
```

The mapping must support:

``` text
External Subject
External Username
Email
Groups
Attributes
Provider
Provider Tenant / Issuer
```

JIT provisioning should not silently create unrestricted access.

New users must receive only explicitly configured roles/groups/profile
mappings.

------------------------------------------------------------------------

# 30. JWT Requirements

JWT should contain enough information to establish the authenticated
identity, but avoid putting the complete permission set into the token
unless there is a strong reason.

Recommended claims:

``` json
{
  "sub": "user-123",
  "tenant_id": "tenant-1",
  "session_id": "session-123",
  "auth_provider": "oidc",
  "iat": 0,
  "exp": 0
}
```

Treat the database/authorization service as the source of truth for
current permissions.

This avoids stale permissions remaining valid until token expiration.

------------------------------------------------------------------------

# 31. Tenant Isolation

Tenant isolation is mandatory.

Every authorization evaluation must have tenant context.

At minimum:

``` text
JWT tenant
+
Resolved user tenant
+
Requested resource tenant
```

must be consistent.

Example:

``` text
User tenant = tenant-A
Requested resource tenant = tenant-B
```

Result:

``` text
DENY
```

Never allow a user to access another tenant merely because they possess
a matching permission.

------------------------------------------------------------------------

# 32. Audit Service

Every authorization-related decision should be auditable.

Audit data should support:

``` text
Who
What
When
Tenant
Resource
Action
Decision
Policy
Reason
```

Recommended audit record:

``` json
{
  "timestamp": "2026-09-10T12:00:00Z",
  "tenantId": "tenant-1",
  "userId": "user-123",
  "product": "tbsoar",
  "resource": "playbook",
  "resourceId": "block-ip",
  "action": "execute",
  "permission": "tbsoar.playbook.execute",
  "decision": "ALLOW",
  "policyId": "policy-123",
  "sourceIp": "10.10.10.10"
}
```

Do not log secrets, passwords, credentials, JWTs, or sensitive
authentication material.

------------------------------------------------------------------------

# 33. Audit Architecture

``` text
Product API
     |
     v
Authorization Service
     |
     v
Authorization Decision
     |
     +--------------------+
     |                    |
     v                    v
Product Resource       Audit Service
                           |
                           v
                      Audit Storage
```

Audit should capture both successful and denied authorization attempts
where practical.

------------------------------------------------------------------------

# 34. Suggested Backend Module Structure

Adapt this to the existing CyberSIO backend rather than blindly creating
a parallel architecture.

``` text
src/
├── modules/
│   ├── authentication/
│   │   ├── providers/
│   │   │   ├── local/
│   │   │   ├── ldap/
│   │   │   ├── oidc/
│   │   │   └── saml/
│   │   ├── authentication.service
│   │   └── authentication.controller
│   │
│   ├── identity/
│   │   ├── identity.service
│   │   ├── identity-mapping.service
│   │   └── jit-provisioning.service
│   │
│   ├── tenants/
│   │   └── tenant-context.service
│   │
│   ├── users/
│   │   ├── user.service
│   │   └── profile.service
│   │
│   ├── groups/
│   │   └── group.service
│   │
│   ├── roles/
│   │   ├── role.service
│   │   └── role-assignment.service
│   │
│   ├── permissions/
│   │   ├── permission.service
│   │   └── permission-resolver.service
│   │
│   ├── scopes/
│   │   └── scope.service
│   │
│   ├── policies/
│   │   ├── policy.service
│   │   └── policy-evaluator.service
│   │
│   ├── authorization/
│   │   ├── authorization.service
│   │   ├── authorization-engine.service
│   │   ├── authorization-context.service
│   │   └── authorization-middleware
│   │
│   └── audit/
│       ├── audit.service
│       └── audit.repository
│
├── middleware/
├── guards/
├── common/
└── config/
```

If the current repository already has equivalent modules, reuse them
instead of duplicating functionality.

------------------------------------------------------------------------

# 35. Core Interfaces

## Authorization Service

``` typescript
interface AuthorizationService {
  authorize(
    request: AuthorizationRequest
  ): Promise<AuthorizationDecision>;
}
```

## Authorization Request

``` typescript
interface AuthorizationRequest {
  subject: SubjectContext;
  tenantId: string;
  product: string;
  resource: string;
  action: string;
  resourceId?: string;
  scope?: ScopeContext;
  environment?: EnvironmentContext;
}
```

## Subject Context

``` typescript
interface SubjectContext {
  userId: string;
  tenantId: string;
  groups: string[];
  roles: string[];
  profile?: ProfileContext;
  attributes: Record<string, unknown>;
}
```

## Resource Context

``` typescript
interface ResourceContext {
  product: string;
  resource: string;
  resourceId?: string;
  attributes: Record<string, unknown>;
}
```

## Environment Context

``` typescript
interface EnvironmentContext {
  sourceIp?: string;
  timestamp: string;
  deviceTrust?: string;
  mfaStatus?: boolean;
}
```

## Authorization Decision

``` typescript
type AuthorizationDecisionType =
  | "ALLOW"
  | "DENY"
  | "MFA"
  | "APPROVAL";

interface AuthorizationDecision {
  decision: AuthorizationDecisionType;
  reason: string;
  permission?: string;
  matchedPolicies?: string[];
  scopeMatched?: boolean;
}
```

------------------------------------------------------------------------

# 36. Permission Resolver

The permission resolver should answer:

``` text
Does this user's effective permission set contain:
<Product>.<Resource>.<Action> ?
```

Example:

``` typescript
permissionResolver.hasPermission(
  userId,
  "tbsoar",
  "playbook",
  "execute"
);
```

Internally:

``` text
User
  |
  v
Roles
  |
  v
Role Permissions
  |
  v
Permission Key
  |
  v
tbsoar.playbook.execute
```

Do not implement permission checks using hard-coded conditions such as:

``` typescript
if (user.role === "SOC_ANALYST") ...
```

Use permissions instead.

------------------------------------------------------------------------

# 37. Scope Resolver

The scope resolver must answer:

``` text
Can this subject perform this operation on this resource/object within the current tenant and scope?
```

Example:

``` text
Permission:
tbpam.connection.connect

Requested:
connection = server-99

Allowed scope:
server-10
server-11

Result:
DENY
```

------------------------------------------------------------------------

# 38. Policy Evaluator

The policy evaluator should receive normalized input:

``` text
Subject
Resource
Environment
Permission
Scope
Policies
```

It should evaluate conditions without knowing product-specific business
logic wherever possible.

Example:

``` text
IF
    permission = tbsoar.playbook.execute
AND
    resource.criticality = CRITICAL
AND
    subject.clearance != HIGH
THEN
    DENY
```

Another:

``` text
IF
    action = execute
AND
    resource.type = destructive_playbook
THEN
    APPROVAL
```

------------------------------------------------------------------------

# 39. Policy Precedence

Implement deterministic policy precedence.

Recommended baseline:

``` text
Explicit DENY
    >
Explicit MFA / APPROVAL
    >
Explicit ALLOW
```

However, policy precedence must be configurable and documented rather
than scattered through code.

Never allow ambiguous policy ordering.

Use:

``` text
priority
```

and deterministic tie-breaking.

------------------------------------------------------------------------

# 40. MFA and Approval

MFA and Approval are authorization outcomes, not authentication
providers.

Example:

``` text
Permission exists
        |
        v
Scope valid
        |
        v
Policy says MFA required
        |
        v
MFA
```

Approval:

``` text
Permission exists
        |
        v
Scope valid
        |
        v
Policy says approval required
        |
        v
APPROVAL
        |
        v
Approval workflow
        |
        v
Approved
        |
        v
Re-evaluate / continue
```

Do not treat `APPROVAL` as an immediate `ALLOW`.

------------------------------------------------------------------------

# 41. Frontend Authorization

The frontend may use authorization data to:

-   hide unavailable menu items
-   disable buttons
-   display access state
-   show approval/MFA requirements

But frontend authorization is NOT a security boundary.

Always enforce the same authorization at the backend API.

Example:

``` text
Frontend:
Can user see "Execute Playbook"?
       |
       v
UI decision

Backend:
Can user execute playbook?
       |
       v
Authoritative security decision
```

------------------------------------------------------------------------

# 42. API Examples

## Check Permission

``` http
GET /api/v1/authorization/check
```

Example query:

``` text
product=tbsoar
resource=playbook
action=execute
resourceId=block-ip
```

Response:

``` json
{
  "decision": "ALLOW"
}
```

## Explicit Authorization Endpoint

``` http
POST /api/v1/authorization/evaluate
```

Request:

``` json
{
  "product": "tbsoar",
  "resource": "playbook",
  "action": "execute",
  "resourceId": "block-ip"
}
```

The exact API path can be adapted to the existing CyberSIO API
conventions.

------------------------------------------------------------------------

# 43. Database Constraints

Use database constraints aggressively.

Recommended:

``` text
UNIQUE permissions(product, resource, action)

UNIQUE roles(tenant_id, name)

UNIQUE groups(tenant_id, name)

UNIQUE external_identities(
    provider_type,
    provider_id,
    external_subject
)

UNIQUE user_groups(user_id, group_id)

UNIQUE user_roles(user_id, role_id)

UNIQUE role_permissions(role_id, permission_id)
```

Use foreign keys for all relationships.

Use indexes for authorization lookup paths.

------------------------------------------------------------------------

# 44. Recommended Indexes

At minimum:

``` text
users(tenant_id)
users(email)
users(username)

external_identities(provider_type, provider_id, external_subject)

user_groups(user_id)
user_groups(group_id)

group_roles(group_id)
group_roles(role_id)

user_roles(user_id)
user_roles(role_id)

profile_roles(profile_id)

role_permissions(role_id)
role_permissions(permission_id)

permissions(product, resource, action)

authorization_scopes(tenant_id, product, resource)
```

For PostgreSQL JSONB attributes, add GIN indexes only where query
patterns justify them.

Do not create indexes for every column just because indexes sound
productive. They have a storage and write-performance cost, because
databases too have bills to pay.

------------------------------------------------------------------------

# 45. Caching

Authorization data can be cached carefully.

Good candidates:

``` text
User -> Effective Roles
Role -> Permissions
Permission Catalog
Policy Definitions
```

Redis can be used for caching.

Example:

``` text
authz:user:{tenantId}:{userId}:permissions
```

Cache invalidation must happen when:

``` text
Role assignment changes
Group membership changes
Profile role changes
Role permissions change
Policy changes
User status changes
Tenant authorization configuration changes
```

Never allow stale authorization data to create a security bypass.

When uncertain, prefer correctness over cache hit rate.

------------------------------------------------------------------------

# 46. Security Requirements

Implement:

-   Password hashing using a strong password hashing algorithm for Local
    DB authentication.
-   Secure JWT validation.
-   Token expiration.
-   Secure refresh-token handling if refresh tokens are used.
-   Tenant isolation.
-   Input validation.
-   SQL injection protection.
-   Audit logging.
-   Secret redaction.
-   Rate limiting.
-   Protection against privilege escalation.
-   Protection against horizontal authorization bypass.
-   Protection against cross-tenant access.
-   Deterministic policy evaluation.

Never trust:

``` text
tenant_id
user_id
role
permissions
```

from arbitrary client-provided request bodies.

Derive identity from the authenticated session/token and server-side
context.

------------------------------------------------------------------------

# 47. Horizontal and Vertical Authorization

The implementation must prevent both:

## Horizontal privilege escalation

User A must not access User B's resources merely by changing:

``` text
resourceId
```

Example:

``` http
GET /tbsoar/incidents/INC-100
```

Changing:

``` text
INC-100 -> INC-101
```

must still go through scope and authorization checks.

## Vertical privilege escalation

A low-privileged user must not invoke an admin-only action by directly
calling the API.

Example:

``` text
POST /tbpam/credentials/rotate
```

must require:

``` text
tbpam.credential.rotate
```

------------------------------------------------------------------------

# 48. Fail-Safe Behavior

Authorization should fail closed.

If:

``` text
Authorization service unavailable
Policy cannot be evaluated
Tenant cannot be resolved
Required context cannot be loaded
```

then protected operations should NOT automatically become ALLOW.

Default:

``` text
DENY
```

unless an explicitly designed and audited availability policy says
otherwise.

------------------------------------------------------------------------

# 49. Transaction and Consistency Considerations

Changes to:

``` text
Role
Permission
Role-Permission Mapping
Group-Role Mapping
User-Role Mapping
Policy
Scope
```

should be persisted transactionally.

Example:

``` text
Create Role
    |
    +--> Assign Permissions
    |
    +--> Commit
```

Do not leave partially configured authorization relationships.

------------------------------------------------------------------------

# 50. Audit Event Types

Define standard events:

``` text
AUTHENTICATION_SUCCESS
AUTHENTICATION_FAILURE

IDENTITY_MAPPED
USER_JIT_PROVISIONED

ROLE_CREATED
ROLE_UPDATED
ROLE_DELETED

PERMISSION_CREATED
PERMISSION_UPDATED
PERMISSION_DELETED

ROLE_PERMISSION_ASSIGNED
ROLE_PERMISSION_REMOVED

POLICY_CREATED
POLICY_UPDATED
POLICY_DELETED

AUTHORIZATION_ALLOWED
AUTHORIZATION_DENIED
AUTHORIZATION_MFA_REQUIRED
AUTHORIZATION_APPROVAL_REQUIRED

SCOPE_DENIED
TENANT_ACCESS_DENIED
```

------------------------------------------------------------------------

# 51. Testing Strategy

Implement tests at multiple levels.

## Unit Tests

Test:

``` text
Permission matching
Role resolution
Group-role mapping
Profile-role mapping
Scope evaluation
ABAC operators
Policy evaluation
Decision precedence
Tenant isolation
```

## Integration Tests

Test:

``` text
JWT -> API Gateway -> Authorization Service -> Product API
```

## Security Tests

Test:

``` text
Cross-tenant access
Missing permissions
Modified resource IDs
Forged role claims
Forged tenant claims
Expired JWT
Invalid JWT
Disabled user
Removed role
Removed permission
Scope bypass
Policy bypass
```

## End-to-End Tests

Minimum flows:

``` text
Local login -> API -> ALLOW
LDAP login -> mapping -> API -> ALLOW
OIDC login -> mapping -> API -> ALLOW
SAML login -> mapping -> API -> ALLOW

Missing permission -> DENY
Invalid scope -> DENY
ABAC failure -> DENY
MFA policy -> MFA
Approval policy -> APPROVAL
```

------------------------------------------------------------------------

# 52. Mandatory Acceptance Scenarios

## Scenario 1: Valid RBAC Access

``` text
User:
SOC_ANALYST

Permission:
tbsoar.incident.read

Request:
GET /tbsoar/incidents/123

Scope:
Valid

Policy:
Allows

Expected:
ALLOW
```

## Scenario 2: Missing Permission

``` text
User:
SOC_ANALYST

Permission:
tbsoar.playbook.execute

Not assigned

Request:
POST /tbsoar/playbooks/block-ip/execute

Expected:
DENY
```

## Scenario 3: Permission Exists But Scope Fails

``` text
Permission:
tbpam.connection.connect

Scope:
server-10

Request:
server-99

Expected:
DENY
```

## Scenario 4: ABAC Denial

``` text
Permission:
tbsoar.playbook.execute

Subject clearance:
LOW

Resource classification:
CRITICAL

Policy:
HIGH clearance required

Expected:
DENY
```

## Scenario 5: MFA

``` text
Permission:
tbsoar.playbook.execute

Scope:
Valid

Policy:
MFA required for destructive playbook

Expected:
MFA
```

## Scenario 6: Approval

``` text
Permission:
tbsoar.playbook.execute

Scope:
Valid

Policy:
Approval required

Expected:
APPROVAL
```

## Scenario 7: Cross-Tenant Attempt

``` text
User tenant:
tenant-A

Resource tenant:
tenant-B

Expected:
DENY
```

## Scenario 8: Permission Revocation

``` text
User initially has:
tbsoar.playbook.execute

Permission removed

Next request:
POST /tbsoar/playbooks/block-ip/execute

Expected:
DENY
```

The system must not continue authorizing solely because an old cached
permission exists.

------------------------------------------------------------------------

# 53. Functional Requirement Traceability

The implementation must cover the FRS requirements.

  Area                Requirements
  ------------------- ------------------------------
  Authentication      FR-AUTH-001 to FR-AUTH-004
  Identity / Tenant   FR-ID-001 to FR-ID-004
  Profiles            FR-PROF-001 to FR-PROF-003
  Roles               FR-ROLE-001 to FR-ROLE-005
  Permissions         FR-PERM-001 to FR-PERM-005
  Scope               FR-SCOPE-001 to FR-SCOPE-003
  Policy / ABAC       FR-POL-001 to FR-POL-005
  Decision            FR-DEC-001 to FR-DEC-004
  API                 FR-API-001 to FR-API-004
  Audit               FR-AUD-001 to FR-AUD-003

------------------------------------------------------------------------

# 54. Implementation Rules for Cursor

When implementing this specification in the existing repository:

1.  First inspect the existing codebase.
2.  Identify existing:
    -   authentication
    -   users
    -   tenants
    -   database connection
    -   API gateway/middleware
    -   product APIs
    -   logging
    -   Redis
    -   configuration
3.  Reuse existing infrastructure.
4.  Do not create duplicate database connection layers.
5.  Do not introduce an ORM if the existing project uses raw PostgreSQL
    queries.
6.  Do not rewrite unrelated product functionality.
7.  Keep authorization modular.
8.  Keep authentication separate from authorization.
9.  Do not hard-code roles into product APIs.
10. Do not hard-code product-specific authorization rules into the core
    engine.
11. Use atomic permissions.
12. Enforce authorization on backend APIs.
13. Preserve tenant isolation.
14. Fail closed.
15. Add migrations for all new tables.
16. Add indexes and foreign keys.
17. Add unit, integration, and security tests.
18. Add audit events.
19. Keep policy evaluation deterministic.
20. Maintain backward compatibility with existing product APIs where
    possible.

------------------------------------------------------------------------

# 55. Suggested Implementation Phases

## Phase 1: Foundation

Implement:

``` text
Tenants
Users
External Identities
Groups
Profiles
Roles
Permissions
Role-Permission mappings
```

Seed the initial permission catalog.

## Phase 2: Authentication

Implement common authentication abstraction:

``` text
Local DB
AD/LDAP
OIDC
SAML
```

Implement:

``` text
Identity Mapping
JIT Provisioning
JWT Session
```

## Phase 3: RBAC Authorization

Implement:

``` text
User Context
Role Resolver
Permission Resolver
Authorization Middleware
```

Support:

``` text
ALLOW
DENY
```

## Phase 4: Scope

Implement:

``` text
Tenant Scope
Product Scope
Resource Scope
Object/Asset Scope
```

## Phase 5: ABAC

Implement:

``` text
Subject Attributes
Resource Attributes
Environment Attributes
Policy Conditions
Policy Evaluation
```

## Phase 6: MFA / Approval

Implement:

``` text
MFA
APPROVAL
```

as authorization outcomes.

## Phase 7: Audit

Implement:

``` text
Authorization Decision Events
Administrative Authorization Events
Audit Storage
```

## Phase 8: Product Integration

Integrate authorization middleware into:

``` text
tbSIEM
tbSOAR
tbPAM
tbNAC
tbVA
Patch
tbSyslog
tbIAM
```

Start with the highest-priority protected APIs.

------------------------------------------------------------------------

# 56. Cursor Execution Prompt

Use the following as the main instruction when giving this document to
Cursor:

``` text
You are implementing the CyberSIO Identity, RBAC and Authorization layer described in this specification.

IMPORTANT:
- Inspect the existing repository before making changes.
- Treat existing production code as valuable. Do not rewrite unrelated modules.
- Reuse existing database, authentication, logging, Redis, middleware and configuration infrastructure where possible.
- Preserve existing API contracts unless a change is explicitly required.
- Use PostgreSQL-compatible relational design.
- If the existing backend uses raw SQL, continue using raw SQL. Do not introduce an ORM just for this feature.
- Authentication and authorization must remain separate.
- Authorization must be centralized and reusable by all CyberSIO products.
- Permissions must be atomic Product + Resource + Action.
- Roles aggregate permissions.
- Scope is a separate authorization dimension.
- RBAC and ABAC must be evaluated together by the authorization/policy engine.
- Tenant isolation must always be enforced.
- Backend authorization is mandatory even if frontend permission checks exist.
- Authorization must fail closed.
- Never trust role, permission or tenant information supplied directly by the client.
- Do not hard-code roles such as SOC_ANALYST into product APIs.
- Do not hard-code product-specific permission logic into the authorization engine.
- Add migrations, indexes, foreign keys and constraints.
- Add unit, integration and security tests.
- Add audit logging for authorization decisions.
- Keep the implementation extensible for new products, resources, actions, roles and policies.

Before coding:
1. Inspect repository structure.
2. Identify current authentication flow.
3. Identify current user/tenant tables.
4. Identify database access layer.
5. Identify API Gateway/middleware.
6. Identify product API structure.
7. Identify Redis/caching infrastructure.
8. Identify current logging/audit mechanisms.
9. Produce a concise implementation plan based on the actual repository.
10. Identify conflicts between the existing implementation and this specification.

Then implement incrementally.

For every change:
- Explain what is being changed.
- Show affected files.
- Keep changes focused.
- Do not silently change unrelated functionality.
- Add tests for the behavior being implemented.

The target end-to-end flow is:

User
-> CyberSIO UI
-> API Gateway
-> Authentication
-> Identity Mapping
-> Tenant Context
-> Profile
-> Groups / Roles
-> Permissions
-> Resource / Scope
-> Policy Engine (RBAC + ABAC)
-> Authorization Decision
-> Product API
-> Resource
-> Audit Service

The final authorization outcomes are:

ALLOW
DENY
MFA
APPROVAL

Implement the system so that every protected product API can use a common authorization interface such as:

authorize({
  product,
  resource,
  action,
  resourceId,
  tenantId,
  subject,
  scope,
  environment
})

and receive a deterministic AuthorizationDecision.

Do not consider the implementation complete until:
- database migrations exist,
- seed permissions exist,
- authorization middleware exists,
- at least one product API is protected end-to-end,
- tenant isolation is tested,
- missing permission is tested,
- scope denial is tested,
- ABAC/policy evaluation is tested,
- MFA/approval outcomes are tested,
- audit events are generated,
- and the existing application still starts successfully.
```

------------------------------------------------------------------------

# 57. Definition of Done

The implementation is complete only when:

``` text
[ ] Local authentication works
[ ] AD/LDAP authentication works
[ ] OIDC authentication works
[ ] SAML authentication works

[ ] External identity mapping works
[ ] JIT provisioning works
[ ] Tenant context is resolved
[ ] User groups are resolved
[ ] User profile is resolved
[ ] Roles are resolved
[ ] Effective permissions are resolved

[ ] Product/Resource/Action permissions work
[ ] Canonical permission identifiers work
[ ] Resource scope works
[ ] Tenant scope works
[ ] Object/Asset scope works

[ ] Subject ABAC attributes work
[ ] Resource ABAC attributes work
[ ] Environment ABAC attributes work
[ ] Policy evaluation works
[ ] Policy precedence is deterministic

[ ] ALLOW works
[ ] DENY works
[ ] MFA works
[ ] APPROVAL works

[ ] API middleware enforcement works
[ ] Frontend cannot bypass backend authorization
[ ] Cross-tenant access is blocked
[ ] Horizontal privilege escalation is blocked
[ ] Vertical privilege escalation is blocked

[ ] Authorization audit records are generated
[ ] Secrets are not written to audit logs

[ ] Database migrations exist
[ ] Foreign keys exist
[ ] Unique constraints exist
[ ] Required indexes exist

[ ] Unit tests pass
[ ] Integration tests pass
[ ] Security tests pass
[ ] End-to-end authorization flow passes

[ ] Existing CyberSIO products continue working
[ ] New products can add permissions without redesigning the core model
```

------------------------------------------------------------------------

# 58. Final Architecture Summary

``` text
                         +----------------+
                         |      USER      |
                         +-------+--------+
                                 |
                                 v
                       +--------------------+
                       | CyberSIO Frontend  |
                       +---------+----------+
                                 |
                                 v
                       +--------------------+
                       |    API Gateway     |
                       | JWT / Tenant /     |
                       | Routing / Rate     |
                       +---------+----------+
                                 |
                                 v
       =====================================================
                       CYBERSIO IAM
       =====================================================

       +--------------------+
       | Authentication     |
       | Local / LDAP /     |
       | OIDC / SAML        |
       +---------+----------+
                 |
                 v
       +--------------------+
       | Identity Mapping   |
       | + JIT Provisioning |
       +---------+----------+
                 |
                 v
       +--------------------+
       | User / Tenant      |
       | Groups / Profile   |
       | Attributes         |
       +---------+----------+
                 |
                 v
       +--------------------+
       | RBAC               |
       | User -> Roles      |
       | Roles -> Perms     |
       +---------+----------+
                 |
                 v
       +--------------------+
       | Permission Match   |
       | Product.Resource   |
       | .Action            |
       +---------+----------+
                 |
                 v
       +--------------------+
       | Resource + Scope   |
       | Tenant/Product/    |
       | Object/Asset       |
       +---------+----------+
                 |
                 v
       +--------------------+
       | Policy Engine      |
       | RBAC + ABAC        |
       +---------+----------+
                 |
          +------+------+------+------+
          |      |      |      |
          v      v      v      v
        ALLOW   DENY   MFA  APPROVAL
          |
          v
       +--------------------+
       |    Product API     |
       +---------+----------+
                 |
                 v
       +--------------------+
       | Protected Resource |
       +---------+----------+
                 |
                 v
       +--------------------+
       |   Audit Service    |
       +--------------------+
```

## Core Rule

``` text
AUTHENTICATION answers:
    "Who are you?"

AUTHORIZATION answers:
    "What are you allowed to do,
     on which resource,
     within which scope,
     under which conditions?"

RBAC answers:
    "What entitlements does this identity have?"

ABAC answers:
    "Do contextual conditions permit this operation?"

SCOPE answers:
    "Where is that permission valid?"

POLICY ENGINE answers:
    "What is the final decision?"

AUDIT answers:
    "What happened, who did it, where, and what was decided?"
```

---

## Part F — Machine-readable artifacts

Bundled references (not duplicated inline). Regenerate pool DDL with `node scripts/generate-pool-schema.js`.

| File | Purpose |
|------|---------|
| `docs/artifacts/new_cybersio_schema.sql` | Full PostgreSQL DDL reference (`cybersio` schema) |
| `docs/artifacts/auth_rbac_service.dbml` | North-star ER model (36 tables) |
| `docs/artifacts/rbac_permissions` | Permission catalog seed source (tbSIEM, tbSOAR, CyberSIO) |
| `docs/artifacts/db.js` | Legacy dist-api-gateway DB module snapshot |
| `docs/artifacts/queries.js` | Legacy gateway query snapshot |

Live API contract: `src/docs/openapi.js` → `/api-docs/`.
