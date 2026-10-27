import { type ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, ShieldAlert } from 'lucide-react';

type IconType = typeof CheckCircle2;

const iconMap: Record<string, { icon: IconType; color: string; bg: string }> = {
  success: { icon: CheckCircle2, color: 'text-green-400', bg: 'bg-green-500/10' },
  warning: { icon: AlertTriangle, color: 'text-amber-400', bg: 'bg-amber-500/10' },
  error: { icon: XCircle, color: 'text-red-400', bg: 'bg-red-500/10' },
  info: { icon: Info, color: 'text-blue-400', bg: 'bg-blue-500/10' },
  critical: { icon: ShieldAlert, color: 'text-red-400', bg: 'bg-red-500/10' },
};

export function IconBadge({ type, size = 32 }: { type: keyof typeof iconMap; size?: number }) {
  const { icon: Icon, color, bg } = iconMap[type];
  return (
    <div className={`rounded-lg ${bg} ${color} flex items-center justify-center shrink-0`} style={{ width: size, height: size }}>
      <Icon size={size * 0.6} />
    </div>
  );
}

export function CheckRow({ label, status, detail }: { label: string; status: 'pass' | 'warn' | 'fail'; detail?: string }) {
  const config = {
    pass: { icon: CheckCircle2, color: 'text-green-400' },
    warn: { icon: AlertTriangle, color: 'text-amber-400' },
    fail: { icon: XCircle, color: 'text-red-400' },
  };
  const { icon: Icon, color } = config[status];
  return (
    <div className="flex items-center gap-3 py-2">
      <Icon size={18} className={color} />
      <div className="flex-1">
        <span className="text-sm text-slate-300">{label}</span>
        {detail && <span className="text-xs text-slate-500 ml-2">{detail}</span>}
      </div>
    </div>
  );
}

export function StatusIcon({ status }: { status: 'pass' | 'warn' | 'fail' }) {
  const config = {
    pass: { icon: CheckCircle2, color: 'text-green-400' },
    warn: { icon: AlertTriangle, color: 'text-amber-400' },
    fail: { icon: XCircle, color: 'text-red-400' },
  };
  const { icon: Icon, color } = config[status];
  return <Icon size={16} className={color} />;
}

export { type ReactNode };
