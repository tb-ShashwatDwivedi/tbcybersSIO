import { useState, useMemo } from 'react';
import { useStore } from '../store/StoreContext';
import { PageHeader, EmptyState } from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import { Badge, DecisionBadge } from '../components/ui/Badge';
import { SearchInput, Select } from '../components/ui/Form';
import { DataTable, type Column } from '../components/ui/DataTable';
import { Drawer, DetailField, DetailGrid } from '../components/ui/Drawer';
import type { AuthLog } from '../types';
import { tenants, products } from '../data/seed';

export function LogsPage() {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [decisionFilter, setDecisionFilter] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [tenantFilter, setTenantFilter] = useState('');
  const [selected, setSelected] = useState<AuthLog | null>(null);

  const filtered = useMemo(() => store.authLogs.filter(l => {
    if (search && !l.user.toLowerCase().includes(search.toLowerCase()) && !l.resource.toLowerCase().includes(search.toLowerCase())) return false;
    if (decisionFilter && l.decision !== decisionFilter) return false;
    if (productFilter && l.product !== productFilter) return false;
    if (tenantFilter && l.tenant !== tenantFilter) return false;
    return true;
  }), [store.authLogs, search, decisionFilter, productFilter, tenantFilter]);

  const columns: Column<AuthLog>[] = [
    { key: 'timestamp', header: 'Time', render: l => <span className="text-xs font-mono text-slate-500">{l.timestamp.split(' ')[1]}</span> },
    { key: 'user', header: 'User', render: l => <span className="text-sm text-slate-200">{l.user}</span> },
    { key: 'tenant', header: 'Tenant', render: l => <span className="text-xs text-slate-500">{l.tenant}</span> },
    { key: 'product', header: 'Product', render: l => <Badge variant="info" size="xs">{l.product}</Badge> },
    { key: 'resource', header: 'Resource', render: l => <span className="text-xs text-slate-300">{l.resource}</span> },
    { key: 'action', header: 'Action', render: l => <Badge variant="neutral" size="xs">{l.action}</Badge> },
    { key: 'decision', header: 'Decision', render: l => <DecisionBadge decision={l.decision} /> },
    { key: 'requestId', header: 'Request ID', render: l => <span className="text-xs font-mono text-slate-600">{l.requestId}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Authorization Logs"
        subtitle="Complete record of authorization decisions with Who, What, and When context"
        filters={
          <>
            <SearchInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Search user/resource..." />
            <Select value={decisionFilter} onChange={e => setDecisionFilter(e.target.value)}>
              <option value="">All Decisions</option>
              <option>ALLOW</option>
              <option>DENY</option>
              <option>REQUIRE MFA</option>
              <option>REQUIRE APPROVAL</option>
            </Select>
            <Select value={productFilter} onChange={e => setProductFilter(e.target.value)}>
              <option value="">All Products</option>
              {products.map(p => <option key={p}>{p}</option>)}
            </Select>
            <Select value={tenantFilter} onChange={e => setTenantFilter(e.target.value)}>
              <option value="">All Tenants</option>
              {tenants.map(t => <option key={t}>{t}</option>)}
            </Select>
          </>
        }
      />

      <Card padding={false}>
        {filtered.length === 0 ? (
          <EmptyState title="No authorization logs found" />
        ) : (
          <DataTable columns={columns} rows={filtered} onRowClick={setSelected} />
        )}
      </Card>

      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title="Authorization Event"
        subtitle={selected?.requestId}
        width="max-w-xl"
      >
        {selected && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <DecisionBadge decision={selected.decision} />
              <span className="text-xs text-slate-500 font-mono">{selected.timestamp}</span>
            </div>

            <DetailGrid cols={2}>
              <DetailField label="Request ID" value={selected.requestId} mono />
              <DetailField label="Timestamp" value={selected.timestamp} mono />
              <DetailField label="User" value={selected.user} />
              <DetailField label="Tenant" value={selected.tenant} />
              <DetailField label="Product" value={<Badge variant="info" size="xs">{selected.product}</Badge>} />
              <DetailField label="Resource" value={selected.resource} />
              <DetailField label="Action" value={<Badge variant="neutral" size="xs">{selected.action}</Badge>} />
              <DetailField label="Role" value={<Badge variant="primary" size="xs">{selected.role}</Badge>} />
              <DetailField label="Permission" value={selected.permission} mono />
              <DetailField label="Scope" value={selected.scope} />
              <DetailField label="Policy" value={selected.policy} />
              <DetailField label="Decision" value={<DecisionBadge decision={selected.decision} />} />
            </DetailGrid>

            {selected.conditions.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">ABAC Conditions</h4>
                <div className="space-y-1">
                  {selected.conditions.map((c, i) => (
                    <div key={i} className="flex items-center gap-2 p-2 rounded-lg border border-slate-800">
                      <span className="text-xs font-mono text-slate-300">{c}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
