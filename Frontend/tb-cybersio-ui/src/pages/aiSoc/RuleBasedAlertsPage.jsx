import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, RefreshCw } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, DetailsContent, DetailsDrawer } from '@tb/cybersio-platform-shared';
import { API } from '../../components/api/main';
import { handleCsvDownload } from '../reports/helper/reportDownload';
import { exactWindow, windowPreset } from './v2/api';
import { useSecurityEventColumns } from './ruleBased/useSecurityEventColumns';
import { ModulePreferencesProvider } from './ruleBased/ModulePreferencesContext';
import RuleBasedSearchBar from './ruleBased/RuleBasedSearchBar';
import RuleBasedTable from './ruleBased/RuleBasedTable';
import ModuleViewSaveIcon from './ruleBased/ModuleViewSaveIcon';
import { RULE_ALERTS_MODULE_KEY, RULE_CRITICAL_FILTERS } from './ruleBased/constants';

function windowLabel(rangeToken, dateFrom, dateTo) {
  if (rangeToken) return windowPreset(rangeToken);
  if (dateFrom && dateTo) {
    try {
      const from = new Date(dateFrom).toLocaleString();
      const to = new Date(dateTo).toLocaleString();
      return `${from} → ${to}`;
    } catch {
      return 'custom window';
    }
  }
  return '24h';
}

export default function RuleBasedAlertsPage() {
  return (
    <ModulePreferencesProvider>
      <RuleBasedAlertsPageContent />
    </ModulePreferencesProvider>
  );
}

function RuleBasedAlertsPageContent() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const rangeToken = searchParams.get('range') || '';
  const dateFromParam = searchParams.get('date_from') || '';
  const dateToParam = searchParams.get('date_to') || '';
  const isCritical = searchParams.get('critical') === '1';


  const initialWindow = useMemo(() => {
    if (dateFromParam && dateToParam) {
      return { date_from: dateFromParam, date_to: dateToParam, timeRange: rangeToken || undefined };
    }
    return exactWindow(rangeToken || '24h');
  }, [dateFromParam, dateToParam, rangeToken]);

  const hasUrlWindow = Boolean(dateFromParam && dateToParam);
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState(() => (isCritical ? [...RULE_CRITICAL_FILTERS] : []));
  const [timeRange, setTimeRange] = useState({
    startDate: initialWindow.date_from,
    endDate: initialWindow.date_to,
    relativeTime: null,
  });
  const [refreshTrigger, setRefreshTrigger] = useState(false);
  const [selectedRow, setSelectedRow] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setTimeRange({
      startDate: initialWindow.date_from,
      endDate: initialWindow.date_to,
      relativeTime: null,
    });
    setFilters(isCritical ? [...RULE_CRITICAL_FILTERS] : []);
  }, [initialWindow.date_from, initialWindow.date_to, isCritical]);

  const title = isCritical ? 'Rule-based Critical Alerts' : 'Rule-based Alerts';
  const subtitle = `SIEM rule hits · ${windowLabel(rangeToken, timeRange.startDate, timeRange.endDate)} window`;
  const lockedFilterCount = isCritical ? 1 : 0;

  const handleBack = () => navigate('..', { relative: 'path', replace: true });

  const handleRefresh = useCallback(() => {
    setRefreshTrigger((v) => !v);
  }, []);

  const openRow = useCallback((row) => {
    setSelectedRow(row);
    setDrawerOpen(true);
  }, []);

  const { columns, allColumns } = useSecurityEventColumns(openRow);

  return (
    <>
    <div className="space-y-4 p-4 md:p-6 max-w-[1600px] mx-auto">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 text-sm theme-text-secondary hover:theme-text-primary transition-colors mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to dashboard
          </button>
          <h1 className="text-xl font-semibold theme-text-primary">{title}</h1>
          <p className="text-sm theme-text-secondary mt-0.5">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <ModuleViewSaveIcon moduleKey={RULE_ALERTS_MODULE_KEY} />
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border theme-border-primary theme-bg-primary text-sm theme-text-primary hover:theme-bg-tertiary transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
      </div>

      <Card>
        <RuleBasedSearchBar
          committedSearch={searchTerm}
          onStartDateChange={(date) => setTimeRange((prev) => ({ ...prev, startDate: date }))}
          onEndDateChange={(date) => setTimeRange((prev) => ({ ...prev, endDate: date }))}
          onRelativeTimeChange={(time) =>
            setTimeRange((prev) => ({ ...prev, relativeTime: time }))
          }
          onSearchQueryChange={(query) => setSearchTerm(query || '')}
          onRefreshTimerChange={handleRefresh}
          filters={filters}
          onFiltersChange={setFilters}
          lockedFilterCount={lockedFilterCount}
          defaultStartDate={timeRange.startDate}
          defaultEndDate={timeRange.endDate}
          lockTimeRange={hasUrlWindow}
          refresh={refreshTrigger}
          moduleKey={RULE_ALERTS_MODULE_KEY}
        />
      </Card>

      <RuleBasedTable
        moduleKey={RULE_ALERTS_MODULE_KEY}
        apiEndpoint={API.THREAT_HUNTING_SEARCH}
        columns={columns}
        allColumns={allColumns}
        showColumnSelector
        onRowClick={openRow}
        max={15}
        pagination
        emptyMessage="No rule alerts found"
        emptyIcon={AlertTriangle}
        emptySubMessage="Try adjusting your filters or search terms"
        searchQuery={searchTerm}
        startDate={timeRange.startDate}
        endDate={timeRange.endDate}
        refreshTrigger={refreshTrigger}
        dateBasedSearch
        filters={filters}
        showExportButton
        onExport={(visibleColumns) =>
          handleCsvDownload(
            'securityEvents',
            timeRange.startDate,
            timeRange.endDate,
            searchTerm,
            filters,
            visibleColumns,
            null,
            null,
          )
        }
        exportButtonText="Export"
        showTotal
        totalLabel="Total Hits"
        className="rounded-xl border theme-border-primary overflow-hidden"
      />

    
    </div>
      <DetailsDrawer
      title="Rule alert detail"
      isOpen={drawerOpen}
      onClose={() => {
        setDrawerOpen(false);
        setSelectedRow(null);
      }}
    >
      <DetailsContent
        selectedId={selectedRow?.id}
        selectedData={selectedRow}
        onClose={() => {
          setDrawerOpen(false);
          setSelectedRow(null);
        }}
      />
    </DetailsDrawer>
    </>
  );
}
