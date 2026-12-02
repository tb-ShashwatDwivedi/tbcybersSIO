# RBAC UI: adopt `project/` design with shared theme & components

**Date:** 2026-09-21  
**Status:** Approved (brainstorm)  
**Target:** `Frontend/tb-rbac`  
**Reference:** `/project` (Bolt mock RBAC UI)

## Goal

Bring the UX patterns from `project/` into the live RBAC microfrontend while keeping CyberSIO theme (`SharedThemeProvider`) and `@tb/cybersio-platform-shared` components. Mock data only; no backend work.

## Decisions

| Topic | Choice |
|-------|--------|
| Scope | Polish Users, Roles, Permissions, Profile + add Dashboard, Groups, Scopes, Policies, Profiles (entity) |
| Data | Mock/seed only |
| Sidebar | Keep 4 links: Users, Roles, Permissions, Profile |
| Secondary nav | In-page tabs (hub pattern) |
| Approach | Hub tabs by domain |

## Out of scope

- Authorization / Audit pages from `project/` (Evaluation, Requests, Logs, Audit)
- Real API integration
- Changes to `CommonLayout` / shared-lib (unless blocked; prefer avoid)
- Porting `project/` custom UI kit (Button, Card, DataTable, slate-950 shell, own sidebar)

## Architecture

### Shell (unchanged)

`SharedThemeProvider` → `SharedUserProvider` → `SharedConfigProvider` → `BrowserRouter` → `CommonLayout` (`toolName="Settings"`, existing 4 nav items).

### Routing & tabs

| Sidebar | Base path | In-page tabs |
|---------|-----------|--------------|
| Users | `/settings/users` | Dashboard · Users · Groups · Profiles |
| Roles | `/settings/roles` | Roles · Scopes · Policies |
| Permissions | `/settings/permissions` | None (list only) |
| Profile | `/settings/profile` | None (logged-in user profile) |

**Nested paths (bookmarkable):**

- Users hub:
  - `/settings/users` → redirect → `/settings/users/dashboard`
  - `/settings/users/dashboard` — Dashboard tab
  - `/settings/users/list` — Users tab
  - `/settings/users/groups` — Groups tab
  - `/settings/users/profiles` — Profiles (entities) tab
- Roles hub:
  - `/settings/roles` — Roles tab
  - `/settings/roles/scopes` — Scopes tab
  - `/settings/roles/policies` — Policies tab
- Redirect: `/settings` → `/settings/users/dashboard`

**Default tab:** Users hub opens on Dashboard; Roles hub opens on Roles.

**Note on Profiles vs Profile:**  
- **Profiles** (Users hub tab) = authorization profile entities from `project` ProfilesPage (mock).  
- **Profile** (sidebar) = current logged-in user settings page (replace stub).

### Local tab component

Add thin `SettingsTabs` in `tb-rbac` (theme tokens + link/button styles). Shared lib has no Tabs export — do not add one in this work.

### Shared components to use

`Table`, `Modal`, `DetailsDrawer`, `FormInput`, `FormSelect`, `Loader`, layout/theme providers already in use. Keep existing `PageHeader` under `pages/v2/common/`.

## Page UX

Shared list-page pattern:

1. `PageHeader` (title, subtitle, primary CTA)
2. Filter row (`FormInput` / `FormSelect`)
3. Shared `Table`
4. Row click → `DetailsDrawer`
5. Create/edit → `Modal`

### Users hub

- **Dashboard:** Stat cards (active users, roles, permissions, scopes, policies, pending-style mock count) + recent activity snippets. Cards navigate to matching hub tab. Theme-aware surfaces (light/dark), not forced `slate-950`.
- **Users:** Keep create user, detail drawer, manage access; polish columns/badges toward `project` density.
- **Groups:** Table (name, members, roles, source, status); drawer for members / assign role; create modal.
- **Profiles:** Entity list + drawer from `project` ProfilesPage (mock attributes).

### Roles hub

- **Roles:** Keep create + detail drawer; align with project where cheap.
- **Scopes:** Filters (tenant/product/type); drawer; create modal. Types: Tenant / Product / Asset.
- **Policies:** List with status toggle (mock); create modal with simplified conditions.

### Permissions

Polish filters + create modal to match project; no hub tabs.

### Profile (sidebar)

Replace stub with a real mock current-user profile view (identity summary + roles/groups display).

## Data

- Location: `Frontend/tb-rbac/src/mock/` (seed + small context or module with CRUD helpers).
- Shape: Inspired by `project/src/data/seed.ts` and `StoreContext`, simplified for UI needs.
- All pages in this pass read/write mock only. Backend untouched.

## Empty / error handling

- Empty filter results: simple empty message (and clear filters if trivial).
- Create forms: required-field guards only.
- No new toast system unless shared already exposes one in-app.

## File plan (`Frontend/tb-rbac`)

| Area | Action |
|------|--------|
| `src/App.jsx` | Nested routes + redirects |
| `src/pages/v2/common/SettingsTabs.jsx` | New |
| `src/pages/v2/dashboard/` | New |
| `src/pages/v2/groups/` | New |
| `src/pages/v2/profiles/` | New (entity Profiles) |
| `src/pages/v2/scopes/` | New |
| `src/pages/v2/policies/` | New |
| `src/pages/v2/users/`, `roles/`, `permissions/`, `profile/` | Polish + wire mock |
| `src/mock/` | New seed + store |

Do not commit or depend on shipping the `/project` folder as runtime code; it remains a design reference.

## Verification

- Manual: tab navigation, drawer/modal flows, theme light/dark on new pages.
- One small runnable check: mock filter helper and/or tab path resolve (assert / tiny script). No new test framework.

## Success criteria

1. Sidebar still shows only Users, Roles, Permissions, Profile.
2. Dashboard, Groups, Profiles reachable under Users hub tabs; Scopes, Policies under Roles hub tabs.
3. UI mirrors `project/` structure/interaction without copying its custom dark kit.
4. All new/changed pages use shared components + existing theme.
5. Mock data only; no API calls required for the new surfaces.
