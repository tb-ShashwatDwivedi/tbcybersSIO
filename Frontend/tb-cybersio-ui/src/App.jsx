import React, { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import {
  SharedThemeProvider as CustomThemeProvider,
  useSharedTheme as useTheme,
  SharedUserProvider as UserProvider,
  useSharedUser as useUser,
  SharedConfigProvider as ConfigProvider,
  useSharedConfig as useConfig,
  Loader, NotFound, CommonLayout, 
} from '@tb/cybersio-platform-shared';
import { Toaster } from 'react-hot-toast'
import { menuItems } from './components/menuItems';
import { getData } from './components/api/fetchApi';
import { API } from './components/api/main';
import ProtectedRoutes from './components/ProtectedRoutes';
// import DefaultDashboardMain from './pages/defaultDashboard/DefaultDashboardMain';

const Administrations = lazy(() => import('./pages/platformAdministration/Administrations'));
const Assets = lazy(() => import('./pages/assets/Assets'));
const AuditLogs = lazy(() => import('./pages/auditLogs/AuditLogs'));
const Dashboard = lazy(() => import('./pages/dashboard/Dashboard'));
const DefaultDashboardMain = lazy(() => import('./pages/defaultDashboard/DefaultDashboardMain'));
const AiSocDashboard = lazy(() => import('./pages/aiSoc/AiSocDashboard'));

function HomeRoute() {
  const { user_info } = useUser();
  const userRoles = user_info?.roles || [];
  const isSuperAdmin = userRoles.includes('super_admin');
  return isSuperAdmin ? <Navigate to="/cybersio/platformAdministration" replace /> : <DefaultDashboardMain />;
}

function LayoutWithContext({ children, version }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user_info , userProfile } = useUser();
  const handleNavigate = (path) => {
    navigate(path);
  };
  const roles = userProfile?.catalog_permissions?.map(
    (itm) => itm?.permission_name?.replace("cyb.", "")
  );

  return (
    <CommonLayout
      navigation={menuItems}
      onNavigate={handleNavigate}
      currentPath={location.pathname}
      toolName="CyberSIO"
      userRole={roles ?? user_info?.roles ?? []}
      productName=""
      showVersionsFooter
      version={version}
    >
      {children}
    </CommonLayout>
  );
}
const validRoutes = [
  "/thirdParty"
]

function App() {
  const [productVersion, setProductVersion] = useState("N/A");

  useEffect(() => {
    const fetchVersion = async () => {
      try {
        const res = await getData(API.VERSION);
        setProductVersion(res || "N/A");
      } catch (error) {
        console.log("error", error);
      }
    };

    fetchVersion();
  }, []);

  return (
    
      <CustomThemeProvider>
        <UserProvider>
          <ConfigProvider>
            <Router>
              <LayoutWithContext version={productVersion}>
                <Suspense fallback={
                  <div className="flex items-center justify-center min-h-screen">
                    <Loader />
                  </div>
                }>
                  <Routes>
                    <Route path="/cybersio" element={<HomeRoute />} />
                    <Route path="/cybersio/ai-soc" element={<AiSocDashboard />} />
                    <Route path="/cybersio/auditlogs" element={<AuditLogs />} />
                    <Route path="/cybersio/assets" element={<Assets />} />

                    <Route
                      path="/cybersio/platformAdministration"
                      element={
                        <ProtectedRoutes allowedRoles={['super_admin']}>
                          <Administrations/>
                        </ProtectedRoutes>
                      }
                    />
                    {/* <Route path="/cybersio/platformAdministration" element={<Administrations />} /> */}
                    <Route path="*" element={<NotFound />} />
                  </Routes>

                </Suspense>
              </LayoutWithContext>
            </Router>
            <Toaster
              position="top-right"
              toastOptions={{
                style: {
                  zIndex: 999999,

                },
                className:
                  "bg-white text-black dark:bg-gray-900 dark:text-white shadow-lg rounded-lg",
              }}
            />
          </ConfigProvider>
        </UserProvider>
      </CustomThemeProvider>
   
  );
}

export default App;
