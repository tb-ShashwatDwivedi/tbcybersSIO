import React, { lazy, Suspense } from "react"
import { CommonLayout, Loader, SharedThemeProvider, useSharedUser as useUser, SharedUserProvider, SharedConfigProvider } from "@tb/cybersio-platform-shared"
import { BrowserRouter, Routes, Route, useNavigate, useLocation, Navigate } from "react-router-dom";
import { ShieldAlert, ScrollText } from 'lucide-react';
const Settings = lazy(() => import('./pages/Settings'));
const Policies = lazy(() => import('./pages/Policies'));
import "./index.css"


const navigation = [
  { id: 1, name: 'Settings', href: '/settings', icon: ShieldAlert, roles: ['admin', 'super_admin'] },
  {
    id: 2,
    name: 'Policies',
    href: '/settings/policies',
    icon: ScrollText,
    roles: ['admin', 'super_admin'],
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

const isSuperAdminUser = (userProfile, user_info) => {
  const roles = getEffectiveRoles(userProfile, user_info);
  if (roles.includes('super_admin')) return true;
  return Boolean(
    userProfile?.catalog_permissions?.some(
      (p) => p.permission_name === 'super_admin',
    ),
  );
};

function LayoutWithContext({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user_info , userProfile } = useUser();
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
  const isSuperAdmin = isSuperAdminUser(userProfile, user_info);

  return (
    // wrap the app with theme provider
    <LayoutWithContext>
      <Suspense fallback={
        <div className="flex items-center justify-center min-h-screen">
          <Loader />
        </div>
      }>
        <Routes>
          <Route
            path="/settings"
            element={isAdminUser ? <Settings /> : <Navigate to="/cybersio" replace />}
          />
          <Route
            path="/settings/account-lockout"
            element={<Navigate to="/settings/policies?tab=account-lockout" replace />}
          />
          <Route
            path="/settings/policies"
            element={
              isAdminUser ? (
                <Policies isSuperAdmin={isSuperAdmin} isAdmin={isAdminUser} />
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
        </Routes>
      </Suspense>
    </LayoutWithContext>
  );
}

function App() {
  return (
    <>
      <SharedThemeProvider>
        <SharedUserProvider>
          <SharedConfigProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </SharedConfigProvider>
        </SharedUserProvider>
      </SharedThemeProvider>
    </>
  )
}
  
export default App
