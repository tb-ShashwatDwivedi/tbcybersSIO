import React from 'react';
import { progressTrack, sidebarPanel } from './themeClasses';

export default function CategoryHealth({ items }) {
  return (
    <div className={sidebarPanel}>
      <h3 className="text-xs font-semibold theme-text-primary mb-3">Category Health</h3>
      <ul className="space-y-3">
        {items.map((item) => (
          <li key={item.label}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] theme-text-secondary">{item.label}</span>
              <span className="text-[11px] font-medium theme-text-primary tabular-nums">
                {item.percentage}%
              </span>
            </div>
            <div className={`h-1.5 rounded-full overflow-hidden ${progressTrack}`}>
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${item.percentage}%`, backgroundColor: item.color }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
