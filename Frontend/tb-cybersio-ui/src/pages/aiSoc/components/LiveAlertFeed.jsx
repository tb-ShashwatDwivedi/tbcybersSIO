import React from 'react';
import { sidebarPanel } from './themeClasses';

export default function LiveAlertFeed({ alerts, onAlertClick }) {
  return (
    <div className={sidebarPanel}>
      <h3 className="text-xs font-semibold theme-text-primary mb-3">Live Alert Feed</h3>
      <ul className="space-y-2.5">
        {alerts.map((alert) => (
          <li key={alert.id}>
            <button
              type="button"
              onClick={() => onAlertClick?.(alert)}
              className="w-full text-left flex items-start gap-2 hover:theme-bg-tertiary rounded p-1 -mx-1 transition-colors"
            >
              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-orange-500 dark:bg-orange-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] theme-text-primary truncate">{alert.title}</p>
                <p className="text-[10px] theme-text-secondary">{alert.category}</p>
              </div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
