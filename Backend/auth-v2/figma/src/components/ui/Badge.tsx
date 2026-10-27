import { type ReactNode } from 'react';

type BadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'primary';

const styles: Record<BadgeVariant, { bg: string; text: string; border: string; dot: string }> = {
  success: { bg: 'bg-green-500/10', text: 'text-green-400', border: 'border-green-500/20', dot: 'bg-green-400' },
  warning: { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/20', dot: 'bg-amber-400' },
  error: { bg: 'bg-red-500/10', text: 'text-red-400', border: 'border-red-500/20', dot: 'bg-red-400' },
  info: { bg: 'bg-blue-500/10', text: 'text-blue-400', border: 'border-blue-500/20', dot: 'bg-blue-400' },
  neutral: { bg: 'bg-slate-500/10', text: 'text-slate-400', border: 'border-slate-500/20', dot: 'bg-slate-400' },
  primary: { bg: 'bg-blue-500/15', text: 'text-blue-300', border: 'border-blue-500/30', dot: 'bg-blue-400' },
};

export function Badge({
  children,
  variant = 'neutral',
  dot = false,
  size = 'sm',
}: {
  children: ReactNode;
  variant?: BadgeVariant;
  dot?: boolean;
  size?: 'sm' | 'xs';
}) {
  const s = styles[variant];
  const pad = size === 'xs' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-xs';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md border ${s.bg} ${s.text} ${s.border} ${pad} font-medium whitespace-nowrap`}>
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />}
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const isOn = status === 'active' || status === 'on' || status === 'approved';
  const isOff = status === 'disabled' || status === 'off' || status === 'rejected';
  if (isOn) return <Badge variant="success" dot>Active</Badge>;
  if (isOff) return status === 'rejected' ? <Badge variant="error">Rejected</Badge> : status === 'off' ? <Badge variant="neutral" dot>Off</Badge> : <Badge variant="neutral" dot>Disabled</Badge>;
  if (status === 'pending') return <Badge variant="warning" dot>Pending</Badge>;
  return <Badge variant="neutral">{status}</Badge>;
}

export function DecisionBadge({ decision }: { decision: string }) {
  const map: Record<string, BadgeVariant> = {
    'ALLOW': 'success',
    'DENY': 'error',
    'REQUIRE MFA': 'warning',
    'REQUIRE APPROVAL': 'info',
  };
  return <Badge variant={map[decision] || 'neutral'} dot>{decision}</Badge>;
}
