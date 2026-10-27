import { useState } from 'react';
import { Gavel, CheckCircle2, AlertTriangle, XCircle, Shield, Key, Target, FileText, User as UserIcon, Building2, IdCard, Play } from 'lucide-react';
import { useStore } from '../store/StoreContext';
import { PageHeader } from '../components/ui/PageHeader';
import { Card, CardHeader } from '../components/ui/Card';
import { Badge, DecisionBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Select } from '../components/ui/Form';
import { CheckRow } from '../components/ui/Icons';
import { tenants, products, resources, actions } from '../data/seed';
import type { Decision, AuthLog } from '../types';

interface EvalStep {
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail?: string;
}

export function EvaluationPage() {
  const store = useStore();
  const [user, setUser] = useState('');
  const [tenant, setTenant] = useState('');
  const [product, setProduct] = useState('');
  const [resource, setResource] = useState('');
  const [action, setAction] = useState('');
  const [target, setTarget] = useState('');
  const [result, setResult] = useState<{
    decision: Decision;
    steps: EvalStep[];
    requestId: string;
    timestamp: string;
  } | null>(null);
  const [evaluating, setEvaluating] = useState(false);

  const evaluate = () => {
    setEvaluating(true);
    setTimeout(() => {
      const selectedUser = store.users.find(u => u.name === user);
      if (!selectedUser) {
        setResult({
          decision: 'DENY',
          steps: [{ label: 'Identity', status: 'fail', detail: 'User not found' }],
          requestId: `REQ-${Date.now()}`,
          timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
        });
        setEvaluating(false);
        return;
      }

      const steps: EvalStep[] = [];
      const canonicalId = `${product.toLowerCase()}.${resource.toLowerCase()}.${action.toLowerCase()}`;

      // Identity
      steps.push({ label: 'Identity', status: 'pass', detail: 'User authenticated' });
      steps.push({ label: 'Identity Mapped', status: 'pass', detail: `${selectedUser.identitySource} → CyberSIO` });

      // Tenant
      steps.push({ label: 'Tenant Context', status: 'pass', detail: tenant });

      // Profile
      steps.push({ label: 'Profile', status: 'pass', detail: selectedUser.profile });

      // Role
      const userRoles = selectedUser.roles;
      steps.push({ label: 'Role', status: 'pass', detail: userRoles.join(', ') });

      // Permission
      const hasPermission = selectedUser.effectivePermissions.includes(canonicalId);
      steps.push({
        label: 'Permission',
        status: hasPermission ? 'pass' : 'fail',
        detail: hasPermission ? canonicalId : `Missing ${canonicalId}`,
      });

      // Scope
      const userScopes = store.scopes.filter(s => selectedUser.roles.some(r => s.assignedRoles.includes(r)));
      const hasScope = userScopes.some(s => s.product === product);
      steps.push({
        label: 'Scope',
        status: hasScope ? 'pass' : 'warn',
        detail: hasScope ? userScopes.find(s => s.product === product)?.name : 'No matching scope',
      });

      // Policy
      const matchingPolicies = store.policies.filter(p =>
        p.status === 'on' &&
        (p.product === product || p.product === 'All') &&
        p.resource === resource &&
        userRoles.includes(p.role)
      );

      let finalDecision: Decision = 'ALLOW';
      if (!hasPermission) {
        finalDecision = 'DENY';
        steps.push({ label: 'Policy', status: 'fail', detail: 'Permission denied — no policy evaluation needed' });
      } else if (matchingPolicies.length > 0) {
        const policy = matchingPolicies[0];
        if (policy.decision === 'DENY') {
          finalDecision = 'DENY';
          steps.push({ label: 'Policy', status: 'warn', detail: `${policy.name} — denied` });
        } else if (policy.decision === 'REQUIRE MFA') {
          finalDecision = 'REQUIRE MFA';
          steps.push({ label: 'Policy', status: 'warn', detail: `${policy.name} — MFA required` });
        } else if (policy.decision === 'REQUIRE APPROVAL') {
          finalDecision = 'REQUIRE APPROVAL';
          steps.push({ label: 'Policy', status: 'warn', detail: `${policy.name} — approval required` });
        } else {
          steps.push({ label: 'Policy', status: 'pass', detail: `${policy.name} — allowed` });
        }
      } else {
        steps.push({ label: 'Policy', status: 'pass', detail: 'No matching policies' });
      }

      // Additional control
      if (finalDecision === 'REQUIRE APPROVAL') {
        steps.push({ label: 'Additional Control', status: 'warn', detail: 'Approval required from approver' });
      } else if (finalDecision === 'REQUIRE MFA') {
        steps.push({ label: 'Additional Control', status: 'warn', detail: 'MFA challenge required' });
      } else {
        steps.push({ label: 'Additional Control', status: 'pass', detail: 'None required' });
      }

      const reqId = `REQ-20260917-${String(Math.floor(Math.random() * 99999)).padStart(5, '0')}`;
      const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

      setResult({ decision: finalDecision, steps, requestId: reqId, timestamp: ts });

      // Add to auth logs
      const log: AuthLog = {
        id: `al${store.authLogs.length + 1}`,
        requestId: reqId, timestamp: ts,
        user: selectedUser.name, tenant,
        product, resource: `${resource}: ${target}`, action,
        role: userRoles[0], permission: canonicalId,
        scope: userScopes.find(s => s.product === product)?.name || 'None',
        policy: matchingPolicies[0]?.name || 'None',
        conditions: matchingPolicies[0]?.conditions.map(c => `${c.attribute} ${c.operator} ${c.value}`) || [],
        decision: finalDecision,
      };
      store.addAuthLog(log);

      setEvaluating(false);
    }, 600);
  };

  const canEvaluate = user && tenant && product && resource && action && target;

  return (
    <div>
      <PageHeader
        title="Access Evaluation"
        subtitle="Test the complete authorization chain: Identity / Tenant / Profile / Role / Permission / Scope / Policy / Decision"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Evaluation Form */}
        <Card className="lg:col-span-1">
          <CardHeader title="Evaluation Parameters" subtitle="Configure the access request to evaluate" />
          <div className="space-y-4">
            <Select label="User" value={user} onChange={e => setUser(e.target.value)}>
              <option value="">Select user...</option>
              {store.users.map(u => <option key={u.id}>{u.name}</option>)}
            </Select>
            <Select label="Tenant" value={tenant} onChange={e => setTenant(e.target.value)}>
              <option value="">Select tenant...</option>
              {tenants.map(t => <option key={t}>{t}</option>)}
            </Select>
            <Select label="Product" value={product} onChange={e => setProduct(e.target.value)}>
              <option value="">Select product...</option>
              {products.map(p => <option key={p}>{p}</option>)}
            </Select>
            <Select label="Resource" value={resource} onChange={e => setResource(e.target.value)}>
              <option value="">Select resource...</option>
              {resources.map(r => <option key={r}>{r}</option>)}
            </Select>
            <Select label="Action" value={action} onChange={e => setAction(e.target.value)}>
              <option value="">Select action...</option>
              {actions.map(a => <option key={a}>{a}</option>)}
            </Select>
            <Select label="Target" value={target} onChange={e => setTarget(e.target.value)}>
              <option value="">Select target...</option>
              <option>block-ip</option>
              <option>isolate-host</option>
              <option>prod-db-01</option>
              <option>full-scan-01</option>
              <option>KB5034441</option>
              <option>SIEM-4412</option>
            </Select>

            <Button
              onClick={evaluate}
              disabled={!canEvaluate || evaluating}
              icon={evaluating ? undefined : <Play size={15} />}
              className="w-full"
            >
              {evaluating ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Evaluating...
                </span>
              ) : 'Evaluate Access'}
            </Button>
          </div>
        </Card>

        {/* Evaluation Result */}
        <div className="lg:col-span-2">
          {!result ? (
            <Card className="h-full flex items-center justify-center">
              <div className="text-center py-12">
                <div className="w-16 h-16 rounded-2xl bg-slate-800 flex items-center justify-center mx-auto mb-4">
                  <Gavel size={28} className="text-slate-600" />
                </div>
                <h3 className="text-sm font-semibold text-slate-400">No Evaluation Yet</h3>
                <p className="text-xs text-slate-600 mt-1 max-w-xs mx-auto">
                  Configure the parameters and click Evaluate Access to see the authorization decision flow.
                </p>
              </div>
            </Card>
          ) : (
            <div className="space-y-4 animate-fade-in">
              {/* Decision Banner */}
              <Card padding={false}>
                <div className={`p-5 rounded-xl border ${
                  result.decision === 'ALLOW' ? 'border-green-700/40 bg-green-950/30' :
                  result.decision === 'DENY' ? 'border-red-700/40 bg-red-950/30' :
                  result.decision === 'REQUIRE MFA' ? 'border-amber-700/40 bg-amber-950/30' :
                  'border-blue-700/40 bg-blue-950/30'
                }`}>
                  <div className="flex items-center gap-4">
                    {result.decision === 'ALLOW' && <CheckCircle2 size={36} className="text-green-400" />}
                    {result.decision === 'DENY' && <XCircle size={36} className="text-red-400" />}
                    {result.decision === 'REQUIRE MFA' && <AlertTriangle size={36} className="text-amber-400" />}
                    {result.decision === 'REQUIRE APPROVAL' && <AlertTriangle size={36} className="text-blue-400" />}
                    <div className="flex-1">
                      <div className="text-xs text-slate-400 uppercase tracking-wider">Final Decision</div>
                      <div className="text-xl font-bold text-slate-100 mt-0.5">{result.decision}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-500">Request ID</div>
                      <div className="text-xs font-mono text-slate-400">{result.requestId}</div>
                      <div className="text-xs text-slate-600 mt-0.5">{result.timestamp}</div>
                    </div>
                  </div>
                </div>
              </Card>

              {/* Decision Flow */}
              <Card>
                <CardHeader title="Authorization Decision Flow" subtitle="Step-by-step evaluation of the access request" />
                <div className="space-y-1">
                  {result.steps.map((step, i) => (
                    <div key={i} className="flex items-start gap-3">
                      <div className="flex flex-col items-center pt-2">
                        <div className={`w-7 h-7 rounded-full flex items-center justify-center ${
                          step.status === 'pass' ? 'bg-green-500/15 text-green-400' :
                          step.status === 'warn' ? 'bg-amber-500/15 text-amber-400' :
                          'bg-red-500/15 text-red-400'
                        }`}>
                          {step.status === 'pass' ? <CheckCircle2 size={14} /> : step.status === 'warn' ? <AlertTriangle size={14} /> : <XCircle size={14} />}
                        </div>
                        {i < result.steps.length - 1 && <div className="w-px h-6 bg-slate-800 mt-1" />}
                      </div>
                      <div className="pb-2">
                        <div className="text-sm font-medium text-slate-200">{step.label}</div>
                        {step.detail && <div className="text-xs text-slate-500 mt-0.5">{step.detail}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Chain Summary */}
              <Card>
                <CardHeader title="Authorization Chain" />
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { label: 'Identity', icon: <UserIcon size={12} /> },
                    { label: 'Tenant', icon: <Building2 size={12} /> },
                    { label: 'Profile', icon: <IdCard size={12} /> },
                    { label: 'Role', icon: <Shield size={12} /> },
                    { label: 'Permission', icon: <Key size={12} /> },
                    { label: 'Scope', icon: <Target size={12} /> },
                    { label: 'Policy', icon: <FileText size={12} /> },
                  ].map((item, i, arr) => (
                    <div key={item.label} className="flex items-center gap-2">
                      <Badge variant="neutral" size="xs">
                        <span className="flex items-center gap-1">{item.icon} {item.label}</span>
                      </Badge>
                      {i < arr.length - 1 && <span className="text-slate-700 text-xs">→</span>}
                    </div>
                  ))}
                  <span className="text-slate-700 text-xs">→</span>
                  <DecisionBadge decision={result.decision} />
                </div>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
