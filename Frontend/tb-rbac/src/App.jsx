import React, { Suspense } from "react";
import {
  CommonLayout,
  Loader,
  SharedThemeProvider,
  useSharedUser as useUser,
  SharedUserProvider,
  SharedConfigProvider,
} from "@tb/cybersio-platform-shared";
import { BrowserRouter, Routes, Route, useNavigate, useLocation, Navigate } from "react-router-dom";
import { User, UserCircle, ShieldCheck, KeyRound } from "lucide-react";
import "./index.css";
import { RbacMockProvider } from "./mock/RbacMockContext";
import Permissions from "./pages/v2/permissions/Permissions";
import Profile from "./pages/v2/profile/Profile";
import Roles from "./pages/v2/roles/Roles";
import RolesHub from "./pages/v2/roles/RolesHub";
import Users from "./pages/v2/users/Users";
import UsersHub from "./pages/v2/users/UsersHub";
import Dashboard from "./pages/v2/dashboard/Dashboard";
import Groups from "./pages/v2/groups/Groups";
import Profiles from "./pages/v2/profiles/Profiles";
import Scopes from "./pages/v2/scopes/Scopes";
import Policies from "./pages/v2/policies/Policies";

const navigation = [
  {
    id: 1,
    name: "Users",
    href: "/settings/users",
    icon: User,
    roles: ["admin", "super_admin"],
  },
  {
    id: 2,
    name: "Roles",
    href: "/settings/roles",
    icon: ShieldCheck,
    roles: ["admin", "super_admin"],
  },
  {
    id: 3,
    name: "Permissions",
    href: "/settings/permissions",
    icon: KeyRound,
    roles: ["admin", "super_admin"],
  },
  {
    id: 4,
    name: "Profile",
    href: "/settings/profile",
    icon: UserCircle,
    roles: ["admin", "super_admin"],
  },
];

const SETTINGS_ACCESS_ROLES = ["admin", "super_admin"];

const getEffectiveRoles = (userProfile, user_info) => {
  const catalogRoles =
    userProfile?.catalog_permissions
      ?.map((itm) => itm?.permission_name?.replace(/^cyb\./, ""))
      .filter(Boolean) ?? [];
  const legacyRoles = Array.isArray(user_info?.roles) ? user_info.roles : [];
  return [...new Set([...catalogRoles, ...legacyRoles])];
};

const hasSettingsAccess = (userProfile, user_info) =>
  getEffectiveRoles(userProfile, user_info).some((role) =>
    SETTINGS_ACCESS_ROLES.includes(role)
  );

function LayoutWithContext({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user_info, userProfile } = useUser();
  const roles = getEffectiveRoles(userProfile, user_info);
  const handleNavigate = (path) => {
    navigate(path);
  };

  return (
    <CommonLayout
      toolName="Settings"
      navigation={navigation}
      onNavigate={handleNavigate}
      currentPath={location.pathname}
      userRole={roles}
    >
      {children}
    </CommonLayout>
  );
}

function AppRoutes() {
  const { user_info, userProfile } = useUser();
  const isAdminUser = hasSettingsAccess(userProfile, user_info);
  const deny = <Navigate to="/cybersio" replace />;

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
          <Route path="/settings" element={<Navigate to="/settings/users/dashboard" replace />} />

          <Route
            path="/settings/users"
            element={isAdminUser ? <UsersHub /> : deny}
          >
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="list" element={<Users />} />
            <Route path="groups" element={<Groups />} />
            <Route path="profiles" element={<Profiles />} />
          </Route>

          <Route
            path="/settings/roles"
            element={isAdminUser ? <RolesHub /> : deny}
          >
            <Route index element={<Roles />} />
            <Route path="scopes" element={<Scopes />} />
            <Route path="policies" element={<Policies />} />
          </Route>

          <Route
            path="/settings/permissions"
            element={isAdminUser ? <Permissions /> : deny}
          />
          <Route
            path="/settings/profile"
            element={isAdminUser ? <Profile /> : deny}
          />
        </Routes>
      </Suspense>
    </LayoutWithContext>
  );
}

function App() {
  return (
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
  );
}

export default App;
