import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export const severityConfig = {
  critical: {
    label: 'CRITICAL',
    color: 'text-red-300',
    bg: 'bg-red-500/15',
    border: 'border-red-500/40',
    dot: 'bg-red-500'
  },
  high: {
    label: 'HIGH',
    color: 'text-orange-300',
    bg: 'bg-orange-500/15',
    border: 'border-orange-500/40',
    dot: 'bg-orange-500'
  },
  medium: {
    label: 'MEDIUM',
    color: 'text-yellow-300',
    bg: 'bg-yellow-500/15',
    border: 'border-yellow-500/40',
    dot: 'bg-yellow-500'
  },
  low: {
    label: 'LOW',
    color: 'text-blue-300',
    bg: 'bg-blue-500/15',
    border: 'border-blue-500/40',
    dot: 'bg-blue-500'
  }
};
export function SeverityBadge({
  severity,
  size = 'sm'
}) {
  const c = severityConfig[severity];
  const padding = size === 'xs' ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]';
  return /*#__PURE__*/_jsxs("span", {
    className: `inline-flex items-center gap-1 rounded font-bold tracking-wider border ${c.bg} ${c.color} ${c.border} ${padding}`,
    children: [/*#__PURE__*/_jsx("span", {
      className: `w-1.5 h-1.5 rounded-full ${c.dot}`
    }), c.label]
  });
}
export function StatusBadge({
  status
}) {
  if (status === 'active') {
    return /*#__PURE__*/_jsxs("span", {
      className: "inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-bold tracking-wider rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30",
      children: [/*#__PURE__*/_jsx("span", {
        className: "w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"
      }), "ACTIVE"]
    });
  }
  return /*#__PURE__*/_jsx("span", {
    className: "inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-bold tracking-wider rounded bg-slate-500/15 text-slate-400 border border-slate-500/30",
    children: "CLOSED"
  });
}
export function timeAgo(iso) {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const hours = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  if (hours >= 1) return `${hours}h ago`;
  if (mins >= 1) return `${mins}m ago`;
  if (secs < 15) return 'just now';
  return `${secs}s ago`;
}
export function formatIST(iso) {
  const d = new Date(iso);
  return d.toLocaleTimeString('en-IN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata'
  }) + ' IST';
}
export function formatClock(d) {
  const dateStr = d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
  const timeStr = d.toLocaleTimeString('en-IN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata'
  });
  return `${dateStr} ${timeStr}`;
}