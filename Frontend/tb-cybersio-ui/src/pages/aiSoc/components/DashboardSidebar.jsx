import React from 'react';
import TopRiskEntities from './TopRiskEntities';
import LiveAlertFeed from './LiveAlertFeed';
import CategoryHealth from './CategoryHealth';

export default function DashboardSidebar({ entities, alerts, healthItems, onAlertClick }) {
  return (
    <aside className="space-y-3 w-full md:w-[300px] md:shrink-0 md:sticky md:top-3 md:self-start md:max-h-[calc(100vh-5rem)] md:overflow-y-auto">
      <TopRiskEntities entities={entities} />
      <LiveAlertFeed alerts={alerts} onAlertClick={onAlertClick} />
      <CategoryHealth items={healthItems} />
    </aside>
  );
}
