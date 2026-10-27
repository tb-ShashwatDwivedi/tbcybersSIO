import { useState, useMemo } from 'react';
import { Plus, MoreHorizontal, Key, Info } from 'lucide-react';
import { useStore } from '../store/StoreContext';
import { PageHeader, EmptyState } from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import { Badge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { SearchInput, Select, Input } from '../components/ui/Form';
import { DataTable, type Column } from '../components/ui/DataTable';
import { Modal } from '../components/ui/Modal';
import type { Permission } from '../types';
import { products, resources, actions } from '../data/seed';

export function PermissionsPage() {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [resourceFilter, setResourceFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const filtered = useMemo(() => store.permissions.filter(p => {
    if (search && !p.canonicalId.includes(search.toLowerCase()) && !p.description.toLowerCase().includes(search.toLowerCase())) return false;
    if (productFilter && p.product !== productFilter) return false;
    if (resourceFilter && p.resource !== resourceFilter) return false;
    if (actionFilter && p.action !== actionFilter) return false;
    return true;
  }), [store.permissions, search, productFilter, resourceFilter, actionFilter]);

  const columns: Column<Permission>[] = [
    {
      key: 'canonicalId', header: 'Permission ID',
      render: p => (
        <div className="flex items-center gap-2">
          <Key size={14} className="text-cyan-500" />
          <span className="text-sm font-mono text-cyan-400">{p.canonicalId}</span>
        </div>
      ),
    },
    { key: 'product', header: 'Product', render: p => <Badge variant="info" size="xs">{p.product}</Badge> },
    { key: 'resource', header: 'Resource', render: p => <span className="text-sm text-slate-300">{p.resource}</span> },
    { key: 'action', header: 'Action', render: p => <Badge variant="neutral" size="xs">{p.action}</Badge> },
    { key: 'description', header: 'Description', render: p => <span className="text-xs text-slate-500">{p.description}</span> },
    { key: 'status', header: 'Status', render: p => <StatusBadge status={p.status} /> },
    { key: 'actions', header: '', render: () => <MoreHorizontal size={16} className="text-slate-600 hover:text-slate-400" /> },
  ];

  return (
    <div>
      <PageHeader
        title="Permissions"
        subtitle="Atomic access units: Product + Resource + Action. A permission is the smallest grantable right."
        actions={<Button icon={<Plus size={16} />} onClick={() => setShowCreate(true)}>Create Permission</Button>}
        filters={
          <>
            <SearchInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Search permissions..." />
            <Select value={productFilter} onChange={e => setProductFilter(e.target.value)}>
              <option value="">All Products</option>
              {products.map(p => <option key={p}>{p}</option>)}
            </Select>
            <Select value={resourceFilter} onChange={e => setResourceFilter(e.target.value)}>
              <option value="">All Resources</option>
              {resources.map(r => <option key={r}>{r}</option>)}
            </Select>
            <Select value={actionFilter} onChange={e => setActionFilter(e.target.value)}>
              <option value="">All Actions</option>
              {actions.map(a => <option key={a}>{a}</option>)}
            </Select>
          </>
        }
      />

      <Card padding={false}>
        {filtered.length === 0 ? (
          <EmptyState title="No permissions found" />
        ) : (
          <DataTable columns={columns} rows={filtered} />
        )}
      </Card>

      <CreatePermissionModal open={showCreate} onClose={() => setShowCreate(false)} />
    </div>
  );
}

function CreatePermissionModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const store = useStore();
  const [product, setProduct] = useState(products[0]);
  const [resource, setResource] = useState(resources[0]);
  const [action, setAction] = useState(actions[0]);
  const [description, setDescription] = useState('');

  const canonicalId = `${product.toLowerCase()}.${resource.toLowerCase()}.${action.toLowerCase()}`;

  const handleSubmit = () => {
    store.addPermission({
      id: `p${store.permissions.length + 1}`,
      canonicalId, product, resource, action,
      description: description || `${action} ${resource} in ${product}`,
      status: 'active',
    });
    onClose();
    setDescription('');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Permission"
      subtitle="Define an atomic access permission"
      size="md"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={handleSubmit}>Create Permission</Button></>}
    >
      <div className="space-y-4">
        <Select label="Product *" value={product} onChange={e => setProduct(e.target.value)}>
          {products.map(p => <option key={p}>{p}</option>)}
        </Select>
        <Select label="Resource *" value={resource} onChange={e => setResource(e.target.value)}>
          {resources.map(r => <option key={r}>{r}</option>)}
        </Select>
        <Select label="Action *" value={action} onChange={e => setAction(e.target.value)}>
          {actions.map(a => <option key={a}>{a}</option>)}
        </Select>

        <div>
          <label className="text-xs font-medium text-slate-400 mb-1.5 block flex items-center gap-1.5">
            Canonical Permission ID
            <Info size={12} className="text-slate-600" />
          </label>
          <div className="rounded-lg border border-cyan-900/30 bg-cyan-950/20 px-3 py-2.5">
            <span className="text-sm font-mono text-cyan-400">{canonicalId}</span>
          </div>
        </div>

        <Input label="Description" value={description} onChange={e => setDescription(e.target.value)} placeholder={`${action} ${resource} in ${product}`} />
      </div>
    </Modal>
  );
}
