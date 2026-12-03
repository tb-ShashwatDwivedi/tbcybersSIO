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
  useAppConfig,
  SharedConfigProvider as ConfigProvider,
  AppConfigProvider,
  Loader,
  NotFound,
  CommonLayout,
  getEffectivePermissions,
} from '@tb/cybersio-platform-shared';
import { Toaster } from 'react-hot-toast';
import { getData } from './components/api/fetchApi';
import { API } from './components/api/main';
import ProtectedRoutes from './components/ProtectedRoutes';
import CybersioRouteGuard from './components/CybersioRouteGuard';
import { useAiSocAccess } from './hooks/useAiSocAccess';
import { useSiemLicense } from './hooks/useSiemLicense';
import {
  getEffectiveRoles,
  getFirstAllowedCybersioPath,
  hasPlatformAdminAccess,
  navigationForCybersioUser,
  canAccessCybersioRoute,
} from './rbac/cybersioAccess';
import RuleBasedAlerts from './pages/aiSoc/v3/RuleBasedAlerts';
const Notification = lazy(() => import('./pages/notification/Notification'));
const Administrations = lazy(() => import('./pages/platformAdministration/Administrations'));
const Assets = lazy(() => import('./pages/assets/Assets'));
const AuditLogs = lazy(() => import('./pages/auditLogs/AuditLogs'));
const DefaultDashboardMain = lazy(() => import('./pages/defaultDashboard/DefaultDashboardMain'));
const AiSocV2Dashboard = lazy(() => import('./pages/aiSoc/AiSocV2Dashboard'));
const AiSocV3Dashboard = lazy(() => import('./pages/aiSoc/AiSocV3Dashboard'));
const KpiDrillDownPage = lazy(() => import('./pages/aiSoc/KpiDrillDownPage'));
const GenerateReport = lazy(() => import('./pages/reports/GenerateReport'));
const ScheduledReports = lazy(() => import('./pages/reports/ScheduledReports'));
const ReportHistory = lazy(() => import('./pages/reports/ReportHistory'));
const NodeDiscovery = lazy(() => import('./pages/autoDiscovery/NodeDiscovery'));
const DiscoveryCredentials = lazy(() => import('./pages/autoDiscovery/Credentials'));
const DiscoveryJobs = lazy(() => import('./pages/autoDiscovery/DiscoveryJobs'));
const DiscoveredAssets = lazy(() => import('./pages/autoDiscovery/DiscoveredAssets'));
const DiscoveredAssetDetail = lazy(() => import('./pages/autoDiscovery/DiscoveredAssetDetail'));

function HomeRoute({ aiSocOnlyMode, hasAiSoc, hasSiemLicense }) {
  const { user, user_info, userProfile } = useUser();
  const { useLegacyRBAC } = useAppConfig();
  const sessionUser = user || user_info;
  const roles = getEffectiveRoles(userProfile, user_info, sessionUser);
  const opts = { hasAiSoc, hasSiemLicense, useLegacyRBAC, userProfile };

  if (aiSocOnlyMode) {
    return <Navigate to="/cybersio/ai-soc" replace />;
  }

  if (hasPlatformAdminAccess(sessionUser, roles)) {
    return <Navigate to="/cybersio/platformAdministration" replace />;
  }

  if (!canAccessCybersioRoute('/cybersio', sessionUser, roles, opts)) {
    const landing = getFirstAllowedCybersioPath(sessionUser, roles, opts);
    return <Navigate to={landing} replace />;
  }

  return <DefaultDashboardMain />;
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
  const { user_info, userProfile, user } = useUser();
  const sessionUser = user || user_info;
  const roles = getEffectiveRoles(userProfile, user_info, sessionUser);

  return (
    <CommonLayout
      navigation={navigation}
      onNavigate={(path) => navigate(path)}
      currentPath={location.pathname}
      toolName="CyberSIO"
      userRole={roles}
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
  const { user, user_info, userProfile } = useUser();
  const { useLegacyRBAC } = useAppConfig();
  const sessionUser = user || user_info;
  const roles = useMemo(
    () => getEffectiveRoles(userProfile, user_info, sessionUser),
    [userProfile, user_info, sessionUser],
  );
  const userPermissions = useMemo(
    () => getEffectivePermissions(sessionUser),
    [sessionUser],
  );

  const navigation = useMemo(() => {
    if (loading || siemLicenseLoading) return [];
    return navigationForCybersioUser(sessionUser, roles, userPermissions, {
      hasAiSoc,
      hasSiemLicense,
      aiSocOnlyMode,
      useLegacyRBAC,
      userProfile,
    });
  }, [
    aiSocOnlyMode,
    hasAiSoc,
    hasSiemLicense,
    loading,
    siemLicenseLoading,
    roles,
    userPermissions,
    sessionUser,
    useLegacyRBAC,
    userProfile,
  ]);

  const routeOpts = { hasAiSoc, hasSiemLicense, useLegacyRBAC, userProfile };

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
            <Route
              path="/cybersio"
              element={
                <HomeRoute
                  aiSocOnlyMode={aiSocOnlyMode}
                  hasAiSoc={hasAiSoc}
                  hasSiemLicense={hasSiemLicense}
                />
              }
            />
            <Route
              path="/cybersio/rule-alerts"
              element={
                <CybersioRouteGuard path="/cybersio/ai-soc" {...routeOpts}>
                  <RuleBasedAlerts />
                </CybersioRouteGuard>
              }
            />
            <Route
              path="/cybersio/ai-soc/v2"
              element={
                <CybersioRouteGuard path="/cybersio/ai-soc/v2" {...routeOpts}>
                  <AiSocV2Dashboard />
                </CybersioRouteGuard>
              }
            />
            <Route
              path="/cybersio/ai-soc/v3"
              element={
                <CybersioRouteGuard path="/cybersio/ai-soc" {...routeOpts}>
                  <AiSocV3Dashboard />
                </CybersioRouteGuard>
              }
            />
            <Route
              path="/cybersio/ai-soc"
              element={
                <CybersioRouteGuard path="/cybersio/ai-soc" {...routeOpts}>
                  <AiSocV3Dashboard />
                </CybersioRouteGuard>
              }
            />
            <Route
              path="/cybersio/ai-soc/drill-down"
              element={
                <CybersioRouteGuard path="/cybersio/ai-soc" {...routeOpts}>
                  <KpiDrillDownPage />
                </CybersioRouteGuard>
              }
            />

            {!aiSocOnlyMode && (
              <>
                <Route
                  path="/cybersio/auditlogs"
                  element={
                    <CybersioRouteGuard path="/cybersio/auditlogs" {...routeOpts}>
                      <AuditLogs />
                    </CybersioRouteGuard>
                  }
                />
                <Route
                  path="/cybersio/reports"
                  element={
                    <CybersioRouteGuard path="/cybersio/reports" {...routeOpts}>
                      <GenerateReport />
                    </CybersioRouteGuard>
                  }
                />
                <Route
                  path="/cybersio/reports/scheduled"
                  element={
                    <CybersioRouteGuard
                      path="/cybersio/reports/scheduled"
                      {...routeOpts}
                    >
                      <ScheduledReports />
                    </CybersioRouteGuard>
                  }
                />
                <Route
                  path="/cybersio/reports/history"
                  element={
                    <CybersioRouteGuard path="/cybersio/reports/history" {...routeOpts}>
                      <ReportHistory />
                    </CybersioRouteGuard>
                  }
                />
                <Route
                  path="/cybersio/assets"
                  element={
                    <CybersioRouteGuard path="/cybersio/assets" {...routeOpts}>
                      <Assets />
                    </CybersioRouteGuard>
                  }
                />
                <Route
                  path="/cybersio/autodiscovery"
                  element={
                    <CybersioRouteGuard path="/cybersio/autodiscovery" {...routeOpts}>
                      <NodeDiscovery />
                    </CybersioRouteGuard>
                  }
                />
                <Route
                  path="/cybersio/autodiscovery/credentials"
                  element={
                    <CybersioRouteGuard
                      path="/cybersio/autodiscovery/credentials"
                      {...routeOpts}
                    >
                      <DiscoveryCredentials />
                    </CybersioRouteGuard>
                  }
                />
                <Route
                  path="/cybersio/autodiscovery/jobs"
                  element={
                    <CybersioRouteGuard path="/cybersio/autodiscovery/jobs" {...routeOpts}>
                      <DiscoveryJobs />
                    </CybersioRouteGuard>
                  }
                />
                <Route
                  path="/cybersio/autodiscovery/assets"
                  element={
                    <CybersioRouteGuard path="/cybersio/autodiscovery/assets" {...routeOpts}>
                      <DiscoveredAssets />
                    </CybersioRouteGuard>
                  }
                />
                <Route
                  path="/cybersio/autodiscovery/assets/:deviceUuid"
                  element={
                    <CybersioRouteGuard path="/cybersio/autodiscovery/assets" {...routeOpts}>
                      <DiscoveredAssetDetail />
                    </CybersioRouteGuard>
                  }
                />
                <Route
                  path="/cybersio/platformAdministration"
                  element={
                    <ProtectedRoutes>
                      <Administrations />
                    </ProtectedRoutes>
                  }
                />
                <Route
                  path="/cybersio/notifications"
                  element={
                    <CybersioRouteGuard path="/cybersio/notifications" {...routeOpts}>
                      <Notification />
                    </CybersioRouteGuard>
                  }
                />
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
      <AppConfigProvider>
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
      </AppConfigProvider>
    </CustomThemeProvider>
  );
}

export default App;
