import React, { useCallback, useMemo, useState } from 'react';
import DashboardHeader from './components/DashboardHeader';
import NavTabs from './components/NavTabs';
import SummaryCards from './components/SummaryCards';
import CategorySection from './components/CategorySection';
import DashboardSidebar from './components/DashboardSidebar';
import KpiDetailPanel from './components/KpiDetailPanel';
import {
  SUMMARY_CARDS,
  NAV_TABS,
  KPI_CATEGORIES,
  TOP_RISK_ENTITIES,
  LIVE_ALERTS,
  CATEGORY_HEALTH,
} from './data/aiSocKpiData';

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
}

export default function AiSocDashboard() {
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const [lastUpdated, setLastUpdated] = useState(() => formatTime(new Date()));
  const [selectedKpi, setSelectedKpi] = useState(null);

  const visibleCategories = useMemo(() => {
    if (activeTab === 'all') return KPI_CATEGORIES;
    return KPI_CATEGORIES.filter((c) => c.id === activeTab);
  }, [activeTab]);

  const handleRefresh = useCallback(() => {
    setLastUpdated(formatTime(new Date()));
  }, []);

  const handleKpiClick = useCallback((kpi, categoryTitle, sparkColor) => {
    setSelectedKpi({ ...kpi, categoryTitle, sparkColor });
  }, []);

  const handleAlertClick = useCallback((alert) => {
    const category = KPI_CATEGORIES.find((c) => c.title === alert.category);
    if (!category) return;
    const kpi = category.kpis.find((k) => k.title === alert.title);
    if (kpi) {
      setSelectedKpi({ ...kpi, categoryTitle: category.title, sparkColor: category.sparkColor });
    }
  }, []);

  const handleCloseDetail = useCallback(() => setSelectedKpi(null), []);

  return (
    <div className="-m-6 -mt-3 px-3 pt-0 pb-4 min-h-full w-full theme-text-primary">
      <DashboardHeader
        lastUpdated={lastUpdated}
        onRefresh={handleRefresh}
        search={search}
        onSearchChange={setSearch}
      />

      {/* Grid: full-width rows on top, then main + right sidebar */}
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_300px] md:items-start">
        <div className="md:col-span-2">
          <NavTabs tabs={NAV_TABS} activeTab={activeTab} onTabChange={setActiveTab} />
        </div>

        <div className="md:col-span-2">
          <SummaryCards cards={SUMMARY_CARDS} />
        </div>

        <div className="space-y-3 min-w-0">
          {visibleCategories.map((category) => (
            <CategorySection
              key={category.id}
              category={category}
              searchQuery={search}
              onKpiClick={(kpi) => handleKpiClick(kpi, category.title, category.sparkColor)}
            />
          ))}
        </div>

        <DashboardSidebar
          entities={TOP_RISK_ENTITIES}
          alerts={LIVE_ALERTS}
          healthItems={CATEGORY_HEALTH}
          onAlertClick={handleAlertClick}
        />
      </div>

      {selectedKpi && <KpiDetailPanel kpi={selectedKpi} onClose={handleCloseDetail} />}
    </div>
  );
}
