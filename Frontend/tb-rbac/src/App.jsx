import React, { lazy, Suspense } from "react"
import { CommonLayout, Loader, SharedThemeProvider, useSharedUser as useUser, SharedUserProvider, SharedConfigProvider } from "@tb/cybersio-platform-shared"
import { BrowserRouter, Routes, Route, useNavigate, useLocation, Navigate } from "react-router-dom";
import { ShieldAlert } from 'lucide-react';
const Settings = lazy(() => import('./pages/Settings'));
import "./index.css"


const navigation = [
  { id: 1, name: 'Settings', href: '/settings', icon: ShieldAlert, roles: ["admin", "super_admin"] }
];

function LayoutWithContext({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user_info , userProfile } = useUser();
  const roles = userProfile?.catalog_permissions?.map(
    (itm) => itm?.permission_name?.replace("cyb.", "")
  );
  const handleNavigate = (path) => {
    navigate(path);
  };

  return (
    <CommonLayout
      toolName="Settings"
      navigation={navigation}
      onNavigate={handleNavigate}
      currentPath={location.pathname}
      userRole={roles ??user_info?.roles ?? []}
    >
      {children}
    </CommonLayout>
  );
}

function AppRoutes() {
  const { user_info } = useUser();
  // const roles = user_info?.roles || [];
  // const isAdminUser =
  //   Array.isArray(roles) &&
  //   (roles.includes("admin") || roles.includes("super_admin"));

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
            // element={isAdminUser ? <Settings /> : <Navigate to="/cybersio" replace />}
            element={<Settings/>}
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
