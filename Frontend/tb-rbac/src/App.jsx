import React, { Suspense, useMemo } from "react";
import {
  CommonLayout,
  Loader,
  SharedThemeProvider,
  useSharedUser as useUser,
  SharedUserProvider,
  SharedConfigProvider,
  getEffectivePermissions,
  hasAnyCybersioPermission,
  filterNavigation,
  isSuperAdminUser,
  canViewLicenses,
  normalizeRoleNames,
  hasLegacySettingsRoleAccess,
  mergeSessionRoleNames,
  readStoredUserInfo,
  UseLegacyRBACProvider,
  useLegacyRBACContext,
  AppConfigProvider,
} from "@tb/cybersio-platform-shared";
import { BrowserRouter, Routes, Route, useNavigate, useLocation, Navigate } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  UsersRound,
  IdCard,
  ShieldCheck,
  KeyRound,
  Target,
  FileText,
  Gavel,
  ClipboardList,
  History,
  UserCircle,
  Building2,
  Network,
  ScrollText,
  ShieldAlert,
} from "lucide-react";
import { Toaster } from "react-hot-toast";
import "./index.css";
import { RbacMockProvider } from "./mock/RbacMockContext";
import Permissions from "./pages/v2/permissions/Permissions";
import Profile from "./pages/v2/profile/Profile";
import Roles from "./pages/v2/roles/Roles";
import UsersPage from "./pages/v2/users/Users";
import Dashboard from "./pages/v2/dashboard/Dashboard";
import Groups from "./pages/v2/groups/Groups";
import Profiles from "./pages/v2/profiles/Profiles";
import Scopes from "./pages/v2/scopes/Scopes";
import Policies from "./pages/v2/policies/Policies";
import Evaluation from "./pages/v2/evaluation/Evaluation";
import Requests from "./pages/v2/requests/Requests";
import Audit from "./pages/v2/audit/Audit";
import Tenants from "./pages/v2/tenants/Tenants";
import LdapProviders from "./pages/v2/ldap/LdapProviders";
import Licenses from "./pages/v2/licenses/Licenses";
import { RbacTenantProvider } from "./context/RbacTenantContext";
import TenantNavbarControl from "./components/TenantNavbarControl";
import { PASSWORD_POLICY_READ_PERMS } from "./utils/passwordPolicyAccess";
import Settings from "./pages/Settings";
import LegacyPolicies from "./pages/Policies";

const LEGACY_SETTINGS_NAV = [
  {
    id: 1,
    name: "Settings",
    href: "/settings",
    icon: ShieldAlert,
    roles: ["admin", "super_admin"],
  },
  {
    id: 2,
    name: "Policies",
    href: "/settings/policies",
    icon: ScrollText,
    roles: ["admin", "super_admin"],
  },
];

const navigation = [
  {
    id: "dashboard",
    name: "Dashboard",
    href: "/settings/dashboard",
    icon: LayoutDashboard,
    permissions: ["cybersio.dashboard.read"],
  },
  {
    id: "platform-administration",
    keyparameter: "Platform Administration",
    defaultOpen: true,
    childList: [
      {
        id: "tenants",
        name: "Tenants",
        href: "/settings/tenants",
        icon: Building2,
        superAdminOnly: true,
      },
      {
        id: "licenses",
        name: "Licenses",
        href: "/settings/licenses",
        icon: ScrollText,
        roles: ["SUPER_ADMIN", "TENANT_ADMIN", "super_admin", "tenant_admin"],
      },
    ],
  },
  {
    id: "identity",
    keyparameter: "Identity & Access",
    defaultOpen: true,
    childList: [
      { id: "users", name: "Users", href: "/settings/users", icon: Users, permissions: ["cybersio.user.read"] },
      { id: "ldap", name: "AD / LDAP", href: "/settings/ldap", icon: Network, permissions: ["cybersio.ldap.read"] },
      { id: "groups", name: "Groups", href: "/settings/groups", icon: UsersRound, permissions: ["cybersio.group.read"] },
      { id: "profiles", name: "Profiles", href: "/settings/profiles", icon: IdCard, permissions: ["cybersio.profile.read"] },
      { id: "roles", name: "Roles", href: "/settings/roles", icon: ShieldCheck, permissions: ["cybersio.role.read"] },
      { id: "permissions", name: "Permissions", href: "/settings/permissions", icon: KeyRound, permissions: ["cybersio.permission.read"] },
      // TODO: Scopes are not supported yet
      // { id: "scopes", name: "Scopes", href: "/settings/scopes", icon: Target, permissions: ["cybersio.scope.read"] },
      {
        id: "policies",
        name: "Policies",
        href: "/settings/policies",
        icon: FileText,
        permissions: PASSWORD_POLICY_READ_PERMS,
      },
    ],
  },
  // {
  //   id: "authorization",
  //   keyparameter: "Authorization",
  //   defaultOpen: true,
  //   childList: [
  //     { id: "evaluation", name: "Access Evaluation", href: "/settings/evaluation", icon: Gavel, permissions: ["cybersio.authorization.read"] },
  //     { id: "requests", name: "Access Requests", href: "/settings/requests", icon: ClipboardList, permissions: ["cybersio.authorization.read"] },
  //   ],
  // },
  // {
  //   id: "audit",
  //   keyparameter: "Audit",
  //   defaultOpen: true,
  //   childList: [
  //     { id: "audit", name: "Audit logs", href: "/settings/audit", icon: History, permissions: ["cybersio.audit_log.read"] },
  //   ],
  // },
  {
    id: "profile",
    name: "My Profile",
    href: "/settings/profile",
    icon: UserCircle,
    // Always shown in Settings — session self-view; not cybersio.profile.read (admin Profiles).
  },
];

const SUPER_ADMIN_ROUTES = new Set(["/settings/tenants"]);

const ROUTE_PERMISSIONS = {
  "/settings/dashboard": ["cybersio.dashboard.read"],
  "/settings/users": ["cybersio.user.read"],
  "/settings/ldap": ["cybersio.ldap.read"],
  "/settings/groups": ["cybersio.group.read"],
  "/settings/profiles": ["cybersio.profile.read"],
  "/settings/roles": ["cybersio.role.read"],
  "/settings/permissions": ["cybersio.permission.read"],
  "/settings/scopes": ["cybersio.scope.read"],
  "/settings/policies": PASSWORD_POLICY_READ_PERMS,
  "/settings/evaluation": ["cybersio.authorization.read"],
  "/settings/requests": ["cybersio.authorization.read"],
  "/settings/audit": ["cybersio.audit_log.read"],
};

const getEffectiveRoles = (userProfile, user_info, user) =>
  mergeSessionRoleNames(user, user_info, userProfile);

const getLegacyEffectiveRoles = (userProfile, user_info, user) =>
  mergeSessionRoleNames(user, user_info, userProfile);

/** Tenants UI is SUPER_ADMIN-only — not cybersio.tenant.* permissions. */
function navigationForUser(sessionUser, roles, userPermissions) {
  const stripSuperAdminSections = (nav) =>
    nav
      .map((item) => {
        if (item.superAdminOnly) return null;
        if (Array.isArray(item.childList)) {
          const childList = item.childList.filter((child) => !child.superAdminOnly);
          if (!childList.length) return null;
          return { ...item, childList };
        }
        return item;
      })
      .filter(Boolean);

  if (isSuperAdminUser(sessionUser)) {
    return navigation;
  }
  return stripSuperAdminSections(filterNavigation(navigation, roles, userPermissions));
}

function LayoutWithContext({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user_info, userProfile, user } = useUser();
  const sessionUser = user || user_info;
  const roles = getEffectiveRoles(userProfile, user_info, sessionUser);
  const userPermissions = getEffectivePermissions(sessionUser);
  const visibleNavigation = useMemo(
    () => navigationForUser(sessionUser, roles, userPermissions),
    [roles, userPermissions, sessionUser]
  );

  return (
    <CommonLayout
      toolName="RBAC"
      navigation={visibleNavigation}
      onNavigate={(path) => navigate(path)}
      currentPath={location.pathname}
      userRole={roles}
      headerSlot={<TenantNavbarControl />}
    >
      {children}
    </CommonLayout>
  );
}

function LegacyLayoutWithContext({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user_info, userProfile, user } = useUser();
  const storedInfo = readStoredUserInfo();
  const roles = getLegacyEffectiveRoles(userProfile, user_info || storedInfo, user);

  return (
    <CommonLayout
      toolName="Settings"
      navigation={LEGACY_SETTINGS_NAV}
      onNavigate={(path) => navigate(path)}
      currentPath={location.pathname}
      userRole={roles}
    >
      {children}
    </CommonLayout>
  );
}

function getFirstAllowedSettingsPath(sessionUser) {
  const matched = Object.keys(ROUTE_PERMISSIONS).find((path) =>
    hasAnyCybersioPermission(sessionUser, ROUTE_PERMISSIONS[path])
  );
  return matched || "/settings/profile";
}

function SettingsRedirect() {
  const { user_info, user } = useUser();
  const sessionUser = user || user_info;
  return <Navigate to={getFirstAllowedSettingsPath(sessionUser)} replace />;
}

function SuperAdminGuard({ children }) {
  const { user_info, user } = useUser();
  const sessionUser = user || user_info;
  if (!isSuperAdminUser(sessionUser)) {
    return <Navigate to={getFirstAllowedSettingsPath(sessionUser)} replace />;
  }
  return children;
}

function Guard({ children }) {
  const location = useLocation();
  const { user_info, user } = useUser();
  const sessionUser = user || user_info;

  if (SUPER_ADMIN_ROUTES.has(location.pathname)) {
    return <SuperAdminGuard>{children}</SuperAdminGuard>;
  }

  if (location.pathname === "/settings/licenses" && !canViewLicenses(sessionUser)) {
    return <Navigate to={getFirstAllowedSettingsPath(sessionUser)} replace />;
  }

  if (location.pathname === "/settings/profile") {
    return children;
  }

  const required = ROUTE_PERMISSIONS[location.pathname];

  if (required && !hasAnyCybersioPermission(sessionUser, required)) {
    return <Navigate to={getFirstAllowedSettingsPath(sessionUser)} replace />;
  }

  return children;
}

function LegacyAppRoutes() {
  const { user_info, userProfile, user, loading } = useUser();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader />
      </div>
    );
  }

  const storedInfo = readStoredUserInfo();
  const info = user_info || storedInfo;
  const isAdminUser = hasLegacySettingsRoleAccess(user, info, userProfile);
  const isSuperAdmin =
    isSuperAdminUser(user || info) ||
    Boolean(
      userProfile?.catalog_permissions?.some(
        (p) => p.permission_name === "super_admin",
      ),
    );

  return (
    <LegacyLayoutWithContext>
      <Suspense
        fallback={
          <div className="flex items-center justify-center min-h-screen">
            <Loader />
          </div>
        }
      >
        <Routes>
          <Route
            path="/settings"
            element={
              isAdminUser ? (
                <Settings />
              ) : (
                <Navigate to="/cybersio" replace />
              )
            }
          />
          <Route
            path="/settings/account-lockout"
            element={
              <Navigate to="/settings/policies?tab=account-lockout" replace />
            }
          />
          <Route
            path="/settings/policies"
            element={
              isAdminUser ? (
                <LegacyPolicies
                  isSuperAdmin={isSuperAdmin}
                  isAdmin={isAdminUser}
                />
              ) : (
                <Navigate to="/cybersio" replace />
              )
            }
          />
          <Route
            path="/policies"
            element={<Navigate to="/settings/policies" replace />}
          />
          <Route
            path="/policies/*"
            element={<Navigate to="/settings/policies" replace />}
          />
          <Route path="*" element={<Navigate to="/settings" replace />} />
        </Routes>
      </Suspense>
    </LegacyLayoutWithContext>
  );
}

function V2AppRoutes() {
  return (
    <LayoutWithContext>
      <Suspense
        fallback={
          <div className="flex items-center justify-center min-h-screen">
            <Loader />
          </div>
        }
      >
        <Routes>
          <Route path="/settings" element={<SettingsRedirect />} />

          {/* Legacy hub/tab URLs → flat sidebar routes */}
          <Route path="/settings/users/dashboard" element={<Navigate to="/settings/dashboard" replace />} />
          <Route path="/settings/users/list" element={<Navigate to="/settings/users" replace />} />
          <Route path="/settings/users/groups" element={<Navigate to="/settings/groups" replace />} />
          <Route path="/settings/users/profiles" element={<Navigate to="/settings/profiles" replace />} />
          <Route path="/settings/roles/scopes" element={<Navigate to="/settings/scopes" replace />} />
          <Route path="/settings/roles/policies" element={<Navigate to="/settings/policies" replace />} />

          <Route path="/settings/dashboard" element={<Guard><Dashboard /></Guard>} />
          <Route path="/settings/tenants" element={<Guard><Tenants /></Guard>} />
          <Route path="/settings/licenses" element={<Guard><Licenses /></Guard>} />
          <Route path="/settings/users" element={<Guard><UsersPage /></Guard>} />
          <Route path="/settings/ldap" element={<Guard><LdapProviders /></Guard>} />
          <Route path="/settings/groups" element={<Guard><Groups /></Guard>} />
          <Route path="/settings/profiles" element={<Guard><Profiles /></Guard>} />
          <Route path="/settings/roles" element={<Guard><Roles /></Guard>} />
          <Route path="/settings/permissions" element={<Guard><Permissions /></Guard>} />
          <Route path="/settings/scopes" element={<Guard><Scopes /></Guard>} />
          <Route path="/settings/policies" element={<Guard><Policies /></Guard>} />
          <Route path="/settings/evaluation" element={<Guard><Evaluation /></Guard>} />
          <Route path="/settings/requests" element={<Guard><Requests /></Guard>} />
          <Route path="/settings/logs" element={<Navigate to="/settings/audit" replace />} />
          <Route path="/settings/audit" element={<Guard><Audit /></Guard>} />
          <Route path="/settings/profile" element={<Guard><Profile /></Guard>} />
        </Routes>
      </Suspense>
    </LayoutWithContext>
  );
}

function AppRoutesSwitcher() {
  const { useLegacyRBAC, useLegacyRBACLoading } = useLegacyRBACContext();

  if (useLegacyRBACLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader />
      </div>
    );
  }

  if (useLegacyRBAC) {
    return <LegacyAppRoutes />;
  }

  return (
    <RbacTenantProvider>
      <V2AppRoutes />
    </RbacTenantProvider>
  );
}

function App() {
  return (
    <SharedThemeProvider>
      <AppConfigProvider>
      <SharedUserProvider>
        <UseLegacyRBACProvider>
          <SharedConfigProvider>
            <RbacMockProvider>
              <BrowserRouter>
                <AppRoutesSwitcher />
              </BrowserRouter>
            <Toaster
              position="top-right"
              toastOptions={{
                duration: 4000,
                style: { zIndex: 999999 },
                className:
                  "bg-white text-slate-900 dark:bg-slate-900 dark:text-white shadow-lg rounded-lg",
              }}
            />
            </RbacMockProvider>
          </SharedConfigProvider>
        </UseLegacyRBACProvider>
      </SharedUserProvider>
      </AppConfigProvider>
    </SharedThemeProvider>
  );
}

export default App;
