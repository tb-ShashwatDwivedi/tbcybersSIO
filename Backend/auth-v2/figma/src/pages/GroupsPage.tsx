import { useState, useMemo } from 'react';
import { Plus, Users as UsersIcon, Shield, MoreHorizontal } from 'lucide-react';
import { useStore } from '../store/StoreContext';
import { PageHeader, EmptyState } from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import { Badge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { SearchInput, Input } from '../components/ui/Form';
import { DataTable, type Column } from '../components/ui/DataTable';
import { Drawer, DetailField, DetailGrid } from '../components/ui/Drawer';
import { Modal } from '../components/ui/Modal';
import { Tabs } from '../components/ui/Tabs';
import type { Group } from '../types';

export function GroupsPage() {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Group | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [showAssignRole, setShowAssignRole] = useState(false);

  const filtered = useMemo(() => store.groups.filter(g =>
    !search || g.name.toLowerCase().includes(search.toLowerCase())
  ), [store.groups, search]);

  const columns: Column<Group>[] = [
    {
      key: 'name', header: 'Group Name',
      render: g => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center">
            <UsersIcon size={15} className="text-slate-400" />
          </div>
          <div>
            <div className="text-sm font-medium text-slate-200">{g.name}</div>
            <div className="text-xs text-slate-500">{g.description}</div>
          </div>
        </div>
      ),
    },
    { key: 'members', header: 'Members', render: g => <span className="text-sm text-slate-300">{g.members.length}</span> },
    { key: 'roles', header: 'Assigned Roles', render: g => <div className="flex flex-wrap gap-1">{g.roles.map(r => <Badge key={r} variant="primary" size="xs">{r}</Badge>)}</div> },
    { key: 'source', header: 'Source', render: g => <Badge variant="neutral" size="xs">{g.source}</Badge> },
    { key: 'status', header: 'Status', render: g => <StatusBadge status={g.status} /> },
    { key: 'actions', header: '', render: () => <MoreHorizontal size={16} className="text-slate-600 hover:text-slate-400" /> },
  ];

  return (
    <div>
      <PageHeader
        title="Groups"
        subtitle="Manage user groups that map to roles through profiles and attributes"
        actions={<Button icon={<Plus size={16} />} onClick={() => setShowCreate(true)}>Create Group</Button>}
        filters={<SearchInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Search groups..." />}
      />

      <Card padding={false}>
        {filtered.length === 0 ? (
          <EmptyState title="No groups found" />
        ) : (
          <DataTable columns={columns} rows={filtered} onRowClick={setSelected} />
        )}
      </Card>

      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name || ''}
        subtitle={selected?.description}
        width="max-w-2xl"
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <StatusBadge status={selected.status} />
              <Badge variant="neutral" size="xs">{selected.source}</Badge>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" icon={<Plus size={14} />} onClick={() => setShowAddMember(true)}>Add Member</Button>
              <Button size="sm" variant="outline" icon={<Shield size={14} />} onClick={() => setShowAssignRole(true)}>Assign Role</Button>
            </div>

            <Tabs
              tabs={[
                {
                  label: 'Members', count: selected.members.length,
                  content: (
                    <div className="space-y-2">
                      {selected.members.map(m => (
                        <div key={m} className="flex items-center gap-3 p-3 rounded-lg border border-slate-800 hover:bg-slate-800/30 transition-colors">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center text-white text-xs font-semibold">
                            {m.split(' ').map(n => n[0]).join('')}
                          </div>
                          <span className="text-sm text-slate-200">{m}</span>
                        </div>
                      ))}
                    </div>
                  ),
                },
                {
                  label: 'Roles', count: selected.roles.length,
                  content: (
                    <div className="space-y-2">
                      {selected.roles.map(r => (
                        <div key={r} className="flex items-center gap-3 p-3 rounded-lg border border-slate-800">
                          <Shield size={16} className="text-blue-400" />
                          <span className="text-sm text-slate-200 font-medium">{r}</span>
                        </div>
                      ))}
                    </div>
                  ),
                },
                {
                  label: 'Attributes', count: selected.attributes.length,
                  content: (
                    <DetailGrid cols={2}>
                      {selected.attributes.map(a => <DetailField key={a.key} label={a.key} value={a.value} />)}
                    </DetailGrid>
                  ),
                },
              ]}
            />
          </div>
        )}
      </Drawer>

      {/* Add Member Modal */}
      <Modal
        open={showAddMember}
        onClose={() => setShowAddMember(false)}
        title="Add Member"
        subtitle={`Add a user to ${selected?.name}`}
        footer={<><Button variant="ghost" onClick={() => setShowAddMember(false)}>Cancel</Button><Button onClick={() => setShowAddMember(false)}>Add</Button></>}
      >
        <Input label="User Name" placeholder="Search for a user..." />
      </Modal>

      {/* Assign Role Modal */}
      <Modal
        open={showAssignRole}
        onClose={() => setShowAssignRole(false)}
        title="Assign Role"
        subtitle={`Assign a role to ${selected?.name}`}
        footer={<><Button variant="ghost" onClick={() => setShowAssignRole(false)}>Cancel</Button><Button onClick={() => setShowAssignRole(false)}>Assign</Button></>}
      >
        <div className="space-y-2">
          {store.roles.map(r => (
            <label key={r.id} className="flex items-center gap-3 p-3 rounded-lg border border-slate-800 hover:bg-slate-800/30 cursor-pointer">
              <input type="checkbox" className="w-4 h-4 rounded border-slate-600 bg-slate-800 text-blue-600" />
              <div className="flex-1">
                <div className="text-sm font-medium text-slate-200">{r.name}</div>
                <div className="text-xs text-slate-500">{r.description}</div>
              </div>
            </label>
          ))}
        </div>
      </Modal>

      {/* Create Group Modal */}
      <CreateGroupModal open={showCreate} onClose={() => setShowCreate(false)} />
    </div>
  );
}

function CreateGroupModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const store = useStore();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const handleSubmit = () => {
    if (!name) return;
    store.addGroup({
      id: `g${store.groups.length + 1}`, name, description,
      members: [], roles: [], source: 'Local DB', status: 'active', attributes: [],
    });
    onClose();
    setName(''); setDescription('');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Group"
      size="md"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={handleSubmit}>Create Group</Button></>}
    >
      <div className="space-y-4">
        <Input label="Group Name *" value={name} onChange={e => setName(e.target.value)} placeholder="SOC-Analysts" />
        <Input label="Description" value={description} onChange={e => setDescription(e.target.value)} placeholder="Security Operations Center analysts" />
      </div>
    </Modal>
  );
}
