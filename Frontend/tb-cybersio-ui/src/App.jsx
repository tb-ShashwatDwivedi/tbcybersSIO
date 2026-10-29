import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useNavigate,
  useLocation,
} from 'react-router-dom';
import { clearRuleAlertsHandoff, RULE_ALERTS_PATH } from './pages/aiSoc/ruleBased/navigate';
import {
  SharedThemeProvider as CustomThemeProvider,
  SharedUserProvider as UserProvider,
  useSharedUser as useUser,
  SharedConfigProvider as ConfigProvider,
  Loader,
  NotFound,
  CommonLayout,
} from '@tb/cybersio-platform-shared';
import { Toaster } from 'react-hot-toast';
import { menuItems } from './components/menuItems';
import { getData } from './components/api/fetchApi';
import { API } from './components/api/main';
import ProtectedRoutes from './components/ProtectedRoutes';
import { useAiSocAccess } from './hooks/useAiSocAccess';
import { useSiemLicense } from './hooks/useSiemLicense';
import RuleBasedAlerts from './pages/aiSoc/v3/RuleBasedAlerts';
const Notification = lazy(() => import('./pages/notification/Notification'));
const Administrations = lazy(() => import('./pages/platformAdministration/Administrations'));
const Assets = lazy(() => import('./pages/assets/Assets'));
const AuditLogs = lazy(() => import('./pages/auditLogs/AuditLogs'));
const DefaultDashboardMain = lazy(() => import('./pages/defaultDashboard/DefaultDashboardMain'));
const AiSocDashboard = lazy(() => import('./pages/aiSoc/AiSocDashboard'));
const AiSocV2Dashboard = lazy(() => import('./pages/aiSoc/AiSocV2Dashboard'));
const AiSocV3Dashboard = lazy(() => import('./pages/aiSoc/AiSocV3Dashboard'));
const KpiDrillDownPage = lazy(() => import('./pages/aiSoc/KpiDrillDownPage'));
const GenerateReport = lazy(() => import('./pages/reports/GenerateReport'));
const ScheduledReports = lazy(() => import('./pages/reports/ScheduledReports'));
const ReportHistory = lazy(() => import('./pages/reports/ReportHistory'));

function HomeRoute({ aiSocOnlyMode }) {
  const { user_info } = useUser();
  const userRoles = user_info?.roles || [];
  const isSuperAdmin = userRoles.includes('super_admin');

  if (aiSocOnlyMode) {
    return <Navigate to="/cybersio/ai-soc" replace />;
  }

  return isSuperAdmin
    ? <Navigate to="/cybersio/platformAdministration" replace />
    : <DefaultDashboardMain />;
}

function isAiSocPath(pathname) {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return normalized === '/cybersio/ai-soc' || normalized.startsWith('/cybersio/ai-soc/');
}

function AiSocAccessGuard({ aiSocOnlyMode, hasAiSoc, loading, children }) {
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader />
      </div>
    );
  }

  const isAiSocRoute = isAiSocPath(location.pathname);

  if (aiSocOnlyMode && !isAiSocRoute) {
    return <Navigate to="/cybersio/ai-soc" replace />;
  }

  if (!hasAiSoc && isAiSocRoute) {
    return <Navigate to="/cybersio" replace />;
  }

  return children;
}

function RuleAlertsHandoffCleanup() {
  const { pathname } = useLocation();
  const prevPathRef = useRef(null);

  useEffect(() => {
    const prev = prevPathRef.current;
    if (prev === RULE_ALERTS_PATH && pathname !== RULE_ALERTS_PATH) {
      clearRuleAlertsHandoff();
    }
    prevPathRef.current = pathname;
  }, [pathname]);

  return null;
}

function LayoutWithContext({ children, version, navigation }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user_info, userProfile } = useUser();

  const roles = userProfile?.catalog_permissions?.map(
    (itm) => itm?.permission_name?.replace('cyb.', ''),
  );

  return (
    <CommonLayout
      navigation={navigation}
      onNavigate={(path) => navigate(path)}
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

function AppRoutes({ version }) {
  const { aiSocOnlyMode, hasAiSoc, loading } = useAiSocAccess();
  const { hasSiemLicense, loading: siemLicenseLoading } = useSiemLicense();

  const navigation = useMemo(() => {
    if (loading || siemLicenseLoading) return [];
    if (aiSocOnlyMode) {
      return menuItems.filter(
        (item) => item.href === '/cybersio/ai-soc' || item.href === '/cybersio/ai-soc/v2',
      );
    }
    return menuItems.filter((item) => {
      if (item.requiresSiemLicense && !hasSiemLicense) return false;
      if (item.href === '/cybersio/ai-soc' || item.href === '/cybersio/ai-soc/v2') return hasAiSoc;
      return true;
    });
  }, [aiSocOnlyMode, hasAiSoc, hasSiemLicense, loading, siemLicenseLoading]);

  return (
    <LayoutWithContext version={version} navigation={navigation}>
      <AiSocAccessGuard
        aiSocOnlyMode={aiSocOnlyMode}
        hasAiSoc={hasAiSoc}
        loading={loading}
      >
        <RuleAlertsHandoffCleanup />
        <Suspense
          fallback={
            <div className="flex items-center justify-center min-h-screen">
              <Loader />
            </div>
          }
        >
          <Routes>
            <Route path="/cybersio" element={<HomeRoute aiSocOnlyMode={aiSocOnlyMode} />} />
            <Route path="/cybersio/rule-alerts" element={<RuleBasedAlerts />} />
            <Route path="/cybersio/ai-soc/v2" element={<AiSocV2Dashboard />} />
            <Route path="/cybersio/ai-soc/v3" element={<AiSocV3Dashboard />} />
            <Route path="/cybersio/ai-soc" element={<AiSocV3Dashboard />} />
            <Route path="/cybersio/ai-soc/drill-down" element={<KpiDrillDownPage />} />

            {!aiSocOnlyMode && (
              <>
                <Route path="/cybersio/auditlogs" element={<AuditLogs />} />
                <Route path="/cybersio/reports" element={<GenerateReport />} />
                <Route path="/cybersio/reports/scheduled" element={<ScheduledReports />} />
                <Route path="/cybersio/reports/history" element={<ReportHistory />} />
                <Route path="/cybersio/assets" element={<Assets />} />
                <Route
                  path="/cybersio/platformAdministration"
                  element={
                    <ProtectedRoutes allowedRoles={['super_admin']}>
                      <Administrations />
                    </ProtectedRoutes>
                  }
                />
                <Route path="/cybersio/notifications" element={<Notification />} />
              </>

            )}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </AiSocAccessGuard>
    </LayoutWithContext>
  );
}

function App() {
  const [productVersion, setProductVersion] = useState('N/A');

  useEffect(() => {
    const fetchVersion = async () => {
      try {
        const res = await getData(API.VERSION);
        setProductVersion(res || 'N/A');
      } catch (error) {
        console.log('error', error);
      }
    };

    fetchVersion();
  }, []);

  return (
    <CustomThemeProvider>
      <UserProvider>
        <ConfigProvider>
          <Router>
            <AppRoutes version={productVersion} />
          </Router>
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                zIndex: 999999,
              },
              className:
                'bg-white text-black dark:bg-gray-900 dark:text-white shadow-lg rounded-lg',
            }}
          />
        </ConfigProvider>
      </UserProvider>
    </CustomThemeProvider>
  );
}

export default App;
