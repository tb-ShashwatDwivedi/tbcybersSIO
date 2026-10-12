# License Implementation — CyberSIO API Gateway

Complete reference for how licensing is implemented in `dist-api-gateway`. This document covers database schema, services, middleware, routes, enforcement flows, cron jobs, audit logging, environment configuration, and error codes.

---

## Table of Contents

1. [Overview](#1-overview)
2. [Architecture](#2-architecture)
3. [Database Schema](#3-database-schema)
4. [Product Catalog & Per-Product Rules](#4-product-catalog--per-product-rules)
5. [License Status Lifecycle](#5-license-status-lifecycle)
6. [Environment Variables](#6-environment-variables)
7. [Services Layer](#7-services-layer)
8. [Middleware Layer](#8-middleware-layer)
9. [HTTP Routes & API Endpoints](#9-http-routes--api-endpoints)
10. [Enforcement Points Across the Gateway](#10-enforcement-points-across-the-gateway)
11. [Platform License: Admin vs User Buckets](#11-platform-license-admin-vs-user-buckets)
12. [Expiry Cron & Email Notifications](#12-expiry-cron--email-notifications)
13. [Audit Logging](#13-audit-logging)
14. [Utilization & Reporting](#14-utilization--reporting)
15. [Error Codes & HTTP Status Mapping](#15-error-codes--http-status-mapping)
16. [Caching](#16-caching)
17. [Source File Map](#17-source-file-map)
18. [Sequence Diagrams](#18-sequence-diagrams)

---

## 1. Overview

The CyberSIO API Gateway implements a **two-tier licensing model**:

| Tier | Table | Purpose |
|------|-------|---------|
| **Platform license** | `platform_license` | Limits total platform users, admins, and assets across CyberSIO |
| **Product licenses** | `product_licenses` | Limits per-product capacity (EPS, storage, users, devices, features) for each CyberSIO product module |

Licensing is enforced at multiple layers:

- **Route middleware** — blocks proxied product API calls when no active product license exists
- **Auth flows** — user registration, login, LDAP sync, role changes consume platform license slots
- **Capacity checks** — user/asset creation checks limits before writes
- **Feature gates** — optional licensed features (MFA, ITDR, password vault, etc.) checked via metadata flags
- **Scheduled cron** — expiry warnings, grace-period emails, automatic status transitions

The gateway owns license CRUD via `/api/v1/license/*` and applies enforcement before proxying traffic to downstream microservices.

---

## 2. Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     CyberSIO API Gateway                         │
├─────────────────────────────────────────────────────────────────┤
│  Routes                                                          │
│    /api/v1/license/*     → licenseIntegration (CRUD, audit)     │
│    /api/auth/register    → enforcePlatformProductLicense        │
│    /api/auth/login       → platformLicenseMiddleware            │
│    /tbsiem, /v1/tbiam…   → licenseMiddleware(productId)         │
├─────────────────────────────────────────────────────────────────┤
│  Services                                                        │
│    licenseIntegration.js   — create/activate/renew/revoke       │
│    licenseService.js       — runtime limit checks               │
│    licensingService.js     — cached platform/product lookups    │
│    licenseProductConfig.js — per-product field rules            │
│    licenseUtilization.js   — usage snapshots                      │
│    platformLicenseRoleValidation.js — admin vs user bucket      │
│    licenseAuditService.js  — audit trail                        │
├─────────────────────────────────────────────────────────────────┤
│  Background                                                      │
│    licenseEngine.js (cron) — expiry warnings & auto-expire      │
├─────────────────────────────────────────────────────────────────┤
│  PostgreSQL                                                      │
│    platform_license | product_licenses | products               │
│    license_audit_log                                             │
└─────────────────────────────────────────────────────────────────┘
```

**Bootstrap entry:** `src/index.js` calls `startLicenseCron()` from `src/utils/licenseEngine.js` when the server starts (after `SCHEDULE_TIME` is configured).

---

## 3. Database Schema

### 3.1 `products`

Catalog of licensable products. Defined in `src/database/db.js`.

| Column | Type | Description |
|--------|------|-------------|
| `product_id` | INT (PK) | Numeric product identifier |
| `name` | VARCHAR(100) | Product name (e.g. TBSIEM, TBIAM) |
| `description` | TEXT | Optional description |
| `supports_user_limits` | BOOLEAN | Default `true` |
| `supports_asset_limits` | BOOLEAN | Default `true` |
| `current_users` | INT | Running count of users (used for utilization) |
| `current_assets` | INT | Running count of assets |
| `created_at` | TIMESTAMP | Creation timestamp |

### 3.2 `platform_license`

Single-row (or latest-row) platform-wide license. Enforces global user/admin/asset caps.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID (PK) | Row identifier |
| `license_key` | VARCHAR(150) UNIQUE | License key |
| `start_date` | TIMESTAMP | Validity start |
| `end_date` | TIMESTAMP | Validity end |
| `grace_days` | INT | Default `7` |
| `grace_end_date` | TIMESTAMP (GENERATED) | `end_date + grace_days` |
| `max_admins` | INT | Maximum admin-role users |
| `current_admins` | INT | Current admin count |
| `max_users` | INT | Maximum non-admin users |
| `current_users` | INT | Current non-admin count |
| `max_assets` | INT | Maximum platform assets |
| `current_assets` | INT | Current asset count |
| `status` | VARCHAR(20) | `issued`, `active`, `validated`, `expired`, `revoked` |
| `enforcement_mode` | VARCHAR(20) | `hard` (default) or `soft` |
| `metadata` | JSONB | Extensible metadata (e.g. `mfa_capability`) |
| `renewal_count` | INT | Number of renewals |
| `revoked_reason` | TEXT | Reason when revoked |
| `created_at` / `updated_at` | TIMESTAMP | Timestamps |

**Active license query pattern (used everywhere):**

```sql
SELECT * FROM platform_license
WHERE status IN ('active', 'validated')
  AND start_date <= NOW()
  AND grace_end_date >= NOW()
ORDER BY updated_at DESC
LIMIT 1
```

### 3.3 `product_licenses`

Per-product license records with capacity and feature metadata.

| Column | Type | Description |
|--------|------|-------------|
| `license_id` | SERIAL (PK) | Auto-increment ID |
| `product_id` | INT (FK → products) | Product reference |
| `license_key` | VARCHAR(150) UNIQUE | License key |
| `domain_name` | TEXT | Optional domain |
| `eps_value` | INT | Events-per-second cap (SIEM/Syslog) |
| `storage_value` | NUMERIC(12,2) | Storage cap in **MB** (stored internally) |
| `max_assets` | INT | Asset limit (column + metadata) |
| `current_assets` | INT | Current asset usage |
| `enforcement_mode` | VARCHAR(20) | `hard` or `soft` |
| `start_date` | TIMESTAMP | Validity start |
| `end_date` | TIMESTAMP | Validity end |
| `grace_days` | INT | Default `7` |
| `grace_end_date` | TIMESTAMP (GENERATED) | `end_date + grace_days` |
| `status` | VARCHAR(20) | See [status lifecycle](#5-license-status-lifecycle) |
| `metadata` | JSONB | Capacity fields, feature flags, current usage counters |
| `renewal_count` | INT | Renewal counter |
| `revoked_reason` | TEXT | Revocation reason |
| `warning_sent` | BOOLEAN | Pre-expiry email sent |
| `expiry_notified` | BOOLEAN | Grace-period start email sent |
| `closure_notified` | BOOLEAN | Final expiry email sent |
| `last_grace_email_sent` | DATE | Prevents daily grace email spam |
| `support_start_date` | TIMESTAMP | Optional support window start |
| `support_end_date` | TIMESTAMP | Optional support window end |
| `created_at` / `updated_at` | TIMESTAMP | Timestamps |

**Active product license query pattern:**

```sql
SELECT pl.*,
       (NULLIF(pl.metadata->>'max_users',''))::int AS max_users,
       COALESCE((NULLIF(pl.metadata->>'max_assets',''))::int, pl.max_assets) AS max_assets,
       pl.metadata->>'asset_scope' AS asset_scope
FROM product_licenses pl
WHERE pl.product_id = $1
  AND pl.status IN ('active', 'validated')
  AND pl.start_date <= NOW()
  AND pl.grace_end_date >= NOW()
ORDER BY pl.updated_at DESC
LIMIT 1
```

### 3.4 `license_audit_log`

Immutable audit trail for license configuration changes.

| Column | Type | Description |
|--------|------|-------------|
| `audit_id` | UUID (PK) | Audit entry ID |
| `license_id` | INT (FK, nullable) | Related product license |
| `product_id` | INT (FK, nullable) | Related product |
| `action` | VARCHAR(64) | Action name (e.g. `CREATE_PRODUCT_LICENSE`) |
| `performed_by` | UUID | User ID of actor |
| `username` | TEXT | Username of actor |
| `details` | JSONB | Action-specific payload |
| `ip_address` | TEXT | Client IP |
| `created_at` | TIMESTAMPTZ | Timestamp |

Indexes: `idx_license_audit_log_license_id`, `idx_license_audit_log_created_at`.

---

## 4. Product Catalog & Per-Product Rules

Defined in `src/services/licenseProductConfig.js`.

### 4.1 Product ID Map

| product_id | Product Key |
|------------|-------------|
| 1 | TBSIEM |
| 2 | TBSYSLOG |
| 3 | TBUEBA |
| 4 | TBSOAR |
| 5 | TBVA |
| 6 | TBIAM |
| 7 | TBNAC |
| 8 | TBPATCH |
| 9 | TBPAM |
| 10 | ASTRAAI |

Product key resolution: lookup by `product_id` first, else normalize `productName` to uppercase without spaces.

### 4.2 Capacity Fields (per product)

| Product | Capacity Fields |
|---------|-----------------|
| TBSIEM | `eps_value`, `storage_value` |
| TBSYSLOG | `eps_value`, `storage_value` |
| TBSOAR | `max_soc_analyst_users` |
| TBUEBA | `max_enterprise_users`, `max_enterprise_entities` |
| TBVA | `max_scans`, `max_assets` |
| TBIAM | `max_enterprise_users`, `max_enterprise_applications` |
| TBNAC | `max_enterprise_entities` |
| TBPATCH | `max_enterprise_entities` |
| TBPAM | `max_devices` |
| ASTRAAI | (none) |

### 4.3 Feature Fields (per product)

| Product | Feature Fields |
|---------|-----------------|
| TBUEBA | `itdr_capability` |
| TBPAM | `password_vault_capability` |
| TBIAM | `mfa_capability` |
| TBNAC | `aaa_capability`, `captive_portal_capability` |
| TBPATCH | `va_capability` |

**Feature enabled logic:** a feature is enabled unless the value is explicitly `"No"` (case-insensitive). Null/empty defaults to enabled.

### 4.4 Required Fields on Create/Renew

Validation via `validateProductLicensePayload()`:

| Product | Required Capacity | Required Features |
|---------|-------------------|-------------------|
| TBSIEM | eps_value, storage_value (> 0) | — |
| TBSYSLOG | eps_value, storage_value (> 0) | — |
| TBSOAR | max_soc_analyst_users (> 0) | — |
| TBUEBA | max_enterprise_users, max_enterprise_entities (> 0) | itdr_capability (Yes/No) |
| TBVA | — | — |
| TBIAM | max_enterprise_users, max_enterprise_applications (> 0) | mfa_capability (Yes/No) |
| TBNAC | max_enterprise_entities (> 0) | aaa_capability, captive_portal_capability |
| TBPATCH | max_enterprise_entities (> 0) | va_capability |
| TBPAM | max_devices (> 0) | password_vault_capability |
| ASTRAAI | — | — |

### 4.5 Metadata Fields

All capacity, feature, and current-usage counters stored in `product_licenses.metadata` JSONB:

```
max_users, max_assets, asset_scope,
max_soc_analyst_users, max_enterprise_users, max_enterprise_entities,
max_enterprise_applications, max_devices, max_scans,
itdr_capability, password_vault_capability, mfa_capability,
aaa_capability, captive_portal_capability, va_capability,
current_eps, current_storage_gb, current_soc_analyst_users,
current_enterprise_users, current_enterprise_entities,
current_enterprise_applications, current_devices, current_scans
```

**Current usage key mapping** (`CURRENT_KEY_MAP`):

| Max Field | Current Counter Key |
|-----------|---------------------|
| eps_value | current_eps |
| storage_value | current_storage_gb |
| max_soc_analyst_users | current_soc_analyst_users |
| max_enterprise_users | current_enterprise_users |
| max_enterprise_entities | current_enterprise_entities |
| max_enterprise_applications | current_enterprise_applications |
| max_devices | current_devices |
| max_scans | current_scans |
| max_assets | current_assets |

### 4.6 Storage Value Parsing

- Input accepts `"10GB"`, `"512MB"`, numeric GB, or raw numbers
- Stored internally as **MB** in `storage_value` column
- API responses include `storage_value_gb` (computed via `storageMBToGB()`)
- License key generation (legacy `createLicense`) uses HMAC-SHA256: `HMAC(LICENSE_HMAC_SECRET, product_id + timestamp)`

---

## 5. License Status Lifecycle

### Product license statuses

```
issued ──activate──► active ──deactivate──► inactive
  │                    │
  │                    ├── validate (external) ──► validated
  │                    │
  └── (cron/manual) ──► expired
  │
  └── revoke ──► revoked
```

| Status | Meaning |
|--------|---------|
| `issued` | Created but not yet activated |
| `active` | Activated and enforceable |
| `inactive` | Deactivated by admin |
| `validated` | Externally validated; treated as active for enforcement |
| `expired` | Past grace period (cron or manual) |
| `revoked` | Manually revoked with reason |

**Activation rules** (`activateLicense`):

- Only from `issued`, `inactive`, or `expired`
- `start_date` must be ≤ now
- `end_date` must be > now
- Resets notification flags: `warning_sent`, `expiry_notified`, `closure_notified`

**Renewal behavior:**

- Increments `renewal_count`
- If renewing an `expired` license with a future `end_date`, status resets to `inactive` (requires re-activation)
- Metadata patches merged via JSONB `||` operator

### Platform license statuses

Same enum minus `inactive`. Upserted via `createPlatformLicense` with `ON CONFLICT (license_key) DO UPDATE`.

---

## 6. Environment Variables

| Variable | Purpose | Example |
|----------|---------|---------|
| `LICENSE_HMAC_SECRET` | HMAC key for auto-generated license keys | `your_super_secret_key_here` |
| `DEFAULT_PRODUCT_LICENSE_STATUS` | Default status on product license create | `issued` |
| `TBSIEM_PRODUCT_ID` | Product ID for TBSIEM proxy + info endpoint | `1` |
| `TBSYSLOG_PRODUCT_ID` | Syslog product ID | `2` |
| `TBUEBA_PRODUCT_ID` | TBUEBA product ID | `3` |
| `TBSOAR_PRODUCT_ID` | TBSOAR product ID | `4` |
| `TBVA_PRODUCT_ID` | TBVA product ID | `5` |
| `TBIAM_PRODUCT_ID` | TBIAM product ID | `6` |
| `TBNAC_PRODUCT_ID` | TBNAC product ID | `7` |
| `TBPATCH_PRODUCT_ID` | TBPatch product ID | `8` |
| `TBPAM_PRODUCT_ID` | TBPAM product ID | `9` |
| `ASTRA_AI_PRODUCT_ID` | Astra AI / Chatbot product ID | `10` |
| `AISOC_PRODUCT_ID` | AI-SOC product ID | `11` |
| `SCHEDULE_TIME` | Daily cron time for license expiry checks (`HH:MM`) | `17:35` |
| `TIMEZONE` | Cron timezone | e.g. `Asia/Kolkata` |
| `RBAC_SERVICE_URL` | RBAC service for admin/user role classification | `https://localhost:5003` |

**Product context resolution** (`licenseService.getProductId`):

1. `x-product-id` request header (integer)
2. Fallback: `TBIAM_PRODUCT_ID` env var (IAM) or `TBSIEM_PRODUCT_ID` env var (SIEM variant)

---

## 7. Services Layer

### 7.1 `licenseIntegration.js`

Primary CRUD service for license management APIs.

| Function | Description |
|----------|-------------|
| `createLicense` | Legacy issue flow; auto-generates HMAC license key, default 365-day validity |
| `createPlatformLicense` | Upsert platform license by `license_key` |
| `getPlatformLicense` | Latest platform license row |
| `createProductLicense` | Create product license with validation + metadata merge |
| `activateLicense` | Transition to `active` with date checks |
| `deactivateLicense` | Set status to `inactive` |
| `validateLicense` | Check license_key + product_id against active window |
| `renewLicense` | Partial update of dates, capacity, metadata, support dates |
| `revokeLicense` | Set status to `revoked` with reason |
| `expireLicense` | Manual expire from active/validated |
| `getUserLicenses` / `getAllLicenses` / `getActiveLicenses` / `getLicenseById` | Read operations |
| `createProduct` / `getAllProducts` | Product catalog management |

**Helper functions:**

- `parseStorageToMB()` — normalize storage input to MB
- `storageMBToGB()` — format for API responses
- `buildProductLicenseMetadata()` — merge top-level fields into metadata JSONB
- `formatProductLicense()` — enrich row for API output
- `extractMetadataFromPayload()` — pull METADATA_FIELDS from request body

### 7.2 `licenseService.js`

Runtime enforcement helpers used by middleware and routes.

| Function | Description |
|----------|-------------|
| `getActiveLicenseByProduct(productId)` | Fetch active product license with computed max_users/max_assets |
| `ensureWithinLimit(req, { type, assetKind })` | Check user/asset limits for IAM product context |
| `ensureWithinLimitSIEM(req, { type, assetKind })` | SIEM variant; skips check when user count is 0 |
| `ensureFeatureEnabled(productId, featureKey)` | Verify licensed feature flag in metadata |
| `ensureCapacityAvailable(productId, fieldKey, incrementBy)` | Check metadata capacity counters |

**User counting:**

- IAM: `products.current_users` for the product
- SIEM: `COUNT(*) FROM users WHERE is_deleted = false`

**Asset counting** (via TBPAM service):

- Calls TBPAM endpoints: `/api/v1/tbpam/hosts`, `/devices`, `/databases`, `/clouds`
- `asset_scope`: `host`, `device`, `database`, `cloud`, or `any` (sum all)

**Enforcement mode behavior:**

| Mode | Limit exceeded | Asset count failure |
|------|----------------|---------------------|
| `hard` | HTTP 403 | HTTP 503 (`LICENSE_ASSET_COUNT_UNAVAILABLE`) |
| `soft` | HTTP 429 | Allow (warn only) |

### 7.3 `licensingService.js`

Cached license lookups with transactional user creation.

| Function | Description |
|----------|-------------|
| `getPlatformLicense({ refresh })` | NodeCache TTL 30s |
| `getProductLicenseByCode(productCode)` | Lookup by `products.code` join |
| `assertPlatformLicenseValidity(license)` | Throws if missing/inactive/expired |
| `assertProductLicenseValidity(license, productCode)` | Product-level validity check |
| `createUserWithPlatformLimit(payload)` | Transaction: lock platform license → insert user → increment `current_users` |
| `enforcePlatformLimitByAction(action)` | Pre-check for `create_user` or `ingest_asset` actions |

### 7.4 `licenseUtilization.js`

Builds utilization snapshots for license dashboard.

| Function | Description |
|----------|-------------|
| `buildUtilizationForLicense(license, product)` | Capacity % + feature flags |
| `getUtilizationByProductId(productId)` | Single product snapshot |
| `getAllActiveUtilization()` | All active product licenses |

Percent formula: `round((current / max) * 1000) / 10`

### 7.5 `platformLicenseRoleValidation.js`

Determines whether a user consumes an **admin** or **user** platform license slot.

| Function | Description |
|----------|-------------|
| `getUserTypeFromRoles(roleIds)` | Resolve via RBAC catalog permissions |
| `fetchRbacCatalogRolePermissions(roleId)` | GET `/api/v1/rbac/catalog/roles/{id}/permissions` |
| `fetchAdminLicensePermissionNames()` | Cached 5 min; permissions with `license_bucket=admin` |
| `isAdminLicensePermission(permission, adminNames)` | Classify permission bucket |
| `classifyPermissions(permissions, catalogRoleNames)` | Returns `{ isAdmin, permissions }` |

**Admin detection priority:**

1. Permission `license_bucket === 'admin'` → admin slot
2. Permission `license_bucket === 'user'` → user slot
3. Permission name in RBAC admin catalog → admin slot
4. Permission name `super_admin`, `admin`, or ends with `.admin` → admin slot
5. Legacy role names `admin` / `super_admin` when no numeric role IDs

### 7.6 `licenseAuditService.js`

| Function | Description |
|----------|-------------|
| `logLicenseAudit({ ... })` | Insert audit row (errors swallowed, logged) |
| `auditFromRequest(req, base)` | Extract performer, username, IP from request |
| `getLicenseAuditLogs({ limit, offset, licenseId })` | Paginated audit query (max limit 500) |

---

## 8. Middleware Layer

### 8.1 `licenseMiddleware.js`

| Export | Purpose |
|--------|---------|
| `enforceLicense({ type, assetKind })` | Product user/asset limit check via `ensureWithinLimit` |
| `enforceLicenseSIEM({ type, assetKind })` | SIEM variant via `ensureWithinLimitSIEM` |
| `licenseMiddleware(requiredProductId)` | Validates active product license exists; attaches `req.license` |
| `enforcePlatformProductLicense({ type })` | Platform license check for user creation with bootstrap + admin/user buckets |
| `enforceLicensedFeature(featureKey)` | Feature flag check against `req.license.product_id` |

**`licenseMiddleware` proxy gate:**

- Queries active product license for `requiredProductId`
- Hard enforcement: if `end_date < now` and `enforcement_mode === 'hard'`, returns 403
- Attaches license object to `req.license`

**`enforcePlatformProductLicense` bootstrap rule:**

- When `usersCount === 0` and `type === 'user'`: only `super_admin` role allowed for first user
- Sets `req.platformBootstrap = true` and skips license check
- After bootstrap: checks platform license + admin/user limits via RBAC role classification

### 8.2 `platformLicenseMiddleware.js`

Used on login (`POST /api/auth/login`).

- Calls `enforcePlatformLimitByAction(action)` (default `general`)
- **Super admin bypass:** if platform license invalid, checks JWT roles/permissions or DB lookup for super_admin login identity → allows through
- Attaches `req.platformLicense` on success

### 8.3 `productLicenseMiddleware.js`

Used in example licensing routes (`src/routes/licensing.js`).

- Resolves product license by product code via `getProductLicenseByCode`
- Validates status and date window
- Attaches `req.productLicense`

### 8.4 `licenseAdminMiddleware.js`

| Export | Purpose |
|--------|---------|
| `requireSuperAdmin` | Blocks non-`super_admin` roles (403 `LICENSE_ADMIN_REQUIRED`) |
| `isSuperAdmin(req)` | Role check helper |
| `getRolesFromReq(req)` | Extract roles from `req.user` or JWT decode |

> Note: `requireSuperAdmin` is currently **commented out** on most `/api/v1/license` write routes.

---

## 9. HTTP Routes & API Endpoints

Base path: **`/api/v1/license`** (requires `authMiddleware` + audit middleware).

### 9.1 Read endpoints

| Method | Path | Handler | Description |
|--------|------|---------|-------------|
| GET | `/products` | `getAllProducts` | List products |
| GET | `/platform-license` | `getPlatformLicense` | Latest platform license |
| GET | `/utilization` | `getAllActiveUtilization` | All active utilization snapshots |
| GET | `/utilization/:productId` | `getUtilizationByProductId` | Single product utilization |
| GET | `/my/licenses` | `getAllLicenses` | All product licenses |
| GET | `/audit` | `getLicenseAuditLogs` | Audit log (query: limit, offset, license_id) |
| GET | `/` | `getAllLicenses` | All product licenses |
| GET | `/:licenseId` | `getLicenseById` | Single license by ID |

### 9.2 Write endpoints

| Method | Path | Audit Action | Description |
|--------|------|--------------|-------------|
| POST | `/platform-license` | — | Create/update platform license |
| POST | `/product-licenses` | `CREATE_PRODUCT_LICENSE` | Create product license |
| PATCH | `/:licenseId/activate` | `ACTIVATE_PRODUCT_LICENSE` | Activate license |
| PATCH | `/:licenseId/deactivate` | `DEACTIVATE_PRODUCT_LICENSE` | Deactivate license |
| PATCH | `/:licenseId/renew` | `UPDATE_PRODUCT_LICENSE` | Renew/update fields |
| PATCH | `/:licenseId/revoke` | `REVOKE_PRODUCT_LICENSE` | Revoke with optional reason |
| PATCH | `/:licenseId/expire` | `EXPIRE_PRODUCT_LICENSE` | Manual expire |
| POST | `/validate` | — | Validate license_key + product_id |

### 9.3 Request validation highlights

**License key format:**

```
^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{16}$
```

16 uppercase alphanumeric characters with at least one letter and one digit.

**Date rules:**

- `start_date` must not be in the past
- `end_date` must be after `start_date`
- `support_end_date` must be after `support_start_date` when both provided

### 9.4 Public license info endpoints

Registered in `src/routes/index.js` (no auth):

| Path | Env Key | Returns |
|------|---------|---------|
| `/getLicenseInfo` | `TBSIEM_PRODUCT_ID` | eps, storage, max_assets, metadata |
| `/getLicenseSyslogInfo` | `TBSYSLOG_PRODUCT_ID` | same |
| `/getLicenseUebaInfo` | `TBUEBA_PRODUCT_ID` | same |
| `/getLicenseSoarInfo` | `TBSOAR_PRODUCT_ID` | same |
| `/getLicenseVaInfo` | `TBVA_PRODUCT_ID` | same |
| `/getLicenseIamInfo` | `TBIAM_PRODUCT_ID` | same |
| `/getLicenseNacInfo` | `TBNAC_PRODUCT_ID` | same |
| `/getLicensePatchInfo` | `TBPATCH_PRODUCT_ID` | same |
| `/getLicensePamInfo` | `TBPAM_PRODUCT_ID` | same |

Returns HTTP 402 when no active license found.

### 9.5 Example licensing routes (`src/routes/licensing.js`)

Demonstration routes (may not be mounted in main router):

- `POST /users` — platform user limit + transactional create
- `GET /siem/logs` — product license gate for `SIEM`
- `GET /ueba/events` — product license gate for `UEBA`
- `GET /otherservices/status` — product license gate for `OTHERSERVICES`

---

## 10. Enforcement Points Across the Gateway

### 10.1 Proxied product routes (product license gate)

Each proxy registration in `src/routes/index.js` passes `productId: process.env.*_PRODUCT_ID` to `licenseMiddleware`:

| Gateway Route | Product Env Var | Auth | Audit |
|---------------|-----------------|------|-------|
| `/tbsiem` | `TBSIEM_PRODUCT_ID` | ✓ | ✓ |
| `/v1/tbiam` | `TBIAM_PRODUCT_ID` | ✓ | — |
| `/v1/tbpam` | `TBPAM_PRODUCT_ID` | — | — |
| `/tbsoar` | `TBSOAR_PRODUCT_ID` | — | — |
| `/tbueba` | `TBUEBA_PRODUCT_ID` | — | — |
| `/syslog` | `TBSYSLOG_PRODUCT_ID` | ✓ | ✓ |
| `/api/v1` (TBVA) | `TBVA_PRODUCT_ID` | — | — |
| `/v1/tbnac` | `TBNAC_PRODUCT_ID` | — | — |
| `/v1/tbpatch` | `TBPATCH_PRODUCT_ID` | — | — |
| `/mcp` (Chatbot) | `ASTRA_AI_PRODUCT_ID` | — | — |
| `/auto` (TBA) | — | — | — |
| `/connect/api/v1` | — | — | ✓ |
| `/ai-soc` | — | — | ✓ |
| `/api/v1/rbac` | — | ✓ | ✓ |

### 10.2 Auth integration (`authIntegration.js`)

Platform license counters updated atomically during:

| Operation | Functions |
|-----------|-----------|
| User registration | `assertPlatformLicenseForRegistration`, `incrementPlatformLicenseUsage` |
| User update (role assignment) | `assertPlatformLicenseSlotAvailable`, `assertPlatformLicenseForRoleChange`, `adjustPlatformLicenseAfterRoleChange` |
| User deletion | `decrementPlatformLicenseUsage` |
| Role change admin ↔ user | Counter swap on `current_admins` / `current_users` |

**Bootstrap exception:** when `total_users === 0`, license counter increment is skipped (`skipLicenseUpdate: true`).

### 10.3 LDAP provisioning (`ldapProvisioningService.js`)

- `assertActivePlatformLicense()` — fail fast if no active platform license
- `assertPlatformLicenseSlotAvailable(roleKeys)` — lock row + check admin/user slot
- `incrementPlatformLicenseUsage(isAdmin)` — after successful LDAP user create

### 10.4 Asset management (`asset.controller.js`)

- `getActivePlatformLicense()` — fetch active platform license
- `assertAssetCapacity(platformLicense, toAdd)` — check `current_assets + toAdd <= max_assets`
- `adjustPlatformAssetUsage(licenseId, delta)` — increment/decrement on create/delete/bulk

### 10.5 MFA service (`mfa.service.js`)

- `assertMfaLicensed()` — checks `platform_license.metadata.mfa_capability === true | 'true'`
- Throws `MFA_NOT_LICENSED` (403) when disabled

### 10.6 TBIAM user creation (`src/routes/tbiam.js`)

- `POST /user` uses `enforceLicense({ type: 'user' })` middleware

---

## 11. Platform License: Admin vs User Buckets

Platform license maintains **separate counters**:

```
max_admins / current_admins  ← admin-role users
max_users  / current_users   ← non-admin users
max_assets / current_assets  ← platform assets
```

**Classification flow:**

```
roles[] from request
       │
       ▼
getUserTypeFromRoles()
       │
       ├── numeric role IDs → RBAC catalog permissions
       │         │
       │         ├── permission.license_bucket = 'admin' → admin slot
       │         ├── permission.license_bucket = 'user'  → user slot
       │         └── name heuristics (super_admin, *.admin)
       │
       └── legacy string roles → admin/super_admin name match
       │
       ▼
Check current_admins >= max_admins  OR  current_users >= max_users
```

**Role change counter adjustments:**

| Transition | current_admins | current_users |
|------------|----------------|---------------|
| user → admin | +1 | -1 (min 0) |
| admin → user | -1 (min 0) | +1 |
| no role → has role | +1 in appropriate bucket | — |
| has role → no role | -1 in appropriate bucket | — |

---

## 12. Expiry Cron & Email Notifications

**File:** `src/utils/licenseEngine.js`  
**Trigger:** Daily at `SCHEDULE_TIME` in `TIMEZONE` (requires both env vars).

### Cron processing loop

For each product license with status in (`issued`, `active`, `validated`) and non-null `end_date`:

| Phase | Condition | Action |
|-------|-----------|--------|
| 1. Warning | 7 days before expiry, not yet warned | Email type `warning`; set `warning_sent = TRUE` |
| 2. Grace start | Past `end_date`, before `grace_end_date`, not yet notified | Email type `grace`; set `expiry_notified = TRUE`, `last_grace_email_sent = today` |
| 3. Daily grace reminder | In grace, already notified, last email ≠ today | Email type `grace`; update `last_grace_email_sent` |
| 4. Final expiry | Past `grace_end_date`, not yet closed | Email type `final`; set `status = 'expired'`, `closure_notified = TRUE` |

**Email sender:** `sendLicenseAlertEmail()` in `src/utils/notification.js`

| Type | Subject theme |
|------|---------------|
| `warning` | License expiring in N days |
| `grace` | License expired; restricted mode; UI disabled |
| `final` | Services stopped after grace period |

Recipient: configured notification email in notification service (admin distribution).

---

## 13. Audit Logging

Write operations on product licenses call `auditLicenseAction()` which persists to `license_audit_log`.

**Recorded actions:**

- `CREATE_PRODUCT_LICENSE`
- `ACTIVATE_PRODUCT_LICENSE`
- `DEACTIVATE_PRODUCT_LICENSE`
- `UPDATE_PRODUCT_LICENSE` (renew)
- `REVOKE_PRODUCT_LICENSE`
- `EXPIRE_PRODUCT_LICENSE`

**Stored details include:** `license_key`, `status`, plus action-specific fields (e.g. `updatedFields`, `reason`).

Audit failures are logged but do not block the primary operation.

---

## 14. Utilization & Reporting

**Endpoint:** `GET /api/v1/license/utilization`

Response shape per license:

```json
{
  "license_id": 1,
  "product_id": 6,
  "product_name": "TBIAM",
  "license_key": "ABC123...",
  "status": "active",
  "start_date": "...",
  "end_date": "...",
  "utilization": [
    {
      "attribute": "max_enterprise_users",
      "label": "Max Enterprise Users",
      "currentLabel": "Current Users",
      "maximum": 100,
      "current": 42,
      "percent": 42.0
    }
  ],
  "features": [
    {
      "attribute": "mfa_capability",
      "enabled": true,
      "value": "Yes"
    }
  ]
}
```

**Current usage resolution order:**

1. `metadata[current_*]` counter if present
2. `license.current_assets` for asset fields
3. `products.current_users` for user-type fields
4. `products.current_assets` for entity/device/scan fields
5. Default `0`

---

## 15. Error Codes & HTTP Status Mapping

| Code | HTTP | Context |
|------|------|---------|
| `LICENSE_ENFORCEMENT_FAILED1` | 403/429/402/503 | `enforceLicense` middleware |
| `LICENSE_ENFORCEMENT_FAILED2` | 403/429/402/503 | `enforceLicenseSIEM` middleware |
| `LICENSE_LIMIT_USER` | 403 or 429 | User count at max |
| `LICENSE_LIMIT_ASSET` | 403 or 429 | Asset count at max |
| `LICENSE_ASSET_COUNT_UNAVAILABLE` | 503 | TBPAM count failed (hard mode) |
| `LICENSE_FEATURE_DISABLED` | 403 | Feature flag is `No` |
| `LICENSE_CAPACITY_EXCEEDED` | 403 or 429 | Metadata capacity exceeded |
| `PLATFORM_LICENSE_NOT_ACTIVE` | 403 | No active platform license |
| `PLATFORM_LICENSE_MISSING` | 403 | Platform license row absent |
| `PLATFORM_LICENSE_INACTIVE` | 403 | Platform license wrong status |
| `PLATFORM_LICENSE_EXPIRED` | 403 | Past grace period |
| `PLATFORM_LICENSE_REJECTED` | 403 | Login middleware rejection |
| `PLATFORM_USER_LIMIT_REACHED` | 403/409/429 | Platform user cap |
| `PLATFORM_ASSET_LIMIT_REACHED` | 403/429 | Platform asset cap |
| `ADMIN_LICENSE_LIMIT_EXCEEDED` | 403/429 | Admin slot full |
| `USER_LICENSE_LIMIT_EXCEEDED` | 403/429 | User slot full |
| `FIRST_USER_MUST_BE_SUPERADMIN` | 400 | Bootstrap rule violation |
| `LICENSE_ADMIN_REQUIRED` | 403 | Super admin required |
| `ROLE_PERMISSIONS_LOOKUP_FAILED` | 400 | RBAC catalog unreachable |
| `ADMIN_LICENSE_PERMISSIONS_LOOKUP_FAILED` | 503 | Admin permission catalog fetch failed |
| `MFA_NOT_LICENSED` | 403 | MFA not in platform license |
| `PRODUCT_LICENSE_MISSING` | 403 | No product license for code |
| `PRODUCT_LICENSE_INACTIVE` | 403 | Product license wrong status |
| `PRODUCT_LICENSE_EXPIRED` | 403 | Product license past grace |
| `PRODUCT_LICENSE_REJECTED` | 403 | Product middleware rejection |

**Enforcement mode impact:**

- `hard` → HTTP **403** on limit exceeded
- `soft` → HTTP **429** on limit exceeded (rate-limit semantics)

No active product license → HTTP **402** (Payment Required semantics).

---

## 16. Caching

| Cache | Location | TTL | Key |
|-------|----------|-----|-----|
| Platform license | `licensingService.js` (NodeCache) | 30 seconds | `platform-license` |
| Product license by code | `licensingService.js` | 30 seconds | `product-license:{code}` |
| Admin permission names | `platformLicenseRoleValidation.js` | 5 minutes | In-memory module variable |

Platform cache refreshed after `createUserWithPlatformLimit` commits.

---

## 17. Source File Map

| File | Role |
|------|------|
| `src/database/db.js` | Schema: `products`, `product_licenses`, `platform_license`, `license_audit_log` |
| `src/services/licenseIntegration.js` | License CRUD, platform license upsert, product catalog |
| `src/services/licenseService.js` | Runtime limit checks, feature/capacity enforcement |
| `src/services/licensingService.js` | Cached lookups, transactional user create with limits |
| `src/services/licenseProductConfig.js` | Per-product field definitions and validation rules |
| `src/services/licenseUtilization.js` | Utilization snapshot builder |
| `src/services/licenseAuditService.js` | Audit log write/read |
| `src/services/platformLicenseRoleValidation.js` | Admin vs user bucket via RBAC |
| `src/middleware/licenseMiddleware.js` | Product + platform enforcement middleware |
| `src/middleware/platformLicenseMiddleware.js` | Login-time platform check + super_admin bypass |
| `src/middleware/productLicenseMiddleware.js` | Product code validity middleware |
| `src/middleware/licenseAdminMiddleware.js` | Super admin gate for license admin APIs |
| `src/routes/license.js` | `/api/v1/license/*` REST API |
| `src/routes/licensing.js` | Example licensing-protected routes |
| `src/routes/index.js` | Proxy license gates + public info endpoints |
| `src/routes/auth.js` | Register/login license middleware hooks |
| `src/routes/tbiam.js` | TBIAM user create limit enforcement |
| `src/utils/licenseEngine.js` | Expiry cron scheduler |
| `src/utils/notification.js` | `sendLicenseAlertEmail()` |
| `src/services/authIntegration.js` | Platform license counter management in auth flows |
| `src/services/ldap/ldapProvisioningService.js` | LDAP sync license checks |
| `src/controllers/asset.controller.js` | Platform asset limit enforcement |
| `src/modules/mfa/mfa.service.js` | MFA license feature check |
| `src/index.js` | Starts license cron on server boot |

---

## 18. Sequence Diagrams

### 18.1 Product proxy request (license gate)

```mermaid
sequenceDiagram
    participant Client
    participant Gateway
    participant DB as PostgreSQL
    participant Service as Downstream Service

    Client->>Gateway: GET /tbsiem/... (Bearer token)
    Gateway->>Gateway: verifyToken (if configured)
    Gateway->>DB: SELECT active product_licenses WHERE product_id = TBSIEM_PRODUCT_ID
    alt No active license
        Gateway-->>Client: 403 No active license
    else License valid
        Gateway->>Gateway: attach req.license
        Gateway->>Service: Proxy request
        Service-->>Gateway: Response
        Gateway-->>Client: Response
    end
```

### 18.2 User registration (platform license)

```mermaid
sequenceDiagram
    participant Client
    participant Gateway
    participant MW as enforcePlatformProductLicense
    participant Auth as authIntegration
    participant RBAC
    participant DB as PostgreSQL

    Client->>Gateway: POST /api/auth/register { roles: [...] }
    Gateway->>MW: Check platform license
    alt First user (count=0)
        MW->>MW: Require super_admin role
        MW-->>Gateway: req.platformBootstrap = true
    else Existing users
        MW->>DB: SELECT platform_license (active)
        MW->>RBAC: getUserTypeFromRoles(roles)
        RBAC-->>MW: { isAdmin }
        alt Admin limit reached OR User limit reached
            MW-->>Client: 403/429 limit exceeded
        end
    end
    Gateway->>Auth: registerUser()
    Auth->>DB: BEGIN → insert user → increment current_admins/users → COMMIT
    Auth-->>Client: 201 Created
```

### 18.3 Product license expiry cron

```mermaid
sequenceDiagram
    participant Cron as licenseEngine cron
    participant DB as PostgreSQL
    participant Email as notification.js

    Cron->>DB: SELECT product_licenses (issued/active/validated)
    loop Each license
        alt 7 days before expiry
            Cron->>Email: sendLicenseAlertEmail(type=warning)
            Cron->>DB: UPDATE warning_sent = TRUE
        else Grace period started
            Cron->>Email: sendLicenseAlertEmail(type=grace)
            Cron->>DB: UPDATE expiry_notified = TRUE
        else Daily grace reminder
            Cron->>Email: sendLicenseAlertEmail(type=grace)
            Cron->>DB: UPDATE last_grace_email_sent = today
        else Past grace_end_date
            Cron->>Email: sendLicenseAlertEmail(type=final)
            Cron->>DB: UPDATE status = expired, closure_notified = TRUE
        end
    end
```

---

## Appendix: Quick Operational Checklist

1. **Configure product IDs** in `.env` (`TBSIEM_PRODUCT_ID`, etc.)
2. **Create platform license** via `POST /api/v1/license/platform-license`
3. **Create product licenses** via `POST /api/v1/license/product-licenses`
4. **Activate** via `PATCH /api/v1/license/:id/activate`
5. **Set cron** with `SCHEDULE_TIME` and `TIMEZONE` for expiry notifications
6. **Monitor utilization** via `GET /api/v1/license/utilization`
7. **Review audit trail** via `GET /api/v1/license/audit`

---

*Generated from source analysis of `dist-api-gateway` license modules. Last updated: 2026-03-19.*
