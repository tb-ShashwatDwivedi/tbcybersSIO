import React, { lazy, Suspense } from "react"
import { CommonLayout, Loader, SharedThemeProvider, useSharedUser as useUser, SharedUserProvider, SharedConfigProvider } from "@tb/cybersio-platform-shared"
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { ShieldAlert } from 'lucide-react';
const Settings = lazy(() => import('./pages/Settings'));
import "./index.css"


const navigation = [
  { id: 1, name: 'Settings', href: '/settings', icon: ShieldAlert, roles: ["admin", "super_admin"] }
];

function LayoutWithContext({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user_info } = useUser();

  const handleNavigate = (path) => {
    navigate(path);
  };

  return (
    <CommonLayout
      toolName="Settings"
      navigation={navigation}
      onNavigate={handleNavigate}
      currentPath={location.pathname}
      userRole={user_info?.roles || []}
    >
      {children}
    </CommonLayout>
  );
}

function AppRoutes() {
  return (
    // wrap the app with theme provider
    <LayoutWithContext>
      <Suspense fallback={
        <div className="flex items-center justify-center min-h-screen">
          <Loader />
        </div>
      }>
        <Routes>
          <Route path="/settings" element={<Settings />} />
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
