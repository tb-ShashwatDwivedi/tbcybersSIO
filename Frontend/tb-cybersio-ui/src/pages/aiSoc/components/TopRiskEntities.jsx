import React from 'react';
import { AlertTriangle, Network, Server, Shield, User } from 'lucide-react';
import { iconWell, progressTrack, sidebarPanel } from './themeClasses';

const ICONS = {
  user: User,
  shield: Shield,
  network: Network,
  server: Server,
  warning: AlertTriangle,
};

function scoreBarColor(score) {
  if (score >= 85) return 'bg-rose-500';
  if (score >= 70) return 'bg-orange-500';
  return 'bg-emerald-500';
}

export default function TopRiskEntities({ entities }) {
  return (
    <div className={sidebarPanel}>
      <h3 className="text-xs font-semibold theme-text-primary">Top Risk Entities</h3>
      <p className="text-[10px] theme-text-secondary mb-3">Risk Score / 100</p>
      <ul className="space-y-3">
        {entities.map((entity) => {
          const Icon = ICONS[entity.icon] || User;
          return (
            <li key={entity.id} className="flex items-center gap-2.5">
              <div className={`p-1.5 rounded-md shrink-0 ${iconWell}`}>
                <Icon className="h-3.5 w-3.5 theme-text-secondary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-medium theme-text-primary truncate">{entity.name}</p>
                <p className="text-[10px] theme-text-secondary">{entity.type}</p>
                <div className={`mt-1.5 h-1 rounded-full overflow-hidden ${progressTrack}`}>
                  <div
                    className={`h-full rounded-full ${scoreBarColor(entity.score)}`}
                    style={{ width: `${entity.score}%` }}
                  />
                </div>
              </div>
              <span className="text-sm font-semibold theme-text-primary tabular-nums shrink-0">
                {entity.score}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
