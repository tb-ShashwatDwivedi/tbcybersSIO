# RBAC UI from `project/` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port `project/` RBAC UX into `Frontend/tb-rbac` using hub tabs + mock data, while keeping CyberSIO theme and `@tb/cybersio-platform-shared` components.

**Architecture:** Keep `CommonLayout` sidebar (Users / Roles / Permissions / Profile). Add nested routes and a local `SettingsTabs` strip. Users hub hosts Dashboard · Users · Groups · Profiles; Roles hub hosts Roles · Scopes · Policies. One React mock context (`RbacMockProvider`) backs all pages. `/project` stays design reference only — never import it at runtime.

**Tech Stack:** React 18, react-router-dom 7, Tailwind 3, lucide-react, `@tb/cybersio-platform-shared` (`Table`, `Modal`, `DetailsDrawer`, `FormInput`, `FormSelect`, theme providers), Node assert self-check (no new test framework).

## Global Constraints

- Spec: `docs/superpowers/specs/2026-09-21-rbac-ui-from-project-design.md`
- Mock data only — no backend / API calls for new surfaces
- Do not modify `Frontend/shared-lib` unless blocked
- Do not port `project/` custom UI kit or dark-only slate shell
- Sidebar stays exactly 4 items; extras only via in-page tabs
- Theme-aware classes (`dark:` / existing `btn-primary`) — no forced `bg-slate-950` page shells
- Prefer fewest files; reuse existing v2 Users/Roles/Permissions patterns
- One runnable check: `node Frontend/tb-rbac/scripts/check-rbac-mock.mjs`

## File map

| File | Responsibility |
|------|----------------|
| `Frontend/tb-rbac/src/mock/seed.js` | Seed arrays (users, groups, profiles, roles, permissions, scopes, policies, activity) |
| `Frontend/tb-rbac/src/mock/filters.js` | Pure filter helpers used by pages + self-check |
| `Frontend/tb-rbac/src/mock/RbacMockContext.jsx` | Provider + `useRbacMock` CRUD |
| `Frontend/tb-rbac/scripts/check-rbac-mock.mjs` | Assert filter + path helpers |
| `Frontend/tb-rbac/src/mock/paths.js` | Tab path constants / resolve helpers |
| `Frontend/tb-rbac/src/pages/v2/common/SettingsTabs.jsx` | In-page tab strip |
| `Frontend/tb-rbac/src/pages/v2/users/UsersHub.jsx` | Users hub shell + tabs + `<Outlet />` |
| `Frontend/tb-rbac/src/pages/v2/roles/RolesHub.jsx` | Roles hub shell + tabs + `<Outlet />` |
| `Frontend/tb-rbac/src/pages/v2/dashboard/Dashboard.jsx` | Dashboard stats + activity |
| `Frontend/tb-rbac/src/pages/v2/groups/Groups.jsx` (+ Create/Details as needed) | Groups list/drawer/modal |
| `Frontend/tb-rbac/src/pages/v2/profiles/Profiles.jsx` | Entity profiles list/drawer/modal |
| `Frontend/tb-rbac/src/pages/v2/scopes/Scopes.jsx` | Scopes list/drawer/modal |
| `Frontend/tb-rbac/src/pages/v2/policies/Policies.jsx` | Policies list/toggle/modal |
| `Frontend/tb-rbac/src/pages/v2/users/*` | Wire to mock; keep create/drawer/access |
| `Frontend/tb-rbac/src/pages/v2/roles/*` | Wire to mock |
| `Frontend/tb-rbac/src/pages/v2/permissions/Permissions.jsx` | Wire to mock + create modal |
| `Frontend/tb-rbac/src/pages/v2/profile/Profile.jsx` | Logged-in user mock profile |
| `Frontend/tb-rbac/src/App.jsx` | Provider + nested routes + redirects |
| `Frontend/tb-rbac/src/index.css` | Optional shared filter-toolbar classes for new pages |

---

### Task 1: Mock seed, filters, paths, and self-check

**Files:**
- Create: `Frontend/tb-rbac/src/mock/seed.js`
- Create: `Frontend/tb-rbac/src/mock/filters.js`
- Create: `Frontend/tb-rbac/src/mock/paths.js`
- Create: `Frontend/tb-rbac/scripts/check-rbac-mock.mjs`

**Interfaces:**
- Consumes: none
- Produces:
  - `seed`: `{ tenants, products, users, groups, profiles, roles, permissions, scopes, policies, activity }`
  - `filterUsers(users, { query, tenant, status, source })` → filtered array
  - `filterBySearch(items, query, fields)` → filtered array
  - `USERS_TABS`, `ROLES_TABS`, `resolveUsersTab(pathname)`, `resolveRolesTab(pathname)`

- [ ] **Step 1: Write failing self-check**

```js
// Frontend/tb-rbac/scripts/check-rbac-mock.mjs
import assert from "node:assert/strict";
import { filterUsers } from "../src/mock/filters.js";
import { resolveUsersTab, resolveRolesTab } from "../src/mock/paths.js";

const users = [
  { id: "1", name: "Ada", email: "a@x.com", tenant: "Acme Corp", status: "Active", source: "SAML" },
  { id: "2", name: "Bob", email: "b@x.com", tenant: "Globex Inc", status: "Inactive", source: "OIDC" },
];

assert.equal(filterUsers(users, { query: "ada", tenant: "all", status: "all", source: "all" }).length, 1);
assert.equal(filterUsers(users, { query: "", tenant: "Globex Inc", status: "all", source: "all" })[0].id, "2");
assert.equal(resolveUsersTab("/settings/users/dashboard"), "dashboard");
assert.equal(resolveUsersTab("/settings/users/list"), "list");
assert.equal(resolveUsersTab("/settings/users/groups"), "groups");
assert.equal(resolveRolesTab("/settings/roles"), "roles");
assert.equal(resolveRolesTab("/settings/roles/scopes"), "scopes");
console.log("check-rbac-mock: ok");
```

- [ ] **Step 2: Run check — expect FAIL (modules missing)**

Run: `node Frontend/tb-rbac/scripts/check-rbac-mock.mjs`  
Expected: ERR_MODULE_NOT_FOUND for `filters.js` or `paths.js`

- [ ] **Step 3: Implement `paths.js`**

```js
// Frontend/tb-rbac/src/mock/paths.js
export const USERS_TABS = [
  { id: "dashboard", label: "Dashboard", to: "/settings/users/dashboard" },
  { id: "list", label: "Users", to: "/settings/users/list" },
  { id: "groups", label: "Groups", to: "/settings/users/groups" },
  { id: "profiles", label: "Profiles", to: "/settings/users/profiles" },
];

export const ROLES_TABS = [
  { id: "roles", label: "Roles", to: "/settings/roles" },
  { id: "scopes", label: "Scopes", to: "/settings/roles/scopes" },
  { id: "policies", label: "Policies", to: "/settings/roles/policies" },
];

export function resolveUsersTab(pathname) {
  if (pathname.endsWith("/groups")) return "groups";
  if (pathname.endsWith("/profiles")) return "profiles";
  if (pathname.endsWith("/list")) return "list";
  if (pathname.endsWith("/dashboard") || pathname === "/settings/users") return "dashboard";
  return "dashboard";
}

export function resolveRolesTab(pathname) {
  if (pathname.endsWith("/scopes")) return "scopes";
  if (pathname.endsWith("/policies")) return "policies";
  return "roles";
}
```

- [ ] **Step 4: Implement `filters.js`**

```js
// Frontend/tb-rbac/src/mock/filters.js
export function filterUsers(users, { query = "", tenant = "all", status = "all", source = "all" } = {}) {
  const search = query.trim().toLowerCase();
  return users.filter((user) => {
    const hay = `${user.name} ${user.email} ${user.id} ${(user.groups || []).join(" ")} ${(user.roles || []).join(" ")}`.toLowerCase();
    const matchesSearch = !search || hay.includes(search);
    const matchesTenant = tenant === "all" || user.tenant === tenant;
    const matchesStatus = status === "all" || user.status === status;
    const matchesSource = source === "all" || user.source === source;
    return matchesSearch && matchesTenant && matchesStatus && matchesSource;
  });
}

export function filterBySearch(items, query, fields = ["name"]) {
  const search = (query || "").trim().toLowerCase();
  if (!search) return items;
  return items.filter((item) =>
    fields.some((field) => String(item[field] ?? "").toLowerCase().includes(search))
  );
}
```

- [ ] **Step 5: Implement `seed.js`**

Copy a **trimmed** subset from `project/src/data/seed.ts` into plain JS. Normalize status display to title case used by existing v2 UI (`Active` / `Inactive`) and identity field `source` (map from `identitySource`). Include at least:

- 5 users, 4 groups, 4 profiles, 5 roles, 8+ permissions, 4 scopes, 3 policies
- `activity`: 5–8 mock recent events `{ id, text, at, kind }` for Dashboard
- `tenants`, `products` string arrays

Shape examples:

```js
// users entry
{
  id: "USR-001",
  name: "John Smith",
  email: "john.smith@company.com",
  source: "AD/LDAP",
  groups: ["SOC-Analysts", "Patch-Team"],
  roles: ["SOC_ANALYST", "INCIDENT_RESPONDER"],
  role: "SOC_ANALYST, INCIDENT_RESPONDER", // keep string for existing Users table if needed
  tenant: "Acme Corp",
  status: "Active",
  lastActivity: "2026-09-17 10:42",
  profile: "SOC Profile",
}
```

Do **not** import TypeScript from `/project`. Hand-port values.

- [ ] **Step 6: Re-run check — expect PASS**

Run: `node Frontend/tb-rbac/scripts/check-rbac-mock.mjs`  
Expected: `check-rbac-mock: ok`

- [ ] **Step 7: Commit**

```bash
git add Frontend/tb-rbac/src/mock Frontend/tb-rbac/scripts/check-rbac-mock.mjs
git commit -m "feat(rbac): add mock seed, filters, and path helpers"
```

---

### Task 2: `RbacMockContext` provider

**Files:**
- Create: `Frontend/tb-rbac/src/mock/RbacMockContext.jsx`
- Modify: `Frontend/tb-rbac/src/App.jsx` (wrap provider only; routes in Task 3)

**Interfaces:**
- Consumes: `seed` from `./seed.js`
- Produces: `RbacMockProvider`, `useRbacMock()` returning state + mutators:

```js
{
  users, groups, profiles, roles, permissions, scopes, policies, activity, tenants, products,
  addUser(form), updateUser(id, patch), setUserRoles(id, roles),
  addGroup(form), updateGroup(id, patch),
  addProfile(form),
  addRole(form),
  addPermission(form),
  addScope(form),
  addPolicy(form), togglePolicyStatus(id),
}
```

- [ ] **Step 1: Create context with useState seeded from seed**

```jsx
// Frontend/tb-rbac/src/mock/RbacMockContext.jsx
import React, { createContext, useContext, useMemo, useState } from "react";
import { activity as seedActivity, groups as seedGroups, permissions as seedPermissions, policies as seedPolicies, products, profiles as seedProfiles, roles as seedRoles, scopes as seedScopes, tenants, users as seedUsers } from "./seed.js";

const RbacMockContext = createContext(null);

export function RbacMockProvider({ children }) {
  const [users, setUsers] = useState(seedUsers);
  const [groups, setGroups] = useState(seedGroups);
  const [profiles, setProfiles] = useState(seedProfiles);
  const [roles, setRoles] = useState(seedRoles);
  const [permissions, setPermissions] = useState(seedPermissions);
  const [scopes, setScopes] = useState(seedScopes);
  const [policies, setPolicies] = useState(seedPolicies);
  const [activity] = useState(seedActivity);

  const value = useMemo(() => ({
    users, groups, profiles, roles, permissions, scopes, policies, activity, tenants, products,
    addUser: (form) => setUsers((cur) => [...cur, {
      ...form,
      id: `USR-${String(cur.length + 1).padStart(3, "0")}`,
      groups: form.groups || [],
      roles: form.roles || [],
      role: (form.roles || []).join(", ") || "Unassigned",
      status: "Active",
      lastActivity: "Never",
    }]),
    updateUser: (id, patch) => setUsers((cur) => cur.map((u) => (u.id === id ? { ...u, ...patch } : u))),
    setUserRoles: (id, roles) => setUsers((cur) => cur.map((u) => (
      u.id === id ? { ...u, roles, role: roles.join(", ") || "Unassigned" } : u
    ))),
    addGroup: (form) => setGroups((cur) => [...cur, {
      id: `g${cur.length + 1}`, members: [], roles: [], status: "Active", attributes: [], ...form,
    }]),
    updateGroup: (id, patch) => setGroups((cur) => cur.map((g) => (g.id === id ? { ...g, ...patch } : g))),
    addProfile: (form) => setProfiles((cur) => [...cur, {
      id: `pr${cur.length + 1}`, users: 0, groups: [], attributes: [], roles: [], status: "Active", ...form,
    }]),
    addRole: (form) => setRoles((cur) => [...cur, {
      id: `role-${cur.length + 1}`, permissions: 0, users: 0, groups: 0, scopes: 0, policies: 0, status: "Active", ...form,
    }]),
    addPermission: (form) => setPermissions((cur) => [...cur, { status: "Active", ...form, id: form.id || form.canonicalId }]),
    addScope: (form) => setScopes((cur) => [...cur, {
      id: `s${cur.length + 1}`, objects: [], assignedRoles: [], status: "Active", ...form,
    }]),
    addPolicy: (form) => setPolicies((cur) => [...cur, {
      id: `pol${cur.length + 1}`, conditions: [], status: "on", priority: cur.length + 1, ...form,
    }]),
    togglePolicyStatus: (id) => setPolicies((cur) => cur.map((p) => (
      p.id === id ? { ...p, status: p.status === "on" ? "off" : "on" } : p
    ))),
  }), [users, groups, profiles, roles, permissions, scopes, policies, activity]);

  return <RbacMockContext.Provider value={value}>{children}</RbacMockContext.Provider>;
}

export function useRbacMock() {
  const ctx = useContext(RbacMockContext);
  if (!ctx) throw new Error("useRbacMock must be used within RbacMockProvider");
  return ctx;
}
```

- [ ] **Step 2: Wrap App providers**

Inside `App`, nest `<RbacMockProvider>` under existing shared providers (inside `SharedConfigProvider`, outside or around `BrowserRouter` — prefer **inside** `BrowserRouter` is fine; put it wrapping `AppRoutes` children so routes can call the hook):

```jsx
<SharedThemeProvider>
  <SharedUserProvider>
    <SharedConfigProvider>
      <RbacMockProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </RbacMockProvider>
    </SharedConfigProvider>
  </SharedUserProvider>
</SharedThemeProvider>
```

- [ ] **Step 3: Commit**

```bash
git add Frontend/tb-rbac/src/mock/RbacMockContext.jsx Frontend/tb-rbac/src/App.jsx
git commit -m "feat(rbac): add RbacMockProvider for UI mock state"
```

---

### Task 3: SettingsTabs + hub shells + nested routes

**Files:**
- Create: `Frontend/tb-rbac/src/pages/v2/common/SettingsTabs.jsx`
- Create: `Frontend/tb-rbac/src/pages/v2/users/UsersHub.jsx`
- Create: `Frontend/tb-rbac/src/pages/v2/roles/RolesHub.jsx`
- Modify: `Frontend/tb-rbac/src/App.jsx` (routes)
- Create stub pages if missing so routes compile: Dashboard, Groups, Profiles, Scopes, Policies (minimal `export default function(){return <div/>}`)

**Interfaces:**
- Consumes: `USERS_TABS`, `ROLES_TABS` from `mock/paths.js`
- Produces: hub layouts that render tabs + `<Outlet />`

- [ ] **Step 1: Implement SettingsTabs**

```jsx
// Frontend/tb-rbac/src/pages/v2/common/SettingsTabs.jsx
import React from "react";
import { NavLink } from "react-router-dom";

export default function SettingsTabs({ items }) {
  return (
    <div className="mb-5 flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-700">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end === true}
          className={({ isActive }) =>
            [
              "px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors",
              isActive
                ? "border-primary text-primary"
                : "border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200",
            ].join(" ")
          }
        >
          {item.label}
        </NavLink>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: UsersHub / RolesHub**

```jsx
// UsersHub.jsx
import React from "react";
import { Outlet } from "react-router-dom";
import SettingsTabs from "../common/SettingsTabs";
import { USERS_TABS } from "../../../mock/paths";

export default function UsersHub() {
  return (
    <div className="min-h-full text-slate-700 dark:text-slate-300">
      <SettingsTabs items={USERS_TABS} />
      <Outlet />
    </div>
  );
}
```

```jsx
// RolesHub.jsx — same with ROLES_TABS; Roles tab `to: "/settings/roles"` needs `end: true` on that tab item so scopes/policies are not both active. Update ROLES_TABS:
// { id: "roles", label: "Roles", to: "/settings/roles", end: true }
```

Update `ROLES_TABS` in `paths.js` to set `end: true` on the Roles item. Re-run self-check (still passes).

- [ ] **Step 3: Wire nested routes in App.jsx**

Keep sidebar `navigation` hrefs as `/settings/users`, `/settings/roles`, `/settings/permissions`, `/settings/profile`.

Replace routes block with:

```jsx
<Route path="/settings" element={<Navigate to="/settings/users/dashboard" replace />} />

<Route
  path="/settings/users"
  element={isAdminUser ? <UsersHub /> : <Navigate to="/cybersio" replace />}
>
  <Route index element={<Navigate to="dashboard" replace />} />
  <Route path="dashboard" element={<Dashboard />} />
  <Route path="list" element={<Users />} />
  <Route path="groups" element={<Groups />} />
  <Route path="profiles" element={<Profiles />} />
</Route>

<Route
  path="/settings/roles"
  element={isAdminUser ? <RolesHub /> : <Navigate to="/cybersio" replace />}
>
  <Route index element={<Roles />} />
  <Route path="scopes" element={<Scopes />} />
  <Route path="policies" element={<Policies />} />
</Route>

<Route path="/settings/permissions" element={isAdminUser ? <Permissions /> : <Navigate to="/cybersio" replace />} />
<Route path="/settings/profile" element={isAdminUser ? <Profile /> : <Navigate to="/cybersio" replace />} />
```

Import new pages. Users page currently lives at `/settings/users` — after this it is `/settings/users/list`.

- [ ] **Step 4: Smoke-check route module graph**

Run: `node Frontend/tb-rbac/scripts/check-rbac-mock.mjs`  
Expected: still `ok`

Manual (when app can run): open `/settings/users` → lands on Dashboard tab; click Users → `/settings/users/list`.

- [ ] **Step 5: Commit**

```bash
git add Frontend/tb-rbac/src/pages/v2/common/SettingsTabs.jsx \
  Frontend/tb-rbac/src/pages/v2/users/UsersHub.jsx \
  Frontend/tb-rbac/src/pages/v2/roles/RolesHub.jsx \
  Frontend/tb-rbac/src/pages/v2/dashboard/Dashboard.jsx \
  Frontend/tb-rbac/src/pages/v2/groups/Groups.jsx \
  Frontend/tb-rbac/src/pages/v2/profiles/Profiles.jsx \
  Frontend/tb-rbac/src/pages/v2/scopes/Scopes.jsx \
  Frontend/tb-rbac/src/pages/v2/policies/Policies.jsx \
  Frontend/tb-rbac/src/mock/paths.js \
  Frontend/tb-rbac/src/App.jsx
git commit -m "feat(rbac): add SettingsTabs hubs and nested settings routes"
```

---

### Task 4: Dashboard page

**Files:**
- Modify: `Frontend/tb-rbac/src/pages/v2/dashboard/Dashboard.jsx`

**Interfaces:**
- Consumes: `useRbacMock()`, `useNavigate()`
- Produces: working Dashboard UI

- [ ] **Step 1: Implement Dashboard**

Use theme-aware cards:

```jsx
function StatCard({ label, value, sub, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-primary/40 dark:border-slate-700 dark:bg-slate-900/60"
    >
      <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{label}</div>
      {sub && <div className="mt-1 text-[10px] text-slate-500">{sub}</div>}
    </button>
  );
}
```

Stats from mock:

- Active users → `/settings/users/list`
- Roles count → `/settings/roles`
- Permissions → `/settings/permissions`
- Scopes → `/settings/roles/scopes`
- Policies (status `on`) → `/settings/roles/policies`
- Groups → `/settings/users/groups`

Also list `activity` (title “Recent activity”).

Page header: title `Dashboard`, description `Overview of identity, access, and authorization activity`.

- [ ] **Step 2: Manual check** — cards navigate; light/dark readable

- [ ] **Step 3: Commit**

```bash
git add Frontend/tb-rbac/src/pages/v2/dashboard/Dashboard.jsx
git commit -m "feat(rbac): add mock Dashboard under Users hub"
```

---

### Task 5: Wire Users page to mock

**Files:**
- Modify: `Frontend/tb-rbac/src/pages/v2/users/Users.jsx`
- Modify related create/details/access files only if needed for mock shape

**Interfaces:**
- Consumes: `useRbacMock()`, `filterUsers`

- [ ] **Step 1: Replace local `initialUsers` / `useState(users)` with mock**

```jsx
const { users, addUser, setUserRoles, tenants } = useRbacMock();
// tenant options: [{ value: "all", label: "All Tenants" }, ...tenants.map(t => ({ value: t, label: t }))]
// filtered via filterUsers(users, { query, tenant, status, source })
// saveUser -> addUser(form)
// saveAccess -> setUserRoles(accessUser.id, roles)
```

Ensure table columns still work: if columns expect `groups` string, map `Array.isArray(user.groups) ? user.groups.join(", ") : user.groups` in column render or normalize in seed.

- [ ] **Step 2: Remove unused local seed constants that duplicate mock**

- [ ] **Step 3: Manual** — create user, open drawer, manage access updates table

- [ ] **Step 4: Commit**

```bash
git add Frontend/tb-rbac/src/pages/v2/users/
git commit -m "feat(rbac): wire Users page to RbacMockProvider"
```

---

### Task 6: Groups page

**Files:**
- Create/Modify: `Frontend/tb-rbac/src/pages/v2/groups/Groups.jsx`
- Optional: `CreateGroup.jsx`, `GroupDetails.jsx` in same folder if file would exceed ~250 lines

**Interfaces:**
- Consumes: `useRbacMock()`, shared `Table`/`Modal`/`DetailsDrawer`/`FormInput`

- [ ] **Step 1: Implement list + filters + create + drawer**

Columns: Group Name (+ description), Members (count), Assigned Roles (badges), Source, Status.

Behaviors:

- Search by name via `filterBySearch(groups, query, ["name", "description"])`
- Create modal: name + description required → `addGroup`
- Drawer: show members list, roles, attributes; optional “Assign role” = `updateGroup` appending role name from select of `roles.map(r => r.name)`

Follow Users.jsx structure for drawers/modals.

- [ ] **Step 2: Manual** — create group, open drawer

- [ ] **Step 3: Commit**

```bash
git add Frontend/tb-rbac/src/pages/v2/groups/
git commit -m "feat(rbac): add Groups tab with mock CRUD UI"
```

---

### Task 7: Profiles (entity) page

**Files:**
- Create/Modify: `Frontend/tb-rbac/src/pages/v2/profiles/Profiles.jsx`

**Interfaces:**
- Consumes: `useRbacMock()`

- [ ] **Step 1: Implement Profiles list**

Columns: Profile (name+description), Users count, Groups, Attributes count, Status.

Drawer: attributes grid, associated groups, roles.

Create modal: name + description required → `addProfile`.

- [ ] **Step 2: Manual check**

- [ ] **Step 3: Commit**

```bash
git add Frontend/tb-rbac/src/pages/v2/profiles/
git commit -m "feat(rbac): add Profiles entity tab under Users hub"
```

---

### Task 8: Wire Roles to mock + light polish

**Files:**
- Modify: `Frontend/tb-rbac/src/pages/v2/roles/Roles.jsx`
- Modify: `CreateRoleModal.jsx` / `RoleDetails.jsx` as needed

**Interfaces:**
- Consumes: `useRbacMock()`

- [ ] **Step 1: Replace `initialRoles` with `roles` from mock; `addRole` on create**

Keep existing filters/table/drawer. Map permission/user counts from role object fields already in seed (`permissions` as number or array length — match whatever Roles.jsx currently displays; prefer numbers like current v2 UI).

- [ ] **Step 2: Manual — Roles tab default at `/settings/roles`; create role works

- [ ] **Step 3: Commit**

```bash
git add Frontend/tb-rbac/src/pages/v2/roles/
git commit -m "feat(rbac): wire Roles page to mock store"
```

---

### Task 9: Scopes page

**Files:**
- Create/Modify: `Frontend/tb-rbac/src/pages/v2/scopes/Scopes.jsx`

**Interfaces:**
- Consumes: `useRbacMock()`

- [ ] **Step 1: Implement Scopes**

Filters: search, tenant, product, type (`Tenant` | `Product` | `Asset/Object`).

Columns: name, type, tenant, product, objects count, assigned roles, status.

Drawer: detail fields + objects list.

Create modal: name, type, tenant, product → `addScope`.

Reuse filter toolbar CSS: either extend `index.css` with `.scopes-filter-toolbar` mirroring permissions, or reuse `users-filter-toolbar` classes.

- [ ] **Step 2: Manual** — from Roles hub Scopes tab

- [ ] **Step 3: Commit**

```bash
git add Frontend/tb-rbac/src/pages/v2/scopes/ Frontend/tb-rbac/src/index.css
git commit -m "feat(rbac): add Scopes tab under Roles hub"
```

---

### Task 10: Policies page

**Files:**
- Create/Modify: `Frontend/tb-rbac/src/pages/v2/policies/Policies.jsx`

**Interfaces:**
- Consumes: `useRbacMock().policies`, `togglePolicyStatus`, `addPolicy`

- [ ] **Step 1: Implement Policies**

Columns: Policy (name+description), Resource (`product / resource`), Conditions count, Control, Priority, Status (clickable toggle calling `togglePolicyStatus`).

Create modal (simplified): name, description, product, resource, action, control (`None`|`MFA`|`Approval`) → `addPolicy` with `conditions: []`, `decision: "ALLOW"`.

- [ ] **Step 2: Manual** — toggle status flips on/off

- [ ] **Step 3: Commit**

```bash
git add Frontend/tb-rbac/src/pages/v2/policies/
git commit -m "feat(rbac): add Policies tab with mock toggle"
```

---

### Task 11: Permissions polish + create + mock wire

**Files:**
- Modify: `Frontend/tb-rbac/src/pages/v2/permissions/Permissions.jsx`

**Interfaces:**
- Consumes: `useRbacMock()`

- [ ] **Step 1: Replace static `records` with `permissions` from mock**

Add Create Permission modal (shared `Modal`): fields `canonicalId`/`id`, product, resource, action, description → `addPermission`.

Keep filters (product/resource/action/search). Empty state when filtered length 0.

- [ ] **Step 2: Manual check**

- [ ] **Step 3: Commit**

```bash
git add Frontend/tb-rbac/src/pages/v2/permissions/
git commit -m "feat(rbac): wire Permissions to mock and add create modal"
```

---

### Task 12: Sidebar Profile page (logged-in mock)

**Files:**
- Modify: `Frontend/tb-rbac/src/pages/v2/profile/Profile.jsx`

**Interfaces:**
- Consumes: `useSharedUser as useUser` (already in App) and/or first admin-like user from `useRbacMock().users` as fallback display

- [ ] **Step 1: Replace stub**

Show identity card:

- Name / email from `user_info` / `userProfile` when present
- Else fall back to mock user `USR` matching email or first Active user
- Sections: Roles, Groups, Tenant, Status (from mock user if linked)

Use theme-aware layout; no cards-for-decoration overload — one header + detail sections.

- [ ] **Step 2: Manual** — `/settings/profile` not empty

- [ ] **Step 3: Commit**

```bash
git add Frontend/tb-rbac/src/pages/v2/profile/Profile.jsx
git commit -m "feat(rbac): replace Profile stub with mock identity view"
```

---

### Task 13: Final verification

**Files:** none required unless bugs found

- [ ] **Step 1: Run self-check**

Run: `node Frontend/tb-rbac/scripts/check-rbac-mock.mjs`  
Expected: `check-rbac-mock: ok`

- [ ] **Step 2: Manual checklist (from spec success criteria)**

1. Sidebar still only Users, Roles, Permissions, Profile
2. Users hub tabs: Dashboard, Users, Groups, Profiles all work
3. Roles hub tabs: Roles, Scopes, Policies all work
4. Shared components only for tables/modals/drawers/forms
5. No API calls required for these surfaces
6. Light + dark readable

- [ ] **Step 3: Commit any fixes** (if needed) with message describing the fix

---

## Spec coverage (self-review)

| Spec requirement | Task |
|------------------|------|
| Hub tabs Users: Dashboard/Users/Groups/Profiles | 3, 4, 5, 6, 7 |
| Hub tabs Roles: Roles/Scopes/Policies | 3, 8, 9, 10 |
| Nested paths + redirects | 3 |
| SettingsTabs local only | 3 |
| Mock seed + context | 1, 2 |
| Shared components + theme | 4–12 |
| Permissions polish + create | 11 |
| Profile sidebar real page | 12 |
| Self-check script | 1, 13 |
| No Authorization/Audit pages | (omitted) |
| No shared-lib changes | (omitted) |

## Placeholder scan

None intentional. Stub pages in Task 3 are immediately replaced by Tasks 4–10.

## Type consistency

- Users list path: `/settings/users/list` (not `/settings/users`)
- Policy status: `"on"` | `"off"` in mock; UI may label Active/Inactive for display
- User `source` field (not `identitySource`) for filters matching existing v2
- Roles tab NavLink uses `end: true`
