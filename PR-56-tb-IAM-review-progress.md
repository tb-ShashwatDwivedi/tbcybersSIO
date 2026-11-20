# PR review progress — SOC-Product/tb-IAM#56

**Date:** 2026-11-12  
**Title:** tbIAM v3.0.0 release (`tbiam-backend` → `develop`)  
**Reviewed via:** `gh` CLI (GitKraken/GitHub MCP required sign-in; not available in this session)

## Done

- Pulled PR metadata, file list, and patches for backend/frontend source changes (excluded coverage HTML/lcov noise in deep read).
- Read full `apiBaseUrl.js` on branch `tbiam-backend`.
- Summarized findings for author in chat (2026-11-12).
- Second pass (2026-11-12): critical-only list; scanned `ci/backups/**/docker-compose.yaml` for secrets; verified `listRealmEvents` vs syslog export filter inconsistency.

## Not done

- Did not run backend/frontend test suites locally (tb-IAM repo not checked out here).
- Did not verify runtime behavior in CyberSIO shell vs standalone IAM dev.
- GitHub MCP / GitKraken GitHub: no authenticated namespace in session; used `gh` instead.

## 2026-11-13 — Gateway `PUT/PATCH /api/auth/:id` 401 `TOKEN_REQUIRED`

- Root cause: `Backend/dist-api-gateway/src/routes/auth.js` handlers for `PUT /:userId` and `PATCH /:userId/status` only read `Authorization: Bearer`, unlike `verifyToken` / `change-password` which also use `getAccessTokenFromReq` (HttpOnly `cybersio_access_token` cookie).
- Symptom matches cookie-only sessions (`AUTH_TOKENS_IN_BODY=false`, no `access_token` in localStorage) from auth-v2 login.
- Fix (not applied): align those routes with `getAccessTokenFromReq(req)` or mount `verifyToken`.

## 2026-11-13 — User management vs tbPAM (doc for user)

- Documented: gateway Postgres is source of truth; tb-rbac → `/api/auth/*`; tbPAM sync via `TBPAM_SERVICE_URL` internal upsert/delete; login fetches Guacamole token; frontend `TB_PAM_*` config; full TBPAM env var list from code defaults.

## 2026-11-17 — RBAC Licenses shows “old” data (validity review)

- New tb-rbac v2 `Licenses` page reads live `GET/POST /v2/api/licenses/*` (auth-v2 `cybersio.platform_licenses` / `product_licenses`); no license list in localStorage.
- Redeploying RBAC UI does not reset DB — reused Postgres ⇒ expected to show existing rows; not a stale-cache bug unless wrong `BACKEND_URL` or `rbac_selected_tenant_id`.
- Separate legacy stack: gateway `/api/v1/license` + `public.product_licenses` (LicensePanel).
