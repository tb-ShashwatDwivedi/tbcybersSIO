import { useState, useMemo } from 'react';
import { Plus, MoreHorizontal } from 'lucide-react';
import { useStore } from '../store/StoreContext';
import { PageHeader, EmptyState } from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import { Badge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { SearchInput, Input, Select } from '../components/ui/Form';
import { DataTable, type Column } from '../components/ui/DataTable';
import { Drawer, DetailField, DetailGrid } from '../components/ui/Drawer';
import { Modal } from '../components/ui/Modal';
import type { Profile } from '../types';

export function ProfilesPage() {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Profile | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const filtered = useMemo(() => store.profiles.filter(p =>
    !search || p.name.toLowerCase().includes(search.toLowerCase())
  ), [store.profiles, search]);

  const columns: Column<Profile>[] = [
    {
      key: 'name', header: 'Profile',
      render: p => (
        <div>
          <div className="text-sm font-medium text-slate-200">{p.name}</div>
          <div className="text-xs text-slate-500">{p.description}</div>
        </div>
      ),
    },
    { key: 'users', header: 'Users', render: p => <span className="text-sm text-slate-300">{p.users}</span> },
    { key: 'groups', header: 'Groups', render: p => <div className="flex flex-wrap gap-1">{p.groups.map(g => <Badge key={g} variant="info" size="xs">{g}</Badge>)}</div> },
    { key: 'attributes', header: 'Attributes', render: p => <span className="text-sm text-slate-400">{p.attributes.length}</span> },
    { key: 'status', header: 'Status', render: p => <StatusBadge status={p.status} /> },
    { key: 'actions', header: '', render: () => <MoreHorizontal size={16} className="text-slate-600 hover:text-slate-400" /> },
  ];

  return (
    <div>
      <PageHeader
        title="Profiles"
        subtitle="Authorization context that maps user attributes to roles and entitlements"
        actions={<Button icon={<Plus size={16} />} onClick={() => setShowCreate(true)}>Create Profile</Button>}
        filters={<SearchInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Search profiles..." />}
      />

      <Card padding={false}>
        {filtered.length === 0 ? (
          <EmptyState title="No profiles found" />
        ) : (
          <DataTable columns={columns} rows={filtered} onRowClick={setSelected} />
        )}
      </Card>

      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name || ''}
        subtitle={selected?.description}
      >
        {selected && (
          <div className="space-y-6">
            <div className="flex items-center gap-2">
              <StatusBadge status={selected.status} />
              <Badge variant="neutral" size="xs">{selected.users} users</Badge>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Attributes</h4>
              <DetailGrid cols={2}>
                {selected.attributes.map(a => <DetailField key={a.key} label={a.key} value={a.value} />)}
              </DetailGrid>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Associated Groups</h4>
              <div className="flex flex-wrap gap-2">
                {selected.groups.map(g => <Badge key={g} variant="info">{g}</Badge>)}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Associated Roles</h4>
              <div className="flex flex-wrap gap-2">
                {selected.roles.map(r => <Badge key={r} variant="primary">{r}</Badge>)}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      <CreateProfileModal open={showCreate} onClose={() => setShowCreate(false)} />
    </div>
  );
}

function CreateProfileModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const store = useStore();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [department, setDepartment] = useState('Security');
  const [location, setLocation] = useState('');
  const [employeeType, setEmployeeType] = useState('Internal');
  const [riskLevel, setRiskLevel] = useState('Medium');

  const handleSubmit = () => {
    if (!name) return;
    store.addProfile({
      id: `pr${store.profiles.length + 1}`, name, description, users: 0,
      groups: [], attributes: [
        { key: 'Department', value: department },
        { key: 'Location', value: location },
        { key: 'Employee Type', value: employeeType },
        { key: 'Risk Level', value: riskLevel },
      ],
      roles: [], status: 'active',
    });
    onClose();
    setName(''); setDescription(''); setLocation('');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Profile"
      subtitle="Define authorization attributes and context for users"
      size="lg"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={handleSubmit}>Create Profile</Button></>}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Input label="Profile Name *" value={name} onChange={e => setName(e.target.value)} placeholder="SOC Profile" />
          <Input label="Description" value={description} onChange={e => setDescription(e.target.value)} placeholder="Security operations profile" />
        </div>

        <div>
          <label className="text-xs font-medium text-slate-400 mb-2 block">Attributes</label>
          <div className="grid grid-cols-2 gap-3 p-4 rounded-lg border border-slate-800 space-y-3">
            <Select label="Department" value={department} onChange={e => setDepartment(e.target.value)}>
              <option>Security</option><option>IT</option><option>Compliance</option><option>Network</option>
            </Select>
            <Input label="Location" value={location} onChange={e => setLocation(e.target.value)} placeholder="Delhi" />
            <Select label="Employee Type" value={employeeType} onChange={e => setEmployeeType(e.target.value)}>
              <option>Internal</option><option>Contractor</option><option>External</option>
            </Select>
            <Select label="Risk Level" value={riskLevel} onChange={e => setRiskLevel(e.target.value)}>
              <option>Low</option><option>Medium</option><option>High</option>
            </Select>
          </div>
        </div>

        <div>
          <label className="text-xs font-medium text-slate-400 mb-2 block">Associated Groups</label>
          <div className="flex flex-wrap gap-2">
            {store.groups.map(g => (
              <label key={g.id} className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-800 hover:bg-slate-800/30 cursor-pointer">
                <input type="checkbox" className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-800 text-blue-600" />
                <span className="text-xs text-slate-300">{g.name}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className="text-xs font-medium text-slate-400 mb-2 block">Associated Roles</label>
          <div className="flex flex-wrap gap-2">
            {store.roles.map(r => (
              <label key={r.id} className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-800 hover:bg-slate-800/30 cursor-pointer">
                <input type="checkbox" className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-800 text-blue-600" />
                <span className="text-xs text-slate-300">{r.name}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
