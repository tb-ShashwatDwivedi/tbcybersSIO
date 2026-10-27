import { useState, useMemo } from 'react';
import { useStore } from '@/store/StoreContext';
import { PageHeader, EmptyState } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { SearchInput, Select } from '@/components/ui/Form';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Drawer, DetailField, DetailGrid } from '@/components/ui/Drawer';
import { IconBadge } from '@/components/ui/Icons';
import type { AuditEntry } from '@/types';

export function AuditPage() {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [selected, setSelected] = useState<AuditEntry | null>(null);

  const actors = useMemo(() => [...new Set(store.auditEntries.map(a => a.actor))], [store.auditEntries]);

  const filtered = useMemo(() => store.auditEntries.filter(a => {
    if (search && !a.details.toLowerCase().includes(search.toLowerCase()) && !a.target.toLowerCase().includes(search.toLowerCase())) return false;
    if (severityFilter && a.severity !== severityFilter) return false;
    if (actorFilter && a.actor !== actorFilter) return false;
    return true;
  }), [store.auditEntries, search, severityFilter, actorFilter]);

  const severityBadge = (sev: string) => {
    if (sev === 'critical') return <Badge variant="error" size="xs">Critical</Badge>;
    if (sev === 'warning') return <Badge variant="warning" size="xs">Warning</Badge>;
    return <Badge variant="info" size="xs">Info</Badge>;
  };

  const columns: Column<AuditEntry>[] = [
    { key: 'timestamp', header: 'Timestamp', render: a => <span className="text-xs font-mono text-slate-500">{a.timestamp}</span> },
    {
      key: 'severity', header: 'Severity',
      render: a => (
        <div className="flex items-center gap-2">
          <IconBadge type={a.severity as 'info' | 'warning' | 'critical'} size={24} />
          {severityBadge(a.severity)}
        </div>
      ),
    },
    { key: 'actor', header: 'Actor', render: a => <span className="text-sm text-slate-200">{a.actor}</span> },
    { key: 'action', header: 'Action', render: a => <Badge variant="neutral" size="xs">{a.action}</Badge> },
    { key: 'target', header: 'Target', render: a => <span className="text-xs font-mono text-slate-400">{a.target}</span> },
    { key: 'tenant', header: 'Tenant', render: a => <span className="text-xs text-slate-500">{a.tenant}</span> },
    { key: 'details', header: 'Details', render: a => <span className="text-xs text-slate-500 truncate max-w-xs block">{a.details}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Authorization Audit"
        subtitle="Immutable record of administrative actions, policy changes, and access events"
        filters={
          <>
            <SearchInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Search audit entries..." />
            <Select value={severityFilter} onChange={e => setSeverityFilter(e.target.value)}>
              <option value="">All Severity</option>
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="critical">Critical</option>
            </Select>
            <Select value={actorFilter} onChange={e => setActorFilter(e.target.value)}>
              <option value="">All Actors</option>
              {actors.map(a => <option key={a}>{a}</option>)}
            </Select>
          </>
        }
      />

      <Card padding={false}>
        {filtered.length === 0 ? (
          <EmptyState title="No audit entries found" />
        ) : (
          <DataTable columns={columns} rows={filtered} onRowClick={setSelected} />
        )}
      </Card>

      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title="Audit Entry"
        subtitle={selected?.timestamp}
        width="max-w-xl"
      >
        {selected && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <IconBadge type={selected.severity as 'info' | 'warning' | 'critical'} size={36} />
              <div>
                <div className="text-sm font-semibold text-slate-200">{selected.action}</div>
                <div className="text-xs text-slate-500">{selected.timestamp}</div>
              </div>
            </div>

            <DetailGrid cols={2}>
              <DetailField label="Timestamp" value={selected.timestamp} mono />
              <DetailField label="Actor" value={selected.actor} />
              <DetailField label="Action" value={<Badge variant="neutral" size="xs">{selected.action}</Badge>} />
              <DetailField label="Target" value={selected.target} mono />
              <DetailField label="Tenant" value={selected.tenant} />
              <DetailField label="Severity" value={severityBadge(selected.severity)} />
            </DetailGrid>

            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Details</h4>
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3">
                <p className="text-sm text-slate-300">{selected.details}</p>
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
