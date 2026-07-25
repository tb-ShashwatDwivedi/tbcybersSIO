import React from 'react';
import IncidentAgingPanel from './IncidentAgingPanel';
import IncidentStatusPanel from './IncidentStatusPanel';
import IncidentSeverityPanel from './IncidentSeverityPanel';

export default function DashboardSidebar({
  incidentAging,
  incidentByStatus,
  incidentBySeverity,
  metricsLoading,
}) {
  return (
    <aside className="space-y-3 w-full md:w-[300px] md:shrink-0 md:sticky md:top-3 md:self-start md:max-h-[calc(100vh-5rem)] md:overflow-y-auto">
      <IncidentAgingPanel aging={incidentAging} loading={metricsLoading} />
      <IncidentStatusPanel status={incidentByStatus} loading={metricsLoading} />
      <IncidentSeverityPanel severity={incidentBySeverity} loading={metricsLoading} />
    </aside>
  );
}
