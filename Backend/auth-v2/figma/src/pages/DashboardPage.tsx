import { Users, Shield, Key, FileText, Target, ScrollText, TrendingUp, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { useStore } from '../store/StoreContext';
import { Card, CardHeader } from '../components/ui/Card';
import { Badge, DecisionBadge } from '../components/ui/Badge';
import { IconBadge } from '../components/ui/Icons';
import { useRouter } from '../hooks/useRouter';

function StatCard({ icon, label, value, sub, color, onClick }: {
  icon: React.ReactNode; label: string; value: number; sub: string; color: string; onClick: () => void;
}) {
  return (
    <button onClick={onClick} className="group">
      <Card className="hover:border-slate-700 transition-all group-hover:scale-[1.02] group-active:scale-[0.99] text-left">
        <div className="flex items-start justify-between">
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${color}`}>
            {icon}
          </div>
          <TrendingUp size={16} className="text-slate-700" />
        </div>
        <div className="mt-3">
          <div className="text-2xl font-bold text-slate-100">{value}</div>
          <div className="text-xs text-slate-500 mt-0.5">{label}</div>
          <div className="text-[10px] text-slate-600 mt-1">{sub}</div>
        </div>
      </Card>
    </button>
  );
}

export function DashboardPage() {
  const store = useStore();
  const { navigate } = useRouter();

  const activeUsers = store.users.filter(u => u.status === 'active').length;
  const activePolicies = store.policies.filter(p => p.status === 'on').length;
  const pendingRequests = store.accessRequests.filter(r => r.status === 'pending').length;
  const denyCount = store.authLogs.filter(l => l.decision === 'DENY').length;
  const mfaCount = store.authLogs.filter(l => l.decision === 'REQUIRE MFA').length;
  const approvalCount = store.authLogs.filter(l => l.decision === 'REQUIRE APPROVAL').length;
  const allowCount = store.authLogs.filter(l => l.decision === 'ALLOW').length;

  const decisionBreakdown = [
    { label: 'ALLOW', count: allowCount, color: 'bg-green-500' },
    { label: 'REQUIRE APPROVAL', count: approvalCount, color: 'bg-blue-500' },
    { label: 'REQUIRE MFA', count: mfaCount, color: 'bg-amber-500' },
    { label: 'DENY', count: denyCount, color: 'bg-red-500' },
  ];
  const totalDecisions = store.authLogs.length;

  const recentLogs = store.authLogs.slice(0, 5);
  const recentAudits = store.auditEntries.slice(0, 5);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-100 tracking-tight">Dashboard</h1>
        <p className="text-sm text-slate-500 mt-1">Overview of identity, access, and authorization activity</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-4">
        <StatCard icon={<Users size={20} className="text-blue-400" />} label="Active Users" value={activeUsers} sub={`${store.users.length} total`} color="bg-blue-500/10" onClick={() => navigate('/users')} />
        <StatCard icon={<Shield size={20} className="text-purple-400" />} label="Roles" value={store.roles.length} sub={`${store.roles.filter(r => r.status === 'active').length} active`} color="bg-purple-500/10" onClick={() => navigate('/roles')} />
        <StatCard icon={<Key size={20} className="text-cyan-400" />} label="Permissions" value={store.permissions.length} sub="Atomic access" color="bg-cyan-500/10" onClick={() => navigate('/permissions')} />
        <StatCard icon={<Target size={20} className="text-teal-400" />} label="Scopes" value={store.scopes.length} sub="Tenant/Product/Asset" color="bg-teal-500/10" onClick={() => navigate('/scopes')} />
        <StatCard icon={<FileText size={20} className="text-amber-400" />} label="Active Policies" value={activePolicies} sub={`${store.policies.length} total`} color="bg-amber-500/10" onClick={() => navigate('/policies')} />
        <StatCard icon={<Clock size={20} className="text-orange-400" />} label="Pending Requests" value={pendingRequests} sub="Awaiting approval" color="bg-orange-500/10" onClick={() => navigate('/requests')} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Decision Breakdown */}
        <Card>
          <CardHeader title="Authorization Decisions" subtitle="Last 24 hours" />
          <div className="space-y-3">
            {decisionBreakdown.map(d => {
              const pct = totalDecisions > 0 ? (d.count / totalDecisions) * 100 : 0;
              return (
                <div key={d.label}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs text-slate-400 font-medium">{d.label}</span>
                    <span className="text-xs text-slate-500 font-mono">{d.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div className={`h-full rounded-full ${d.color} transition-all duration-500`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 pt-4 border-t border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Total Evaluations</span>
              <span className="text-sm font-semibold text-slate-200">{totalDecisions}</span>
            </div>
          </div>
        </Card>

        {/* Recent Auth Logs */}
        <Card className="lg:col-span-2">
          <CardHeader
            title="Recent Authorization Events"
            action={<button onClick={() => navigate('/logs')} className="text-xs text-blue-400 hover:text-blue-300 font-medium">View all</button>}
          />
          <div className="space-y-2">
            {recentLogs.map(log => (
              <div key={log.id} className="flex items-center gap-3 py-2 border-b border-slate-800/40 last:border-0">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-slate-300 font-medium truncate">{log.user}</span>
                    <span className="text-xs text-slate-600 font-mono">{log.product}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 truncate">
                    {log.resource} / {log.action}
                  </div>
                </div>
                <DecisionBadge decision={log.decision} />
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Recent Audit */}
        <Card>
          <CardHeader
            title="Recent Audit Events"
            action={<button onClick={() => navigate('/audit')} className="text-xs text-blue-400 hover:text-blue-300 font-medium">View all</button>}
          />
          <div className="space-y-2">
            {recentAudits.map(entry => (
              <div key={entry.id} className="flex items-start gap-3 py-2 border-b border-slate-800/40 last:border-0">
                <IconBadge type={entry.severity as 'info' | 'warning' | 'critical'} size={28} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-slate-300 font-medium">{entry.actor}</span>
                    <Badge variant="neutral" size="xs">{entry.action}</Badge>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 truncate">{entry.details}</div>
                </div>
                <span className="text-xs text-slate-600 font-mono shrink-0">{entry.timestamp.split(' ')[1]}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Access Model Summary */}
        <Card>
          <CardHeader title="Access Model Summary" subtitle="RBAC + ABAC architecture" />
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-800 p-3">
                <div className="flex items-center gap-2 mb-1">
                  <Users size={14} className="text-blue-400" />
                  <span className="text-xs text-slate-400">Identity Sources</span>
                </div>
                <div className="text-sm text-slate-200">4 providers</div>
                <div className="text-[10px] text-slate-600 mt-0.5">AD/LDAP, Local DB, OIDC, SAML</div>
              </div>
              <div className="rounded-lg border border-slate-800 p-3">
                <div className="flex items-center gap-2 mb-1">
                  <Shield size={14} className="text-purple-400" />
                  <span className="text-xs text-slate-400">Tenants</span>
                </div>
                <div className="text-sm text-slate-200">4 tenants</div>
                <div className="text-[10px] text-slate-600 mt-0.5">Multi-tenant isolation</div>
              </div>
              <div className="rounded-lg border border-slate-800 p-3">
                <div className="flex items-center gap-2 mb-1">
                  <Key size={14} className="text-cyan-400" />
                  <span className="text-xs text-slate-400">Products</span>
                </div>
                <div className="text-sm text-slate-200">7 products</div>
                <div className="text-[10px] text-slate-600 mt-0.5">tbSIEM, tbSOAR, tbPAM...</div>
              </div>
              <div className="rounded-lg border border-slate-800 p-3">
                <div className="flex items-center gap-2 mb-1">
                  <CheckCircle2 size={14} className="text-green-400" />
                  <span className="text-xs text-slate-400">Policy Engine</span>
                </div>
                <div className="text-sm text-slate-200">{activePolicies} active</div>
                <div className="text-[10px] text-slate-600 mt-0.5">ABAC + MFA + Approval</div>
              </div>
            </div>
            <div className="rounded-lg border border-blue-900/30 bg-blue-950/20 p-3 flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-blue-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs text-slate-300 font-medium">Authorization Chain Active</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Identity / Tenant / Profile / Role / Permission / Scope / Policy / Decision</div>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
