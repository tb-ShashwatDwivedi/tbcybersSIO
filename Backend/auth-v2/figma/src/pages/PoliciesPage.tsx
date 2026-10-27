import { useState, useMemo } from 'react';
import { Plus, MoreHorizontal, FileText, ChevronLeft, ChevronRight, Check, X, Plus as PlusIcon } from 'lucide-react';
import { useStore } from '../store/StoreContext';
import { PageHeader, EmptyState } from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { SearchInput, Select, Input } from '../components/ui/Form';
import { DataTable, type Column } from '../components/ui/DataTable';
import { Modal } from '../components/ui/Modal';
import type { Policy } from '../types';
import { products, resources, actions } from '../data/seed';

export function PoliciesPage() {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const filtered = useMemo(() => store.policies.filter(p => {
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (statusFilter && p.status !== statusFilter) return false;
    if (productFilter && p.product !== productFilter) return false;
    return true;
  }), [store.policies, search, statusFilter, productFilter]);

  const columns: Column<Policy>[] = [
    {
      key: 'name', header: 'Policy',
      render: p => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center">
            <FileText size={15} className="text-amber-400" />
          </div>
          <div>
            <div className="text-sm font-medium text-slate-200">{p.name}</div>
            <div className="text-xs text-slate-500">{p.description}</div>
          </div>
        </div>
      ),
    },
    { key: 'resource', header: 'Resource', render: p => <span className="text-sm text-slate-300">{p.product} / {p.resource}</span> },
    { key: 'conditions', header: 'Conditions', render: p => <span className="text-xs text-slate-400">{p.conditions.length} condition(s)</span> },
    { key: 'control', header: 'Control', render: p => <Badge variant={p.control === 'MFA' ? 'warning' : p.control === 'Approval' ? 'info' : 'neutral'} size="xs">{p.control}</Badge> },
    { key: 'priority', header: 'Priority', render: p => <span className="text-sm font-mono text-slate-400">{p.priority}</span> },
    {
      key: 'status', header: 'Status',
      render: p => (
        <button
          onClick={(e) => { e.stopPropagation(); store.togglePolicyStatus(p.id); }}
          className={`relative w-9 h-5 rounded-full transition-colors ${p.status === 'on' ? 'bg-green-600' : 'bg-slate-700'}`}
        >
          <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${p.status === 'on' ? 'left-4' : 'left-0.5'}`} />
        </button>
      ),
    },
    { key: 'actions', header: '', render: () => <MoreHorizontal size={16} className="text-slate-600 hover:text-slate-400" /> },
  ];

  return (
    <div>
      <PageHeader
        title="Policies"
        subtitle="Authorization policies combine RBAC + ABAC + Scope with additional controls like MFA or approval"
        actions={<Button icon={<Plus size={16} />} onClick={() => setShowCreate(true)}>Create Policy</Button>}
        filters={
          <>
            <SearchInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Search policies..." />
            <Select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="">All Status</option>
              <option value="on">On</option>
              <option value="off">Off</option>
            </Select>
            <Select value={productFilter} onChange={e => setProductFilter(e.target.value)}>
              <option value="">All Products</option>
              {products.map(p => <option key={p}>{p}</option>)}
              <option>All</option>
            </Select>
          </>
        }
      />

      <Card padding={false}>
        {filtered.length === 0 ? (
          <EmptyState title="No policies found" />
        ) : (
          <DataTable columns={columns} rows={filtered} />
        )}
      </Card>

      <CreatePolicyWizard open={showCreate} onClose={() => setShowCreate(false)} />
    </div>
  );
}

function CreatePolicyWizard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const store = useStore();
  const [step, setStep] = useState(0);

  // Form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [product, setProduct] = useState(products[1]);
  const [resource, setResource] = useState('Playbook');
  const [action, setAction] = useState('EXECUTE');
  const [role, setRole] = useState('SOC_ANALYST');
  const [conditions, setConditions] = useState<{ attribute: string; operator: string; value: string }[]>([
    { attribute: '', operator: 'equals', value: '' },
  ]);
  const [decision, setDecision] = useState<Policy['decision']>('REQUIRE APPROVAL');
  const [approver, setApprover] = useState('');
  const [approvalLevel, setApprovalLevel] = useState(1);

  const steps = ['Basic Information', 'Target', 'Conditions', 'Decision'];

  const handleSubmit = () => {
    store.addPolicy({
      id: `pol${store.policies.length + 1}`,
      name, description, product, resource, action, role,
      conditions: conditions.filter(c => c.attribute && c.value),
      control: decision === 'REQUIRE MFA' ? 'MFA' : decision === 'REQUIRE APPROVAL' ? 'Approval' : 'None',
      decision, approver, approvalLevel,
      priority: (store.policies.length + 1) * 10,
      status: enabled ? 'on' : 'off',
    });
    handleClose();
  };

  const handleClose = () => {
    onClose();
    setStep(0);
    setName(''); setDescription(''); setEnabled(true);
    setConditions([{ attribute: '', operator: 'equals', value: '' }]);
    setDecision('REQUIRE APPROVAL'); setApprover(''); setApprovalLevel(1);
  };

  const addCondition = () => setConditions([...conditions, { attribute: '', operator: 'equals', value: '' }]);
  const removeCondition = (i: number) => setConditions(conditions.filter((_, idx) => idx !== i));
  const updateCondition = (i: number, field: string, value: string) => {
    setConditions(conditions.map((c, idx) => idx === i ? { ...c, [field]: value } : c));
  };

  const canProceed = () => {
    if (step === 0) return name.length > 0;
    if (step === 1) return product && resource && action && role;
    return true;
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Create Authorization Policy"
      subtitle={`Step ${step + 1} of 4 — ${steps[step]}`}
      size="lg"
      footer={
        <div className="flex items-center justify-between w-full">
          <div className="flex items-center gap-2">
            {steps.map((s, i) => (
              <div key={i} className={`w-2 h-2 rounded-full transition-colors ${i === step ? 'bg-blue-500' : i < step ? 'bg-green-500' : 'bg-slate-700'}`} />
            ))}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={handleClose}>Cancel</Button>
            {step > 0 && <Button variant="outline" icon={<ChevronLeft size={14} />} onClick={() => setStep(step - 1)}>Back</Button>}
            {step < 3 ? (
              <Button onClick={() => canProceed() && setStep(step + 1)} disabled={!canProceed()}>Next <ChevronRight size={14} /></Button>
            ) : (
              <Button onClick={handleSubmit} icon={<Check size={14} />}>Create Policy</Button>
            )}
          </div>
        </div>
      }
    >
      <div className="min-h-[280px]">
        {step === 0 && (
          <div className="space-y-4 animate-fade-in">
            <Input label="Policy Name *" value={name} onChange={e => setName(e.target.value)} placeholder="High Risk Playbook Protection" />
            <Input label="Description" value={description} onChange={e => setDescription(e.target.value)} placeholder="Require approval before executing high-risk playbooks" />
            <div>
              <label className="text-xs font-medium text-slate-400 mb-2 block">Status</label>
              <div className="flex gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" checked={enabled} onChange={() => setEnabled(true)} className="text-blue-600" />
                  <span className="text-sm text-slate-300">Enabled</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" checked={!enabled} onChange={() => setEnabled(false)} className="text-blue-600" />
                  <span className="text-sm text-slate-300">Disabled</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4 animate-fade-in">
            <div className="grid grid-cols-2 gap-4">
              <Select label="Product" value={product} onChange={e => setProduct(e.target.value)}>
                {products.map(p => <option key={p}>{p}</option>)}
                <option>All</option>
              </Select>
              <Select label="Resource" value={resource} onChange={e => setResource(e.target.value)}>
                {resources.map(r => <option key={r}>{r}</option>)}
              </Select>
              <Select label="Action" value={action} onChange={e => setAction(e.target.value)}>
                {actions.map(a => <option key={a}>{a}</option>)}
              </Select>
              <Select label="Role" value={role} onChange={e => setRole(e.target.value)}>
                {store.roles.map(r => <option key={r.id}>{r.name}</option>)}
              </Select>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3">
              <div className="text-xs text-slate-500 mb-1">Target Preview</div>
              <div className="text-sm text-slate-300">
                <span className="font-mono">{role}</span> performing <span className="font-mono">{action}</span> on <span className="font-mono">{product}.{resource}</span>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3 animate-fade-in">
            <div className="text-xs text-slate-500 mb-2">Define ABAC conditions. All conditions must match (AND logic).</div>
            {conditions.map((c, i) => (
              <div key={i} className="flex items-center gap-2">
                {i > 0 && <span className="text-xs text-slate-500 font-medium px-1">AND</span>}
                <Input value={c.attribute} onChange={e => updateCondition(i, 'attribute', e.target.value)} placeholder="Playbook Risk" />
                <Select value={c.operator} onChange={e => updateCondition(i, 'operator', e.target.value)} >
                  <option>equals</option>
                  <option>not equals</option>
                  <option>contains</option>
                  <option>in</option>
                  <option>not in</option>
                </Select>
                <Input value={c.value} onChange={e => updateCondition(i, 'value', e.target.value)} placeholder="High" />
                <button onClick={() => removeCondition(i)} className="p-2 text-slate-600 hover:text-red-400 transition-colors">
                  <X size={16} />
                </button>
              </div>
            ))}
            <Button variant="outline" size="sm" icon={<PlusIcon size={14} />} onClick={addCondition}>Add Condition</Button>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4 animate-fade-in">
            <div>
              <label className="text-xs font-medium text-slate-400 mb-2 block">When conditions match:</label>
              <div className="space-y-2">
                {(['ALLOW', 'DENY', 'REQUIRE MFA', 'REQUIRE APPROVAL'] as const).map(d => (
                  <label key={d} className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                    decision === d ? 'border-blue-500 bg-blue-500/10' : 'border-slate-800 hover:bg-slate-800/30'
                  }`}>
                    <input type="radio" checked={decision === d} onChange={() => setDecision(d)} className="text-blue-600" />
                    <span className={`text-sm font-medium ${decision === d ? 'text-blue-300' : 'text-slate-300'}`}>{d}</span>
                  </label>
                ))}
              </div>
            </div>

            {decision === 'REQUIRE APPROVAL' && (
              <div className="grid grid-cols-2 gap-4 animate-fade-in">
                <Select label="Approval Required From" value={approver} onChange={e => setApprover(e.target.value)}>
                  <option value="">Select approver...</option>
                  <option>Security Manager</option>
                  <option>IT Director</option>
                  <option>CISO</option>
                  <option>Compliance Officer</option>
                </Select>
                <Select label="Approval Level" value={String(approvalLevel)} onChange={e => setApprovalLevel(Number(e.target.value))}>
                  <option value="1">1 — Single Approver</option>
                  <option value="2">2 — Dual Approval</option>
                  <option value="3">3 — Committee</option>
                </Select>
              </div>
            )}

            <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
              <div className="text-xs text-slate-500 mb-2">Policy Summary</div>
              <div className="text-sm text-slate-300 space-y-1">
                <div><span className="text-slate-500">Name:</span> {name || 'Untitled Policy'}</div>
                <div><span className="text-slate-500">Target:</span> {role} / {product}.{resource} / {action}</div>
                <div><span className="text-slate-500">Conditions:</span> {conditions.filter(c => c.attribute).length} rule(s)</div>
                <div><span className="text-slate-500">Decision:</span> <span className="font-medium text-blue-300">{decision}</span></div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
