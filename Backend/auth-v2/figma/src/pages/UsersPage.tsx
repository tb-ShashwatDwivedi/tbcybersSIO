import { useState, useMemo } from 'react';
import { Plus, MoreHorizontal, Mail, Building2, MapPin, User as UserIcon, IdCard, Shield, Key } from 'lucide-react';
import { useStore } from '../store/StoreContext';
import { PageHeader, EmptyState } from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import { Badge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { SearchInput, Select, Input } from '../components/ui/Form';
import { DataTable, type Column } from '../components/ui/DataTable';
import { Drawer, DetailField, DetailGrid } from '../components/ui/Drawer';
import { Modal } from '../components/ui/Modal';
import type { User } from '../types';
import { tenants, products, resources, actions } from '../data/seed';

export function UsersPage() {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [tenantFilter, setTenantFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [selected, setSelected] = useState<User | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showManageAccess, setShowManageAccess] = useState(false);

  const filtered = useMemo(() => store.users.filter(u => {
    if (search && !u.name.toLowerCase().includes(search.toLowerCase()) && !u.email.toLowerCase().includes(search.toLowerCase())) return false;
    if (tenantFilter && u.tenant !== tenantFilter) return false;
    if (statusFilter && u.status !== statusFilter) return false;
    if (sourceFilter && u.identitySource !== sourceFilter) return false;
    return true;
  }), [store.users, search, tenantFilter, statusFilter, sourceFilter]);

  const columns: Column<User>[] = [
    {
      key: 'name', header: 'User',
      render: u => (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center text-white text-xs font-semibold shrink-0">
            {u.name.split(' ').map(n => n[0]).join('')}
          </div>
          <div>
            <div className="text-sm font-medium text-slate-200">{u.name}</div>
            <div className="text-xs text-slate-500">{u.email}</div>
          </div>
        </div>
      ),
    },
    { key: 'identitySource', header: 'Identity Source', render: u => <Badge variant="neutral" size="xs">{u.identitySource}</Badge> },
    { key: 'groups', header: 'Groups', render: u => <span className="text-xs text-slate-400">{u.groups.join(', ')}</span> },
    { key: 'roles', header: 'Roles', render: u => <div className="flex flex-wrap gap-1">{u.roles.slice(0, 2).map(r => <Badge key={r} variant="primary" size="xs">{r}</Badge>)}{u.roles.length > 2 && <Badge variant="neutral" size="xs">+{u.roles.length - 2}</Badge>}</div> },
    { key: 'tenant', header: 'Tenant', render: u => <span className="text-xs text-slate-400">{u.tenant}</span> },
    { key: 'status', header: 'Status', render: u => <StatusBadge status={u.status} /> },
    { key: 'lastActivity', header: 'Last Activity', render: u => <span className="text-xs text-slate-500 font-mono">{u.lastActivity}</span> },
    { key: 'actions', header: '', render: () => <MoreHorizontal size={16} className="text-slate-600 hover:text-slate-400" /> },
  ];

  return (
    <div>
      <PageHeader
        title="Users"
        subtitle="Manage CyberSIO user identities and their authorization context"
        actions={<Button icon={<Plus size={16} />} onClick={() => setShowCreate(true)}>Create User</Button>}
        filters={
          <>
            <SearchInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Search users..." />
            <Select value={tenantFilter} onChange={e => setTenantFilter(e.target.value)}>
              <option value="">All Tenants</option>
              {tenants.map(t => <option key={t}>{t}</option>)}
            </Select>
            <Select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="">All Status</option>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </Select>
            <Select value={sourceFilter} onChange={e => setSourceFilter(e.target.value)}>
              <option value="">All Sources</option>
              <option>AD/LDAP</option>
              <option>Local DB</option>
              <option>OIDC</option>
              <option>SAML</option>
            </Select>
          </>
        }
      />

      <Card padding={false}>
        {filtered.length === 0 ? (
          <EmptyState title="No users found" message="Try adjusting your filters or create a new user." />
        ) : (
          <DataTable columns={columns} rows={filtered} onRowClick={setSelected} pageSize={10} />
        )}
      </Card>

      {/* User Detail Drawer */}
      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name || ''}
        subtitle={selected?.email}
        width="max-w-2xl"
      >
        {selected && (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center text-white text-xl font-semibold shadow-lg shadow-blue-600/20">
                {selected.name.split(' ').map(n => n[0]).join('')}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-semibold text-slate-100">{selected.name}</h3>
                  <StatusBadge status={selected.status} />
                </div>
                <p className="text-sm text-slate-500 mt-0.5">{selected.email}</p>
                <p className="text-xs text-slate-600 mt-0.5">CyberSIO ID: {selected.id}</p>
              </div>
            </div>

            <div className="flex gap-2">
              <Button size="sm" variant="outline" icon={<UserIcon size={14} />} onClick={() => setShowManageAccess(true)}>Manage Access</Button>
              <Button size="sm" variant="ghost" onClick={() => store.toggleUserStatus(selected.id)}>
                {selected.status === 'active' ? 'Disable User' : 'Enable User'}
              </Button>
            </div>

            {/* Identity */}
            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Identity</h4>
              <DetailGrid cols={2}>
                <DetailField label="Identity Source" value={<Badge variant="neutral" size="xs">{selected.identitySource}</Badge>} />
                <DetailField label="External ID" value={selected.externalId} mono />
                <DetailField label="CyberSIO User ID" value={selected.id} mono />
                <DetailField label="Tenant" value={selected.tenant} />
              </DetailGrid>
            </div>

            {/* Groups */}
            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Groups</h4>
              <div className="flex flex-wrap gap-2">
                {selected.groups.map(g => <Badge key={g} variant="info">{g}</Badge>)}
              </div>
            </div>

            {/* Profile */}
            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Profile</h4>
              <div className="rounded-lg border border-slate-800 p-4">
                <div className="flex items-center gap-2 mb-3">
                  <IdCard size={14} className="text-blue-400" />
                  <span className="text-sm font-medium text-slate-200">{selected.profile}</span>
                </div>
                <DetailGrid cols={3}>
                  <DetailField label="Department" value={selected.department} />
                  <DetailField label="Location" value={selected.location} />
                  <DetailField label="Employee Type" value={selected.employeeType} />
                </DetailGrid>
              </div>
            </div>

            {/* Roles */}
            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Roles</h4>
              <div className="flex flex-wrap gap-2">
                {selected.roles.map(r => <Badge key={r} variant="primary" size="sm"><Shield size={11} className="mr-1" />{r}</Badge>)}
              </div>
            </div>

            {/* Effective Permissions */}
            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Effective Permissions</h4>
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 space-y-1">
                {selected.effectivePermissions.map(p => (
                  <div key={p} className="flex items-center gap-2 py-1">
                    <Key size={12} className="text-cyan-500" />
                    <span className="text-xs font-mono text-slate-300">{p}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Manage Access Modal */}
      <Modal
        open={showManageAccess}
        onClose={() => setShowManageAccess(false)}
        title={`Manage Access — ${selected?.name}`}
        subtitle="Assign or revoke roles for this user"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowManageAccess(false)}>Cancel</Button>
            <Button onClick={() => setShowManageAccess(false)}>Save Changes</Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-4">
            <div>
              <label className="text-xs font-medium text-slate-400 mb-2 block">Assigned Roles</label>
              <div className="space-y-2">
                {store.roles.map(r => {
                  const assigned = selected.roles.includes(r.name);
                  return (
                    <label key={r.id} className="flex items-center gap-3 p-3 rounded-lg border border-slate-800 hover:bg-slate-800/30 cursor-pointer transition-colors">
                      <input type="checkbox" defaultChecked={assigned} className="w-4 h-4 rounded border-slate-600 bg-slate-800 text-blue-600 focus:ring-blue-500" />
                      <div className="flex-1">
                        <div className="text-sm font-medium text-slate-200">{r.name}</div>
                        <div className="text-xs text-slate-500">{r.description}</div>
                      </div>
                      <Badge variant="neutral" size="xs">{r.permissions.length} perms</Badge>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Create User Modal */}
      <CreateUserModal open={showCreate} onClose={() => setShowCreate(false)} />
    </div>
  );
}

function CreateUserModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const store = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [tenant, setTenant] = useState(tenants[0]);
  const [source, setSource] = useState('Local DB');
  const [department, setDepartment] = useState('');
  const [location, setLocation] = useState('');

  const handleSubmit = () => {
    if (!name || !email) return;
    const id = `USR-${String(store.users.length + 1).padStart(3, '0')}`;
    store.addUser({
      id, name, email, identitySource: source as User['identitySource'], externalId: email.split('@')[0],
      tenant, groups: [], profile: '', roles: [], status: 'active',
      department, location, employeeType: 'Internal', lastActivity: '2026-09-17 11:00',
      effectivePermissions: [],
    });
    onClose();
    setName(''); setEmail(''); setDepartment(''); setLocation('');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create User"
      subtitle="Add a new CyberSIO user identity"
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSubmit}>Create User</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Input label="Full Name *" value={name} onChange={e => setName(e.target.value)} placeholder="John Smith" />
          <Input label="Email *" value={email} onChange={e => setEmail(e.target.value)} placeholder="john@company.com" icon={<Mail size={14} />} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Select label="Tenant" value={tenant} onChange={e => setTenant(e.target.value)}>
            {tenants.map(t => <option key={t}>{t}</option>)}
          </Select>
          <Select label="Identity Source" value={source} onChange={e => setSource(e.target.value)}>
            <option>AD/LDAP</option>
            <option>Local DB</option>
            <option>OIDC</option>
            <option>SAML</option>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input label="Department" value={department} onChange={e => setDepartment(e.target.value)} placeholder="Security" icon={<Building2 size={14} />} />
          <Input label="Location" value={location} onChange={e => setLocation(e.target.value)} placeholder="Delhi" icon={<MapPin size={14} />} />
        </div>
      </div>
    </Modal>
  );
}
