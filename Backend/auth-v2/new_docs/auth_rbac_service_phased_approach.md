# CyberSIO Auth/RBAC Service — Phased Rollout Plan

**Date:** 2026-09-12  
**Full schema reference:** `new_docs/auth_rbac_service.dbml`  
**Source requirements:** `new_docs/cybersio_rbac_cursor_implementation_spec.md`  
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
