import { StoreProvider } from './store/StoreContext';
import { useRouter } from './hooks/useRouter';
import { Sidebar, Header } from './components/Layout';
import { DashboardPage } from './pages/DashboardPage';
import { UsersPage } from './pages/UsersPage';
import { GroupsPage } from './pages/GroupsPage';
import { ProfilesPage } from './pages/ProfilesPage';
import { RolesPage } from './pages/RolesPage';
import { PermissionsPage } from './pages/PermissionsPage';
import { ScopesPage } from './pages/ScopesPage';
import { PoliciesPage } from './pages/PoliciesPage';
import { EvaluationPage } from './pages/EvaluationPage';
import { LogsPage } from './pages/LogsPage';
import { RequestsPage } from './pages/RequestsPage';
import { AuditPage } from './pages/AuditPage';

function App() {
  const { path, navigate } = useRouter();

  const renderPage = () => {
    const route = path.split('/')[1] || 'dashboard';
    switch (route) {
      case 'dashboard': return <DashboardPage />;
      case 'users': return <UsersPage />;
      case 'groups': return <GroupsPage />;
      case 'profiles': return <ProfilesPage />;
      case 'roles': return <RolesPage />;
      case 'permissions': return <PermissionsPage />;
      case 'scopes': return <ScopesPage />;
      case 'policies': return <PoliciesPage />;
      case 'evaluation': return <EvaluationPage />;
      case 'logs': return <LogsPage />;
      case 'requests': return <RequestsPage />;
      case 'audit': return <AuditPage />;
      default: return <DashboardPage />;
    }
  };

  return (
    <StoreProvider>
      <div className="flex h-screen bg-slate-950 text-slate-200 overflow-hidden">
        <Sidebar currentPath={path} navigate={navigate} />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header currentPath={path} />
          <main className="flex-1 overflow-y-auto p-6">
            {renderPage()}
          </main>
        </div>
      </div>
    </StoreProvider>
  );
}

export default App;
