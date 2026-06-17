import React from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { inputField } from './themeClasses';

export default function DashboardHeader({ lastUpdated, onRefresh, search, onSearchChange }) {
  return (
    <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-base font-semibold leading-tight theme-text-primary">
          AI SOC Dashboard
        </h1>
        <p className="text-[10px] leading-tight theme-text-secondary mt-0.5">
          Astra AI · Real-time KPI Intelligence
        </p>
      </div>

      <div className="flex items-center gap-2 flex-wrap sm:ml-auto">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 theme-text-secondary pointer-events-none" />
          <input
            type="text"
            placeholder="Search KPIs..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className={`pl-8 pr-3 py-1.5 text-xs w-44 sm:w-52 ${inputField}`}
          />
        </div>
        <span className="text-[10px] theme-text-secondary whitespace-nowrap hidden sm:inline">
          Updated {lastUpdated}
        </span>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border theme-border-primary theme-text-primary theme-bg-primary hover:theme-bg-tertiary transition-colors"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>
    </header>
  );
}
