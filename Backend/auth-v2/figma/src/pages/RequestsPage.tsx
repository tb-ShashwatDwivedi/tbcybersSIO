import { useState, useMemo } from 'react';
import { Check, X, Clock, MoreHorizontal } from 'lucide-react';
import { useStore } from '../store/StoreContext';
import { PageHeader, EmptyState } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SearchInput, Select } from '@/components/ui/Form';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Drawer, DetailField, DetailGrid } from '@/components/ui/Drawer';
import type { AccessRequest } from '@/types';

export function RequestsPage() {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState<AccessRequest | null>(null);

  const filtered = useMemo(() => store.accessRequests.filter(r => {
    if (search && !r.requester.toLowerCase().includes(search.toLowerCase()) && !r.resource.toLowerCase().includes(search.toLowerCase())) return false;
    if (statusFilter && r.status !== statusFilter) return false;
    return true;
  }), [store.accessRequests, search, statusFilter]);

  const statusBadge = (status: string) => {
    if (status === 'pending') return <Badge variant="warning" dot>Pending</Badge>;
    if (status === 'approved') return <Badge variant="success" dot>Approved</Badge>;
    return <Badge variant="error" dot>Rejected</Badge>;
  };

  const columns: Column<AccessRequest>[] = [
    { key: 'requester', header: 'Requester', render: r => <span className="text-sm text-slate-200">{r.requester}</span> },
    { key: 'resource', header: 'Resource', render: r => <span className="text-xs font-mono text-slate-300">{r.resource}</span> },
    { key: 'action', header: 'Action', render: r => <Badge variant="neutral" size="xs">{r.action}</Badge> },
    { key: 'reason', header: 'Reason', render: r => <span className="text-xs text-slate-500 truncate max-w-xs block">{r.reason}</span> },
    { key: 'approver', header: 'Approver', render: r => <span className="text-xs text-slate-400">{r.approver}</span> },
    { key: 'submittedAt', header: 'Submitted', render: r => <span className="text-xs font-mono text-slate-500">{r.submittedAt}</span> },
    { key: 'status', header: 'Status', render: r => statusBadge(r.status) },
    {
      key: 'actions', header: '',
      render: r => r.status === 'pending' ? (
        <div className="flex items-center gap-1">
          <button onClick={(e) => { e.stopPropagation(); store.resolveAccessRequest(r.id, 'approved'); }} className="p-1.5 rounded-lg text-green-400 hover:bg-green-500/10 transition-colors" title="Approve">
            <Check size={15} />
          </button>
          <button onClick={(e) => { e.stopPropagation(); store.resolveAccessRequest(r.id, 'rejected'); }} className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/10 transition-colors" title="Reject">
            <X size={15} />
          </button>
        </div>
      ) : <MoreHorizontal size={16} className="text-slate-600" />,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Access Requests"
        subtitle="Approval requests triggered by authorization policies requiring additional controls"
        filters={
          <>
            <SearchInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Search requests..." />
            <Select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="">All Status</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </Select>
          </>
        }
      />

      <Card padding={false}>
        {filtered.length === 0 ? (
          <EmptyState title="No access requests" message="Access requests appear here when policies require approval." />
        ) : (
          <DataTable columns={columns} rows={filtered} onRowClick={setSelected} />
        )}
      </Card>

      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title="Access Request"
        subtitle={selected?.requestId}
        width="max-w-xl"
      >
        {selected && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              {statusBadge(selected.status)}
              <span className="text-xs text-slate-500 font-mono">{selected.submittedAt}</span>
            </div>

            <DetailGrid cols={2}>
              <DetailField label="Requester" value={selected.requester} />
              <DetailField label="Approver" value={selected.approver} />
              <DetailField label="Resource" value={selected.resource} mono />
              <DetailField label="Action" value={<Badge variant="neutral" size="xs">{selected.action}</Badge>} />
              <DetailField label="Submitted" value={selected.submittedAt} mono />
              <DetailField label="Status" value={statusBadge(selected.status)} />
            </DetailGrid>

            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Reason</h4>
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3">
                <p className="text-sm text-slate-300">{selected.reason}</p>
              </div>
            </div>

            {selected.status === 'pending' && (
              <div className="flex gap-2">
                <Button variant="primary" icon={<Check size={15} />} onClick={() => { store.resolveAccessRequest(selected.id, 'approved'); setSelected(null); }}>Approve Request</Button>
                <Button variant="danger" icon={<X size={15} />} onClick={() => { store.resolveAccessRequest(selected.id, 'rejected'); setSelected(null); }}>Reject Request</Button>
              </div>
            )}

            {selected.status === 'pending' && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-800/30 bg-amber-950/20 p-3">
                <Clock size={16} className="text-amber-400" />
                <span className="text-xs text-slate-400">This request is awaiting approval from {selected.approver}</span>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
