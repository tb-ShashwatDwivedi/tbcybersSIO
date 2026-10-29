import { useEffect, useRef, useState } from 'react';
import { Plus, X, Edit3 } from 'lucide-react';
import { SearchInput, SearchByTime } from '@tb/cybersio-platform-shared';
import FilterContent from '../../reports/components/FilterContent';
import { useModulePreferences, useModulePreferencesContext } from './ModulePreferencesContext';
import { RULE_ALERTS_MODULE_KEY } from './constants';

const PRESET_TO_TIME_RANGE_TYPE = {
  '24h': 'last_24_hours',
  '7d': 'last_7_days',
  '30d': 'last_30_days',
};

function FilterModal({ open, onClose, title, children }) {
  if (!open) return null;
  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-[200]" onClick={onClose} aria-hidden />
      <div className="fixed top-1/2 left-1/2 z-[210] w-[min(90vw,960px)] max-h-[80vh] -translate-x-1/2 -translate-y-1/2 flex flex-col theme-bg-primary border theme-border-primary rounded-lg shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b theme-border-primary shrink-0">
          <h3 className="text-lg font-semibold theme-text-primary">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md theme-text-secondary hover:theme-bg-tertiary"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto flex-1 min-h-0">{children}</div>
      </div>
    </>
  );
}

function TqlHelp() {
  return (
    <div className="max-h-[35vh] overflow-y-auto text-sm theme-text-secondary space-y-3">
      <p>
        <span className="font-semibold theme-text-primary">Format:</span>{' '}
        <code>field operator value</code>
      </p>
      <div className="font-mono space-y-1">
        <div><code>agent.ip != &quot;192.168.1.10&quot;</code></div>
        <div><code>rule.level &gt; 7</code></div>
        <div><code>agent.name ~ &quot;server&quot; AND rule.level &lt; 8</code></div>
      </div>
    </div>
  );
}

export default function RuleBasedSearchBar({
  committedSearch = '',
  onStartDateChange,
  onEndDateChange,
  onRelativeTimeChange,
  onSearchQueryChange,
  onRefreshTimerChange,
  filters = [],
  onFiltersChange,
  lockedFilterCount = 0,
  defaultStartDate,
  defaultEndDate,
  defaultRelativeTime,
  lockTimeRange = false,
  skipSavedTimeRange = false,
  refresh,
  searchHistory = 'aisocRuleAlertsRecentSearches',
  moduleKey = RULE_ALERTS_MODULE_KEY,
}) {
  const [searchDraft, setSearchDraft] = useState(committedSearch || '');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isTqlOpen, setIsTqlOpen] = useState(false);
  const [startDate, setStartDate] = useState(defaultStartDate || null);
  const [endDate, setEndDate] = useState(defaultEndDate || null);
  const [relativeTime, setRelativeTime] = useState(defaultRelativeTime || '24h');
  const [isSearchBtn, setIsSearchBtn] = useState(false);
  const [isSearchButtonClicked, setIsSearchButtonClicked] = useState(false);
  const [editingFilterIndex, setEditingFilterIndex] = useState(null);
  const searchButtonRef = useRef(null);
  const hydratedRef = useRef(false);
  const appliedPresetRef = useRef(null);
  const savePayloadRef = useRef({});

  const { settings, hydrated } = useModulePreferences(moduleKey);
  const prefsCtx = useModulePreferencesContext();

  useEffect(() => {
    setSearchDraft(committedSearch || '');
  }, [committedSearch]);

  useEffect(() => {
    if (defaultRelativeTime && appliedPresetRef.current !== defaultRelativeTime) {
      appliedPresetRef.current = defaultRelativeTime;
      setRelativeTime(defaultRelativeTime);
      if (!lockTimeRange) onRelativeTimeChange?.(defaultRelativeTime);
    }
    if (!lockTimeRange) {
      if (!defaultRelativeTime && (defaultStartDate || defaultEndDate)) {
        setStartDate(defaultStartDate || null);
        setEndDate(defaultEndDate || null);
        onStartDateChange?.(defaultStartDate);
        onEndDateChange?.(defaultEndDate);
      }
      return;
    }
    if (defaultStartDate) setStartDate(defaultStartDate);
    if (defaultEndDate) setEndDate(defaultEndDate);
    // Parent already owns dates when lockTimeRange — do not call on*Change here (avoids render loop).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultRelativeTime, defaultStartDate, defaultEndDate, lockTimeRange]);

  useEffect(() => {
    hydratedRef.current = false;
  }, [moduleKey]);

  useEffect(() => {
    if (!hydrated || hydratedRef.current) return;
    if (!settings) {
      hydratedRef.current = true;
      return;
    }
    hydratedRef.current = true;

    if (settings.search != null && settings.search !== '') {
      setSearchDraft(settings.search);
      onSearchQueryChange?.(settings.search);
    }
    if (Array.isArray(settings.filters) && settings.filters.length && onFiltersChange) {
      if (lockedFilterCount > 0) {
        const locked = filters.slice(0, lockedFilterCount);
        const savedEditable = settings.filters.filter(
          (f) => !(f.field === 'rule.level' && Number(f.value) === 12),
        );
        onFiltersChange([...locked, ...savedEditable]);
      } else {
        onFiltersChange(settings.filters);
      }
    }
    const tr = settings.timeRange;
    if (!lockTimeRange && !skipSavedTimeRange && tr) {
      if (tr.startDate) {
        setStartDate(tr.startDate);
        onStartDateChange?.(tr.startDate);
      }
      if (tr.endDate) {
        setEndDate(tr.endDate);
        onEndDateChange?.(tr.endDate);
      }
      if (tr.relativeTime) {
        setRelativeTime(tr.relativeTime);
        onRelativeTimeChange?.(tr.relativeTime);
      }
    }
    if (
      settings.search != null ||
      settings.filters?.length ||
      (!lockTimeRange && !skipSavedTimeRange && tr?.startDate)
    ) {
      onRefreshTimerChange?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, settings]);

  savePayloadRef.current = {
    search: committedSearch ?? '',
    filters: filters ?? [],
    timeRange: {
      startDate: startDate ?? null,
      endDate: endDate ?? null,
      relativeTime: relativeTime ?? null,
    },
  };

  useEffect(() => {
    if (!moduleKey || !prefsCtx?.registerPayloadBuilder) return undefined;
    return prefsCtx.registerPayloadBuilder(moduleKey, () => savePayloadRef.current);
  }, [moduleKey, prefsCtx?.registerPayloadBuilder]);

  const handleFilterSave = (filterData) => {
    if (editingFilterIndex !== null && editingFilterIndex < lockedFilterCount) {
      setIsFilterOpen(false);
      return;
    }
    let newFilters;
    if (editingFilterIndex !== null) {
      newFilters = [...filters];
      newFilters[editingFilterIndex] = filterData;
    } else {
      newFilters = [...filters, filterData];
    }
    onFiltersChange?.(newFilters);
    onRefreshTimerChange?.();
    setIsFilterOpen(false);
    setEditingFilterIndex(null);
  };

  const handleRemoveFilter = (index) => {
    if (index < lockedFilterCount) return;
    onFiltersChange?.(filters.filter((_, i) => i !== index));
    onRefreshTimerChange?.();
  };

  const hasEditableFilters = filters.some((_, index) => index >= lockedFilterCount);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex w-full gap-4">
        <div className="flex-1 min-w-0">
          <SearchInput
            onSearch={(searchTerm) => {
              setSearchDraft(searchTerm);
              onSearchQueryChange?.(searchTerm);
              onRefreshTimerChange?.();
            }}
            placeholder="Search..."
            dynamicButton
            buttonText="Search"
            onTqlClick={() => setIsTqlOpen(true)}
            onFocus={() => setIsSearchBtn(true)}
            onBlur={(event) => {
              const relatedTarget = event.relatedTarget;
              if (
                relatedTarget &&
                searchButtonRef.current &&
                searchButtonRef.current.contains(relatedTarget)
              ) {
                return;
              }
              if (!isSearchButtonClicked) setIsSearchBtn(false);
            }}
            searchButtonRef={searchButtonRef}
            isSearchBtn={isSearchBtn}
            setIsSearchButtonClicked={setIsSearchButtonClicked}
            value={searchDraft}
            onChange={setSearchDraft}
            searchHistory={searchHistory}
          />
        </div>
        <div className="flex-1 min-w-0">
          <SearchByTime
            key={defaultRelativeTime || (lockTimeRange ? `${startDate}|${endDate}` : 'time-range')}
            startDate={defaultRelativeTime ? (defaultStartDate ?? startDate) : startDate}
            endDate={defaultRelativeTime ? (defaultEndDate ?? endDate) : endDate}
            timeRangeType={defaultRelativeTime ? PRESET_TO_TIME_RANGE_TYPE[defaultRelativeTime] : undefined}
            lockTimeRange={lockTimeRange}
            onStartDateChange={(date) => {
              setStartDate(date);
              onStartDateChange?.(date);
            }}
            onEndDateChange={(date) => {
              setEndDate(date);
              onEndDateChange?.(date);
            }}
            onRelativeTimeChange={(time) => {
              setRelativeTime(time);
              onRelativeTimeChange?.(time);
            }}
            onRefreshTimerChange={onRefreshTimerChange}
            refresh={refresh}
          />
        </div>
      </div>

      <div className="flex gap-4 items-center flex-wrap">
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setIsFilterOpen(true)}
            className="flex items-center gap-2 text-sm theme-text-secondary hover:theme-text-primary transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add filter
          </button>
          {hasEditableFilters && (
            <span className="text-xs theme-text-secondary">Click on any filter to edit it</span>
          )}
        </div>
        {filters.map((filter, index) => {
          const isLocked = index < lockedFilterCount;
          return (
            <div
              key={`${filter.field}-${index}`}
              onClick={isLocked ? undefined : () => {
                setEditingFilterIndex(index);
                setIsFilterOpen(true);
              }}
              className={`flex items-center gap-2 rounded px-3 py-1 h-9 border shadow-sm transition-colors ${
                isLocked
                  ? 'theme-bg-tertiary theme-border-primary cursor-default'
                  : `cursor-pointer theme-bg-tertiary theme-border-primary hover:theme-bg-primary ${
                      editingFilterIndex === index
                        ? 'ring-1 ring-sky-500/50'
                        : ''
                    }`
              }`}
            >
              {!isLocked && <Edit3 className="w-3 h-3 theme-text-secondary" />}
              <span className="text-sm theme-text-secondary">{filter.query}</span>
              {!isLocked && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveFilter(index);
                  }}
                  className="p-1 hover:theme-bg-secondary rounded transition-colors"
                >
                  <X className="w-3 h-3 theme-text-secondary" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <FilterModal
        open={isFilterOpen}
        onClose={() => {
          setIsFilterOpen(false);
          setEditingFilterIndex(null);
        }}
        title={editingFilterIndex !== null ? 'Edit Filter' : 'Add Filter'}
      >
        <FilterContent
          onSave={handleFilterSave}
          onCancel={() => {
            setIsFilterOpen(false);
            setEditingFilterIndex(null);
          }}
          existingFilter={editingFilterIndex !== null ? filters[editingFilterIndex] : null}
          isEditing={editingFilterIndex !== null}
        />
      </FilterModal>

      <FilterModal
        open={isTqlOpen}
        onClose={() => setIsTqlOpen(false)}
        title="Search Syntax Guide"
      >
        <TqlHelp />
      </FilterModal>
    </div>
  );
}
