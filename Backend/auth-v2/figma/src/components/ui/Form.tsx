import { type ReactNode, type SelectHTMLAttributes, type InputHTMLAttributes } from 'react';
import { ChevronDown, Search } from 'lucide-react';

export function Select({
  label,
  children,
  ...props
}: { label?: string; children: ReactNode } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-xs font-medium text-slate-400">{label}</label>}
      <div className="relative">
        <select
          className="w-full appearance-none rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-sm text-slate-200 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/50 transition-colors cursor-pointer pr-9"
          {...props}
        >
          {children}
        </select>
        <ChevronDown size={16} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
      </div>
    </div>
  );
}

export function Input({
  label,
  icon,
  ...props
}: { label?: string; icon?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-xs font-medium text-slate-400">{label}</label>}
      <div className="relative">
        {icon && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">{icon}</span>}
        <input
          className={`w-full rounded-lg border border-slate-700 bg-slate-800/80 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/50 transition-colors ${icon ? 'pl-9 pr-3' : 'px-3'}`}
          {...props}
        />
      </div>
    </div>
  );
}

export function SearchInput({ placeholder = 'Search...', ...props }: { placeholder?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="relative">
      <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
      <input
        className="w-full rounded-lg border border-slate-700 bg-slate-800/80 py-2 pl-9 pr-3 text-sm text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/50 transition-colors"
        placeholder={placeholder}
        {...props}
      />
    </div>
  );
}

export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: () => void; label?: string }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer select-none group">
      <div
        className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${
          checked ? 'bg-blue-600 border-blue-600' : 'border-slate-600 group-hover:border-slate-500'
        }`}
        onClick={(e) => { e.stopPropagation(); onChange(); }}
      >
        {checked && (
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
            <path d="M2 5L4 7L8 3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      {label && <span className="text-sm text-slate-300">{label}</span>}
    </label>
  );
}
