import { useCallback, useState } from 'react';
import { AlertTriangle, ArrowLeft, RefreshCw } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, DetailsContent, DetailsDrawer } from '@tb/cybersio-platform-shared';
import { API } from '../../../components/api/main';
import { handleCsvDownload } from '../../reports/helper/reportDownload';
import { exactWindow } from '../v2/api';
import { useSecurityEventColumns } from '../ruleBased/useSecurityEventColumns';
import { ModulePreferencesProvider } from '../ruleBased/ModulePreferencesContext';
import RuleBasedSearchBar from '../ruleBased/RuleBasedSearchBar';
import RuleBasedTable from '../ruleBased/RuleBasedTable';
import {
  RULE_ALERTS_MODULE_KEY,
  RULE_CRITICAL_FILTERS,
} from '../ruleBased/constants';

function RuleBasedAlertsContent() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preset = searchParams.get('timeRange') || '24h';
  const isCritical =
    searchParams.get('critical') === 'true' || searchParams.get('critical') === '1';
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState(() =>
    isCritical ? [...RULE_CRITICAL_FILTERS] : [],
  );
  const lockedFilterCount = isCritical ? RULE_CRITICAL_FILTERS.length : 0;
  const [timeRange, setTimeRange] = useState(() => {
    const { date_from, date_to } = exactWindow(preset);
    return {
      startDate: date_from,
      endDate: date_to,
      relativeTime: preset,
    };
  });

  const handleStartDateChange = useCallback((date) => {
    setTimeRange((prev) => (prev.startDate === date ? prev : { ...prev, startDate: date }));
  }, []);
  const handleEndDateChange = useCallback((date) => {
    setTimeRange((prev) => (prev.endDate === date ? prev : { ...prev, endDate: date }));
  }, []);
  const handleRelativeTimeChange = useCallback((time) => {
    setTimeRange((prev) => (prev.relativeTime === time ? prev : { ...prev, relativeTime: time }));
  }, []);
  const [refreshTrigger, setRefreshTrigger] = useState(false);
  const [selectedRow, setSelectedRow] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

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
              onClick={() => navigate('/cybersio/ai-soc')}
              className="inline-flex items-center gap-1.5 text-sm theme-text-secondary hover:theme-text-primary transition-colors mb-2"
            >
              <ArrowLeft className="w-4 h-4" /> Back to dashboard
            </button>
            <h1 className="text-xl font-semibold theme-text-primary">
              {isCritical ? 'Rule-based Critical Alerts' : 'Rule-based Alerts'}
            </h1>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border theme-border-primary theme-bg-primary text-sm theme-text-primary hover:theme-bg-tertiary transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>

        <Card>
          <RuleBasedSearchBar
            committedSearch={searchTerm}
            onStartDateChange={handleStartDateChange}
            onEndDateChange={handleEndDateChange}
            onRelativeTimeChange={handleRelativeTimeChange}
            onSearchQueryChange={(query) => setSearchTerm(query || '')}
            onRefreshTimerChange={handleRefresh}
            filters={filters}
            onFiltersChange={setFilters}
            lockedFilterCount={lockedFilterCount}
            defaultRelativeTime={preset}
            defaultStartDate={timeRange.startDate}
            defaultEndDate={timeRange.endDate}
            lockTimeRange
            skipSavedTimeRange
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
          emptyMessage={isCritical ? 'No critical rule alerts found' : 'No rule alerts found'}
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

export default function RuleBasedAlerts() {
  return (
    <ModulePreferencesProvider>
      <RuleBasedAlertsContent />
    </ModulePreferencesProvider>
  );
}
