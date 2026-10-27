import { useState, useMemo } from 'react';
import { Plus, MoreHorizontal, Shield, Eye, GitBranch, ArrowDown, Users as UsersIcon, Target, FileText, Key, History } from 'lucide-react';
import { useStore } from '../store/StoreContext';
import { PageHeader, EmptyState } from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import { Badge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { SearchInput, Select, Input } from '../components/ui/Form';
import { DataTable, type Column } from '../components/ui/DataTable';
import { Drawer, DetailField, DetailGrid } from '../components/ui/Drawer';
import { Modal } from '../components/ui/Modal';
import { Tabs } from '../components/ui/Tabs';
import { Checkbox } from '../components/ui/Form';
import type { Role } from '../types';
import { products, resources, actions } from '../data/seed';

export function RolesPage() {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState<Role | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showEffective, setShowEffective] = useState(false);

  const filtered = useMemo(() => store.roles.filter(r => {
    if (search && !r.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (productFilter && r.product !== productFilter) return false;
    if (statusFilter && r.status !== statusFilter) return false;
    return true;
  }), [store.roles, search, productFilter, statusFilter]);

  const rolePermissions = (role: Role) => store.permissions.filter(p => role.permissions.includes(p.id));
  const roleUsers = (role: Role) => store.users.filter(u => u.roles.includes(role.name));
  const roleGroups = (role: Role) => store.groups.filter(g => g.roles.includes(role.name));
  const roleScopes = (role: Role) => store.scopes.filter(s => role.scopes.includes(s.id));
  const rolePolicies = (role: Role) => store.policies.filter(p => role.policies.includes(p.id));

  const columns: Column<Role>[] = [
    {
      key: 'name', header: 'Role',
      render: r => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center">
            <Shield size={15} className="text-blue-400" />
          </div>
          <div>
            <div className="text-sm font-medium text-slate-200">{r.name}</div>
            <div className="text-xs text-slate-500">{r.description}</div>
          </div>
        </div>
      ),
    },
    { key: 'permissions', header: 'Permissions', render: r => <Badge variant="neutral" size="xs">{r.permissions.length}</Badge> },
    { key: 'users', header: 'Users', render: r => <span className="text-sm text-slate-300">{roleUsers(r).length}</span> },
    { key: 'product', header: 'Product', render: r => <Badge variant="info" size="xs">{r.product}</Badge> },
    { key: 'status', header: 'Status', render: r => <StatusBadge status={r.status} /> },
    { key: 'actions', header: '', render: () => <MoreHorizontal size={16} className="text-slate-600 hover:text-slate-400" /> },
  ];

  // Group permissions by product for display
  const groupedPermissions = (role: Role) => {
    const perms = rolePermissions(role);
    const grouped: Record<string, typeof perms> = {};
    perms.forEach(p => {
      if (!grouped[p.product]) grouped[p.product] = [];
      grouped[p.product].push(p);
    });
    return grouped;
  };

  return (
    <div>
      <PageHeader
        title="Roles"
        subtitle="Roles aggregate permissions — a role is not itself an atomic permission"
        actions={<Button icon={<Plus size={16} />} onClick={() => setShowCreate(true)}>Create Role</Button>}
        filters={
          <>
            <SearchInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Search roles..." />
            <Select value={productFilter} onChange={e => setProductFilter(e.target.value)}>
              <option value="">All Products</option>
              {products.map(p => <option key={p}>{p}</option>)}
              <option>All</option>
            </Select>
            <Select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="">All Status</option>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </Select>
          </>
        }
      />

      <Card padding={false}>
        {filtered.length === 0 ? (
          <EmptyState title="No roles found" />
        ) : (
          <DataTable columns={columns} rows={filtered} onRowClick={setSelected} />
        )}
      </Card>

      {/* Role Detail Drawer */}
      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name || ''}
        subtitle={selected?.description}
        width="max-w-3xl"
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <StatusBadge status={selected.status} />
              <Badge variant="info" size="xs">{selected.product}</Badge>
            </div>

            <Tabs
              tabs={[
                {
                  label: 'Overview',
                  content: (
                    <div className="space-y-5">
                      <DetailGrid cols={2}>
                        <DetailField label="Role Name" value={selected.name} mono />
                        <DetailField label="Description" value={selected.description} />
                        <DetailField label="Product" value={selected.product} />
                        <DetailField label="Status" value={<StatusBadge status={selected.status} />} />
                      </DetailGrid>
                      <div className="grid grid-cols-4 gap-3">
                        {[
                          { label: 'Users', value: roleUsers(selected).length, icon: <UsersIcon size={16} /> },
                          { label: 'Groups', value: roleGroups(selected).length, icon: <UsersIcon size={16} /> },
                          { label: 'Permissions', value: selected.permissions.length, icon: <Key size={16} /> },
                          { label: 'Scopes', value: roleScopes(selected).length, icon: <Target size={16} /> },
                        ].map(s => (
                          <div key={s.label} className="rounded-lg border border-slate-800 p-3 text-center">
                            <div className="flex justify-center text-blue-400 mb-1.5">{s.icon}</div>
                            <div className="text-lg font-bold text-slate-100">{s.value}</div>
                            <div className="text-xs text-slate-500">{s.label}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ),
                },
                {
                  label: 'Permissions', count: selected.permissions.length,
                  content: (
                    <div className="space-y-4">
                      <div className="flex justify-end">
                        <Button size="sm" variant="outline" icon={<Eye size={14} />} onClick={() => setShowEffective(true)}>View Effective Permissions</Button>
                      </div>
                      {Object.entries(groupedPermissions(selected)).map(([product, perms]) => (
                        <div key={product}>
                          <div className="flex items-center gap-2 mb-2">
                            <Badge variant="info" size="xs">{product}</Badge>
                            <div className="flex-1 h-px bg-slate-800" />
                          </div>
                          <div className="space-y-1">
                            {perms.map(p => (
                              <div key={p.id} className="flex items-center gap-3 py-2 px-3 rounded-lg hover:bg-slate-800/30 transition-colors">
                                <span className="text-green-400">✓</span>
                                <span className="text-sm text-slate-300 flex-1">{p.resource}</span>
                                <Badge variant="neutral" size="xs">{p.action}</Badge>
                                <span className="text-xs font-mono text-slate-600">{p.canonicalId}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ),
                },
                {
                  label: 'Users', count: roleUsers(selected).length,
                  content: (
                    <div className="space-y-2">
                      {roleUsers(selected).length === 0 ? (
                        <EmptyState title="No users assigned" />
                      ) : roleUsers(selected).map(u => (
                        <div key={u.id} className="flex items-center gap-3 p-3 rounded-lg border border-slate-800">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center text-white text-xs font-semibold">
                            {u.name.split(' ').map(n => n[0]).join('')}
                          </div>
                          <div className="flex-1">
                            <div className="text-sm font-medium text-slate-200">{u.name}</div>
                            <div className="text-xs text-slate-500">{u.email}</div>
                          </div>
                          <StatusBadge status={u.status} />
                        </div>
                      ))}
                    </div>
                  ),
                },
                {
                  label: 'Groups', count: roleGroups(selected).length,
                  content: (
                    <div className="space-y-2">
                      {roleGroups(selected).length === 0 ? (
                        <EmptyState title="No groups assigned" />
                      ) : roleGroups(selected).map(g => (
                        <div key={g.id} className="flex items-center gap-3 p-3 rounded-lg border border-slate-800">
                          <UsersIcon size={16} className="text-slate-400" />
                          <div className="flex-1">
                            <div className="text-sm font-medium text-slate-200">{g.name}</div>
                            <div className="text-xs text-slate-500">{g.members.length} members</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ),
                },
                {
                  label: 'Scopes', count: roleScopes(selected).length,
                  content: (
                    <div className="space-y-2">
                      {roleScopes(selected).length === 0 ? (
                        <EmptyState title="No scopes assigned" />
                      ) : roleScopes(selected).map(s => (
                        <div key={s.id} className="flex items-center gap-3 p-3 rounded-lg border border-slate-800">
                          <Target size={16} className="text-teal-400" />
                          <div className="flex-1">
                            <div className="text-sm font-medium text-slate-200">{s.name}</div>
                            <div className="text-xs text-slate-500">{s.type} / {s.tenant} / {s.product}</div>
                          </div>
                          <Badge variant="neutral" size="xs">{s.objects.length} objects</Badge>
                        </div>
                      ))}
                    </div>
                  ),
                },
                {
                  label: 'Policies', count: rolePolicies(selected).length,
                  content: (
                    <div className="space-y-2">
                      {rolePolicies(selected).length === 0 ? (
                        <EmptyState title="No policies apply to this role" />
                      ) : rolePolicies(selected).map(p => (
                        <div key={p.id} className="flex items-center gap-3 p-3 rounded-lg border border-slate-800">
                          <FileText size={16} className="text-amber-400" />
                          <div className="flex-1">
                            <div className="text-sm font-medium text-slate-200">{p.name}</div>
                            <div className="text-xs text-slate-500">{p.description}</div>
                          </div>
                          <Badge variant={p.status === 'on' ? 'success' : 'neutral'} size="xs">{p.status === 'on' ? 'On' : 'Off'}</Badge>
                        </div>
                      ))}
                    </div>
                  ),
                },
                {
                  label: 'Audit',
                  content: (
                    <div className="space-y-2">
                      {store.auditEntries.filter(a => a.target.includes(selected.name)).length === 0 ? (
                        <EmptyState title="No audit entries for this role" />
                      ) : store.auditEntries.filter(a => a.target.includes(selected.name)).map(a => (
                        <div key={a.id} className="flex items-center gap-3 p-3 rounded-lg border border-slate-800">
                          <History size={16} className="text-slate-500" />
                          <div className="flex-1">
                            <div className="text-sm text-slate-300">{a.details}</div>
                            <div className="text-xs text-slate-500 mt-0.5">{a.actor} / {a.timestamp}</div>
                          </div>
                          <Badge variant={a.severity === 'critical' ? 'error' : a.severity === 'warning' ? 'warning' : 'info'} size="xs">{a.severity}</Badge>
                        </div>
                      ))}
                    </div>
                  ),
                },
              ]}
            />
          </div>
        )}
      </Drawer>

      {/* Effective Permissions Modal */}
      <Modal
        open={showEffective}
        onClose={() => setShowEffective(false)}
        title="Effective Permissions"
        subtitle={selected ? `Resolved permissions for ${selected.name}` : ''}
        size="lg"
      >
        {selected && (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 space-y-1">
              {rolePermissions(selected).map(p => (
                <div key={p.id} className="flex items-center gap-2 py-1">
                  <Key size={12} className="text-cyan-500" />
                  <span className="text-xs font-mono text-slate-300">{p.canonicalId}</span>
                  <span className="text-xs text-slate-600 ml-auto">{p.product} / {p.resource} / {p.action}</span>
                </div>
              ))}
            </div>

            {/* Relationship Diagram */}
            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-4 flex items-center gap-2">
                <GitBranch size={14} /> Access Relationship
              </h4>
              <div className="flex flex-col items-center py-2">
                <FlowNode label="User" sub="John Smith" color="blue" />
                <FlowArrow />
                <FlowNode label="Group" sub="SOC-Analysts" color="blue" />
                <FlowArrow />
                <FlowNode label="Role" sub={selected.name} color="purple" />
                <FlowArrow />
                <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-3 w-56">
                  <div className="text-xs text-slate-500 mb-2 text-center">Permissions</div>
                  {rolePermissions(selected).slice(0, 4).map(p => (
                    <div key={p.id} className="text-xs font-mono text-cyan-400 text-center py-0.5">{p.canonicalId}</div>
                  ))}
                </div>
                <FlowArrow />
                <FlowNode label="Scope" sub="SOC-East" color="teal" />
                <FlowArrow />
                <FlowNode label="Policy / ABAC" sub="High Risk Protection" color="amber" />
                <FlowArrow />
                <div className="rounded-lg border border-green-600/30 bg-green-600/10 px-4 py-2">
                  <span className="text-sm font-bold text-green-400">ALLOW / DENY</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <CreateRoleModal open={showCreate} onClose={() => setShowCreate(false)} />
    </div>
  );
}

function FlowNode({ label, sub, color }: { label: string; sub: string; color: string }) {
  const colors: Record<string, string> = {
    blue: 'border-blue-600/30 bg-blue-600/10 text-blue-400',
    purple: 'border-purple-600/30 bg-purple-600/10 text-purple-400',
    teal: 'border-teal-600/30 bg-teal-600/10 text-teal-400',
    amber: 'border-amber-600/30 bg-amber-600/10 text-amber-400',
  };
  return (
    <div className={`rounded-lg border ${colors[color]} px-4 py-2 w-48 text-center`}>
      <div className="text-xs font-semibold">{label}</div>
      <div className="text-[10px] opacity-70 mt-0.5">{sub}</div>
    </div>
  );
}

function FlowArrow() {
  return (
    <div className="flex flex-col items-center py-1">
      <div className="w-px h-4 bg-slate-700" />
      <ArrowDown size={12} className="text-slate-600 -mt-1" />
    </div>
  );
}

function CreateRoleModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const store = useStore();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [product, setProduct] = useState(products[0]);
  const [selectedPerms, setSelectedPerms] = useState<Set<string>>(new Set());

  const togglePerm = (id: string) => {
    setSelectedPerms(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const groupedPerms = useMemo(() => {
    const grouped: Record<string, typeof store.permissions> = {};
    store.permissions.forEach(p => {
      if (!grouped[p.product]) grouped[p.product] = [];
      grouped[p.product].push(p);
    });
    return grouped;
  }, [store.permissions]);

  const handleSubmit = () => {
    if (!name) return;
    store.addRole({
      id: `r${store.roles.length + 1}`, name, description,
      permissions: Array.from(selectedPerms), product, status: 'active', scopes: [], policies: [],
    });
    onClose();
    setName(''); setDescription(''); setSelectedPerms(new Set());
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Role"
      subtitle="Aggregate permissions into a role"
      size="xl"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={handleSubmit}>Create Role</Button></>}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Input label="Role Name *" value={name} onChange={e => setName(e.target.value)} placeholder="SOC_ANALYST" />
          <Select label="Product" value={product} onChange={e => setProduct(e.target.value)}>
            {products.map(p => <option key={p}>{p}</option>)}
            <option>All</option>
          </Select>
        </div>
        <Input label="Description" value={description} onChange={e => setDescription(e.target.value)} placeholder="Security Operations Analyst" />

        <div>
          <label className="text-xs font-medium text-slate-400 mb-2 block">Permissions</label>
          <div className="max-h-72 overflow-y-auto space-y-3 p-4 rounded-lg border border-slate-800">
            {Object.entries(groupedPerms).map(([prod, perms]) => (
              <div key={prod}>
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant="info" size="xs">{prod}</Badge>
                  <div className="flex-1 h-px bg-slate-800" />
                </div>
                <div className="space-y-1">
                  {perms.map(p => (
                    <div key={p.id} className="flex items-center gap-3 py-1.5 px-2 rounded hover:bg-slate-800/30">
                      <Checkbox checked={selectedPerms.has(p.id)} onChange={() => togglePerm(p.id)} />
                      <span className="text-sm text-slate-300 flex-1">{p.resource}</span>
                      <Badge variant="neutral" size="xs">{p.action}</Badge>
                      <span className="text-xs font-mono text-slate-600">{p.canonicalId}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="text-xs text-slate-500 mt-2">{selectedPerms.size} permission(s) selected</div>
        </div>
      </div>
    </Modal>
  );
}
