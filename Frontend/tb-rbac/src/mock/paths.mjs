/** Flat sidebar routes aligned with /project navSections. */

export const SETTINGS_PATHS = {
  dashboard: "/settings/dashboard",
  users: "/settings/users",
  ldap: "/settings/ldap",
  groups: "/settings/groups",
  profiles: "/settings/profiles",
  roles: "/settings/roles",
  permissions: "/settings/permissions",
  scopes: "/settings/scopes",
  policies: "/settings/policies",
  evaluation: "/settings/evaluation",
  requests: "/settings/requests",
  logs: "/settings/logs",
  audit: "/settings/audit",
  profile: "/settings/profile",
};

/** @deprecated horizontal tabs removed — kept for redirect helpers / tests */
export const USERS_TABS = [
  { id: "dashboard", label: "Dashboard", to: SETTINGS_PATHS.dashboard },
  { id: "list", label: "Users", to: SETTINGS_PATHS.users },
  { id: "groups", label: "Groups", to: SETTINGS_PATHS.groups },
  { id: "profiles", label: "Profiles", to: SETTINGS_PATHS.profiles },
];

/** @deprecated */
export const ROLES_TABS = [
  { id: "roles", label: "Roles", to: SETTINGS_PATHS.roles, end: true },
  { id: "scopes", label: "Scopes", to: SETTINGS_PATHS.scopes },
  { id: "policies", label: "Policies", to: SETTINGS_PATHS.policies },
];

export function resolveSettingsSection(pathname) {
  if (!pathname) return "dashboard";
  if (pathname.includes("/groups")) return "groups";
  if (pathname.includes("/ldap")) return "ldap";
  if (pathname.includes("/profiles") && !pathname.endsWith("/profile")) return "profiles";
  if (pathname.includes("/permissions")) return "permissions";
  if (pathname.includes("/scopes")) return "scopes";
  if (pathname.includes("/policies")) return "policies";
  if (pathname.includes("/evaluation")) return "evaluation";
  if (pathname.includes("/requests")) return "requests";
  if (pathname.includes("/logs")) return "logs";
  if (pathname.includes("/audit")) return "audit";
  if (pathname.endsWith("/profile")) return "profile";
  if (pathname.includes("/roles")) return "roles";
  if (pathname.includes("/users")) return "users";
  if (pathname.includes("/dashboard")) return "dashboard";
  return "dashboard";
}

/** @deprecated use resolveSettingsSection */
export function resolveUsersTab(pathname) {
  if (pathname?.includes("/dashboard")) return "dashboard";
  const s = resolveSettingsSection(pathname);
  if (s === "groups" || s === "profiles") return s;
  if (s === "users") return "list";
  return "dashboard";
}

/** @deprecated use resolveSettingsSection */
export function resolveRolesTab(pathname) {
  const s = resolveSettingsSection(pathname);
  if (s === "scopes" || s === "policies" || s === "roles") return s;
  return "roles";
}
