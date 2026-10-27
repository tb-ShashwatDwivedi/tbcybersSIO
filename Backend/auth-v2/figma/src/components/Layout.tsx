import { type ReactNode } from 'react';
import {
  LayoutDashboard, Users, UsersRound, IdCard, Shield, Key, Target, FileText,
  Gavel, ScrollText, History, ClipboardList, ChevronDown, ChevronRight,
  Search, Bell, HelpCircle, Settings, ShieldCheck
} from 'lucide-react';
import { useRouter } from '../hooks/useRouter';

interface NavItem {
  label: string;
  icon: ReactNode;
  path: string;
  badge?: string;
}

interface NavSection {
  label: string;
  items: NavItem[];
}

const navSections: NavSection[] = [
  {
    label: '',
    items: [{ label: 'Dashboard', icon: <LayoutDashboard size={17} />, path: '/dashboard' }],
  },
  {
    label: 'Identity & Access',
    items: [
      { label: 'Users', icon: <Users size={17} />, path: '/users' },
      { label: 'Groups', icon: <UsersRound size={17} />, path: '/groups' },
      { label: 'Profiles', icon: <IdCard size={17} />, path: '/profiles' },
      { label: 'Roles', icon: <Shield size={17} />, path: '/roles' },
      { label: 'Permissions', icon: <Key size={17} />, path: '/permissions' },
      { label: 'Scopes', icon: <Target size={17} />, path: '/scopes' },
      { label: 'Policies', icon: <FileText size={17} />, path: '/policies' },
    ],
  },
  {
    label: 'Authorization',
    items: [
      { label: 'Access Evaluation', icon: <Gavel size={17} />, path: '/evaluation' },
      { label: 'Access Requests', icon: <ClipboardList size={17} />, path: '/requests', badge: '2' },
      { label: 'Authorization Logs', icon: <ScrollText size={17} />, path: '/logs' },
    ],
  },
  {
    label: 'Audit',
    items: [
      { label: 'Authorization Audit', icon: <History size={17} />, path: '/audit' },
    ],
  },
];

export function Sidebar({ currentPath, navigate }: { currentPath: string; navigate: (p: string) => void }) {
  return (
    <aside className="w-60 h-screen bg-slate-950 border-r border-slate-800/80 flex flex-col shrink-0">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-4 h-14 border-b border-slate-800/80">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-lg shadow-blue-600/30">
          <ShieldCheck size={18} className="text-white" />
        </div>
        <div>
          <div className="text-sm font-bold text-slate-100 tracking-tight">CyberSIO</div>
          <div className="text-[10px] text-slate-600 -mt-0.5">RBAC Platform</div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-4">
        {navSections.map((section, si) => (
          <div key={si}>
            {section.label && (
              <div className="px-2.5 mb-1.5 text-[10px] font-semibold text-slate-600 uppercase tracking-wider">
                {section.label}
              </div>
            )}
            <div className="space-y-0.5">
              {section.items.map(item => {
                const active = currentPath === item.path || currentPath.startsWith(item.path + '/');
                return (
                  <button
                    key={item.path}
                    onClick={() => navigate(item.path)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-all ${
                      active
                        ? 'bg-blue-600/15 text-blue-400'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                    }`}
                  >
                    <span className={active ? 'text-blue-400' : 'text-slate-500'}>{item.icon}</span>
                    <span className="flex-1 text-left">{item.label}</span>
                    {item.badge && (
                      <span className="text-[10px] font-semibold bg-blue-600 text-white rounded-full px-1.5 py-0.5 min-w-[18px] text-center">
                        {item.badge}
                      </span>
                    )}
                    {active && <span className="w-1 h-1 rounded-full bg-blue-400" />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="border-t border-slate-800/80 p-3">
        <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-800/50 cursor-pointer transition-colors">
          <Settings size={15} className="text-slate-500" />
          <span className="text-xs text-slate-500 font-medium">Settings</span>
        </div>
      </div>
    </aside>
  );
}

export function Header({ currentPath }: { currentPath: string }) {
  const pathParts = currentPath.split('/').filter(Boolean);
  const pageTitle = pathParts.length > 0
    ? pathParts.map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' / ')
    : 'Dashboard';

  return (
    <header className="h-14 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur flex items-center justify-between px-5 shrink-0">
      <div className="flex items-center gap-2 text-sm">
        <span className="text-slate-600">CyberSIO</span>
        <ChevronRight size={14} className="text-slate-700" />
        <span className="text-slate-300 font-medium">{pageTitle}</span>
      </div>

      <div className="flex items-center gap-3">
        {/* Tenant selector */}
        <button className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-800 hover:bg-slate-800/50 transition-colors text-sm">
          <span className="text-slate-500 text-xs">Tenant:</span>
          <span className="text-slate-200 font-medium">Acme Corp</span>
          <ChevronDown size={14} className="text-slate-500" />
        </button>

        {/* Search */}
        <div className="relative hidden md:block">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600" />
          <input
            type="text"
            placeholder="Search..."
            className="w-48 rounded-lg border border-slate-800 bg-slate-900/80 py-1.5 pl-8 pr-3 text-sm text-slate-300 placeholder:text-slate-600 focus:border-slate-700 focus:outline-none transition-colors"
          />
        </div>

        {/* Icons */}
        <button className="p-2 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-slate-800/50 transition-colors relative">
          <Bell size={17} />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-blue-500 ring-2 ring-slate-950" />
        </button>
        <button className="p-2 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-slate-800/50 transition-colors">
          <HelpCircle size={17} />
        </button>

        <div className="w-px h-6 bg-slate-800" />

        {/* Admin profile */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center text-white text-xs font-semibold shadow-lg">
            LW
          </div>
          <div className="hidden md:block">
            <div className="text-xs font-medium text-slate-200">Lisa Wang</div>
            <div className="text-[10px] text-slate-500">Super Admin</div>
          </div>
        </div>
      </div>
    </header>
  );
}
