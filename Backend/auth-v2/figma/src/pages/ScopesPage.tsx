import { useState, useMemo } from 'react';
import { Plus, MoreHorizontal, Target, Server, Layers, Globe } from 'lucide-react';
import { useStore } from '../store/StoreContext';
import { PageHeader, EmptyState } from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import { Badge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { SearchInput, Select, Input } from '../components/ui/Form';
import { DataTable, type Column } from '../components/ui/DataTable';
import { Drawer, DetailField, DetailGrid } from '../components/ui/Drawer';
import { Modal } from '../components/ui/Modal';
import type { Scope } from '../types';
import { tenants, products } from '../data/seed';

const typeIcons: Record<string, React.ReactNode> = {
  'Tenant': <Globe size={14} className="text-blue-400" />,
  'Product': <Layers size={14} className="text-purple-400" />,
  'Asset/Object': <Server size={14} className="text-teal-400" />,
};

export function ScopesPage() {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [tenantFilter, setTenantFilter] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [selected, setSelected] = useState<Scope | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showAddAssets, setShowAddAssets] = useState(false);

  const filtered = useMemo(() => store.scopes.filter(s => {
    if (search && !s.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (tenantFilter && s.tenant !== tenantFilter) return false;
    if (productFilter && s.product !== productFilter) return false;
    if (typeFilter && s.type !== typeFilter) return false;
    return true;
  }), [store.scopes, search, tenantFilter, productFilter, typeFilter]);

  const columns: Column<Scope>[] = [
    {
      key: 'name', header: 'Scope Name',
      render: s => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center">
            <Target size={15} className="text-teal-400" />
          </div>
          <span className="text-sm font-medium text-slate-200">{s.name}</span>
        </div>
      ),
    },
    { key: 'type', header: 'Type', render: s => <div className="flex items-center gap-1.5">{typeIcons[s.type]}<span className="text-sm text-slate-300">{s.type}</span></div> },
    { key: 'tenant', header: 'Tenant', render: s => <span className="text-sm text-slate-400">{s.tenant}</span> },
    { key: 'product', header: 'Product', render: s => <Badge variant="info" size="xs">{s.product}</Badge> },
    { key: 'objects', header: 'Objects', render: s => <span className="text-sm text-slate-300">{s.objects.length === 1 ? s.objects[0] : `${s.objects.length} assets`}</span> },
    { key: 'status', header: 'Status', render: s => <StatusBadge status={s.status} /> },
    { key: 'actions', header: '', render: () => <MoreHorizontal size={16} className="text-slate-600 hover:text-slate-400" /> },
  ];

  return (
    <div>
      <PageHeader
        title="Scopes"
        subtitle="Restrict access to specific tenants, products, or assets. A permission does not grant access to every resource."
        actions={<Button icon={<Plus size={16} />} onClick={() => setShowCreate(true)}>Create Scope</Button>}
        filters={
          <>
            <SearchInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Search scopes..." />
            <Select value={tenantFilter} onChange={e => setTenantFilter(e.target.value)}>
              <option value="">All Tenants</option>
              {tenants.map(t => <option key={t}>{t}</option>)}
            </Select>
            <Select value={productFilter} onChange={e => setProductFilter(e.target.value)}>
              <option value="">All Products</option>
              {products.map(p => <option key={p}>{p}</option>)}
            </Select>
            <Select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
              <option value="">All Types</option>
              <option>Tenant</option>
              <option>Product</option>
              <option>Asset/Object</option>
            </Select>
          </>
        }
      />

      <Card padding={false}>
        {filtered.length === 0 ? (
          <EmptyState title="No scopes found" />
        ) : (
          <DataTable columns={columns} rows={filtered} onRowClick={setSelected} />
        )}
      </Card>

      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name || ''}
        subtitle="Scope Details"
        width="max-w-2xl"
      >
        {selected && (
          <div className="space-y-6">
            <div className="flex items-center gap-2">
              <StatusBadge status={selected.status} />
              <Badge variant="info" size="xs">{selected.type}</Badge>
            </div>

            <div className="flex gap-2">
              <Button size="sm" variant="outline" icon={<Plus size={14} />} onClick={() => setShowAddAssets(true)}>Add Assets</Button>
            </div>

            <DetailGrid cols={2}>
              <DetailField label="Scope Type" value={selected.type} />
              <DetailField label="Tenant" value={selected.tenant} />
              <DetailField label="Product" value={<Badge variant="info" size="xs">{selected.product}</Badge>} />
              <DetailField label="Status" value={<StatusBadge status={selected.status} />} />
            </DetailGrid>

            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Assets / Objects</h4>
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 space-y-1">
                {selected.objects.map(o => (
                  <div key={o} className="flex items-center gap-2 py-1.5">
                    <Server size={12} className="text-teal-500" />
                    <span className="text-sm font-mono text-slate-300">{o}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Assigned Roles</h4>
              <div className="flex flex-wrap gap-2">
                {selected.assignedRoles.map(r => <Badge key={r} variant="primary">{r}</Badge>)}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Add Assets Modal */}
      <Modal
        open={showAddAssets}
        onClose={() => setShowAddAssets(false)}
        title="Add Assets"
        subtitle={`Add assets to ${selected?.name}`}
        footer={<><Button variant="ghost" onClick={() => setShowAddAssets(false)}>Cancel</Button><Button onClick={() => setShowAddAssets(false)}>Add Assets</Button></>}
      >
        <Input label="Asset Name" placeholder="Server-006" />
      </Modal>

      {/* Create Scope Modal */}
      <CreateScopeModal open={showCreate} onClose={() => setShowCreate(false)} />
    </div>
  );
}

function CreateScopeModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const store = useStore();
  const [name, setName] = useState('');
  const [type, setType] = useState('Asset/Object');
  const [tenant, setTenant] = useState(tenants[0]);
  const [product, setProduct] = useState(products[0]);

  const handleSubmit = () => {
    if (!name) return;
    store.addScope({
      id: `s${store.scopes.length + 1}`, name, type: type as Scope['type'],
      tenant, product, objects: [], assignedRoles: [], status: 'active',
    });
    onClose();
    setName('');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Scope"
      size="md"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={handleSubmit}>Create Scope</Button></>}
    >
      <div className="space-y-4">
        <Input label="Scope Name *" value={name} onChange={e => setName(e.target.value)} placeholder="SOC-East" />
        <Select label="Scope Type" value={type} onChange={e => setType(e.target.value)}>
          <option>Tenant</option>
          <option>Product</option>
          <option>Asset/Object</option>
        </Select>
        <Select label="Tenant" value={tenant} onChange={e => setTenant(e.target.value)}>
          {tenants.map(t => <option key={t}>{t}</option>)}
        </Select>
        <Select label="Product" value={product} onChange={e => setProduct(e.target.value)}>
          {products.map(p => <option key={p}>{p}</option>)}
        </Select>
      </div>
    </Modal>
  );
}
