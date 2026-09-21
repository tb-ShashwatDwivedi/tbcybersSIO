export const USERS_TABS = [
  { id: "dashboard", label: "Dashboard", to: "/settings/users/dashboard" },
  { id: "list", label: "Users", to: "/settings/users/list" },
  { id: "groups", label: "Groups", to: "/settings/users/groups" },
  { id: "profiles", label: "Profiles", to: "/settings/users/profiles" },
];

export const ROLES_TABS = [
  { id: "roles", label: "Roles", to: "/settings/roles", end: true },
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
