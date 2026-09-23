import { useCallback, useEffect, useRef, useState } from 'react';
import { AI_SOC_PAGE_LIMIT, fetchSocAiDrillDown } from '../../../components/api/apiHelpers';
import {
  buildClientDrillData,
  buildKpiInsight,
  getKpiDrillRoot,
  getRowDrillNext,
} from '../data/kpiDrillDownConfig';

export default function useKpiDrillDown({
  dateFrom,
  dateTo,
  dashboardContext = {},
  onSessionChange,
  silentRefreshTick = 0,
  hardRefreshTick = 0,
}) {
  const [open, setOpen] = useState(false);
  const [kpi, setKpi] = useState(null);
  const [stack, setStack] = useState([]);
  const [rows, setRows] = useState([]);
  const [insight, setInsight] = useState(null);
  const [total, setTotal] = useState(null);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [drillNotice, setDrillNotice] = useState(null);
  const [search, setSearch] = useState('');
  const loadingRef = useRef(false);
  const stackRef = useRef([]);
  const paginationRef = useRef(null);
  const previousSearchRef = useRef(search);
  const lastSilentTickRef = useRef(silentRefreshTick);
  const lastHardTickRef = useRef(hardRefreshTick);

  stackRef.current = stack;
  paginationRef.current = pagination;

  const currentStep = stack[stack.length - 1] ?? null;

  const loadStep = useCallback(
    async (step, page = 1, { append = false, searchOverride } = {}) => {
      if (!step) return;
      const activeSearch = searchOverride ?? search;

      if (step.clientView) {
        const clientData = buildClientDrillData(step, dashboardContext);
        const query = activeSearch.trim().toLowerCase();
        const clientRows = query
          ? (clientData.rows ?? []).filter((row) =>
              Object.values(row).some((value) =>
                String(value ?? '').toLowerCase().includes(query),
              ),
            )
          : (clientData.rows ?? []);
        setInsight(clientData.insight ?? null);
        setRows(clientRows);
        setTotal(query ? clientRows.length : (clientData.total ?? clientRows.length));
        setPagination(clientData.pagination ?? null);
        return;
      }

      setLoading(!append);
      try {
        const result = await fetchSocAiDrillDown(dateFrom, dateTo, {
          view: step.view,
          page,
          limit: AI_SOC_PAGE_LIMIT,
          search: activeSearch.trim() || undefined,
          ...step.filters,
        });

        if (!result) {
          if (!append) {
            setRows([]);
            setTotal(0);
            setPagination(null);
          }
          return;
        }

        const nextRows = result.rows ?? [];
        setInsight(null);
        setRows((prev) => (append ? [...prev, ...nextRows] : nextRows));
        setTotal(result.total ?? result.pagination?.total ?? nextRows.length);
        setPagination(result.pagination ?? null);
        if (!append) {
          if (result.outsideTimeframe) {
            setDrillNotice(
              'Showing latest events outside the selected timeframe. Use 7d or 30d to align with the dashboard filter.',
            );
          } else if (result.summaryOnly) {
            setDrillNotice(
              'No feature events in range. Showing UEBA rarity summary with latest known host and event context.',
            );
          } else {
            setDrillNotice(null);
          }
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
        loadingRef.current = false;
      }
    },
    [dateFrom, dateTo, dashboardContext, search],
  );

  const openKpi = useCallback(
    (nextKpi) => {
      const root = getKpiDrillRoot(nextKpi);
      if (!root) {
        setKpi(nextKpi);
        setStack([{ title: nextKpi.title, insight: buildKpiInsight(nextKpi) }]);
        setInsight(buildKpiInsight(nextKpi));
        setRows([]);
        setTotal(null);
        setPagination(null);
        setOpen(true);
        return;
      }

      const step = { ...root, breadcrumb: nextKpi.title };
      setKpi(nextKpi);
      setStack([step]);
      setOpen(true);
      loadStep(step, 1);
    },
    [loadStep],
  );

  const openStep = useCallback(
    (step, { kpi: stepKpi } = {}) => {
      if (!step?.view && !step?.clientView) return;
      setKpi(stepKpi ?? { title: step.title || 'Details' });
      setStack([step]);
      setOpen(true);
      loadStep(step, 1);
    },
    [loadStep],
  );

  const close = useCallback(() => {
    setOpen(false);
    setKpi(null);
    setStack([]);
    setRows([]);
    setInsight(null);
    setTotal(null);
    setPagination(null);
    setDrillNotice(null);
  }, []);

  const drillIntoRow = useCallback(
    (row) => {
      const step = stackRef.current[stackRef.current.length - 1];
      const next = getRowDrillNext(step, row);
      if (!next) return;

      // A child level is a new search scope. Clear both the displayed input and
      // the request state before loading it so parent matches never carry over.
      previousSearchRef.current = '';
      setSearch('');
      setRows([]);
      setTotal(null);
      setPagination(null);
      setDrillNotice(null);
      setStack((prev) => [...prev, next]);
      loadStep(next, 1, { searchOverride: '' });
    },
    [loadStep, setSearch],
  );

  const navigateTo = useCallback(
    (index) => {
      if (index < 0) return;
      setStack((prev) => {
        const nextStack = prev.slice(0, index + 1);
        const step = nextStack[nextStack.length - 1];
        if (step) loadStep(step, 1);
        return nextStack;
      });
    },
    [loadStep],
  );

  const loadMore = useCallback(async () => {
    const step = stackRef.current[stackRef.current.length - 1];
    const current = paginationRef.current;
    if (!step || step.clientView || !current || loadingRef.current) return;
    if (Number(current.page) >= Number(current.totalPages)) return;

    loadingRef.current = true;
    setLoadingMore(true);
    await loadStep(step, Number(current.page) + 1, { append: true });
  }, [loadStep]);

  useEffect(() => {
    if (!open || !currentStep?.view) {
      lastHardTickRef.current = hardRefreshTick;
      return;
    }
    if (hardRefreshTick === lastHardTickRef.current) return;
    lastHardTickRef.current = hardRefreshTick;
    loadStep(currentStep, 1);
  }, [hardRefreshTick, open, currentStep, loadStep]);

  useEffect(() => {
    if (!open || !currentStep) {
      lastSilentTickRef.current = silentRefreshTick;
      return;
    }
    if (silentRefreshTick === lastSilentTickRef.current) return;
    lastSilentTickRef.current = silentRefreshTick;

    const page = Number(paginationRef.current?.page) || 1;
    loadStep(currentStep, page);
  }, [silentRefreshTick, open, currentStep, loadStep]);

  // A changed query always restarts at page one. This also makes browser back / a
  // breadcrumb navigation retain the active search for every drill level.
  useEffect(() => {
    if (!open || !currentStep || previousSearchRef.current === search) return;
    previousSearchRef.current = search;
    loadStep(currentStep, 1);
  }, [search, open, currentStep, loadStep]);

  useEffect(() => {
    const notify = onSessionChange;
    if (!notify || !open || !currentStep?.view) return undefined;

    notify({
      metricKey: `drilldown:${currentStep.view}`,
      page: Number(pagination?.page) || 1,
      limit: Number(pagination?.limit) || AI_SOC_PAGE_LIMIT,
    });

    return () => notify({ metricKey: `drilldown:${currentStep.view}`, clear: true });
  }, [open, currentStep?.view, pagination?.page, pagination?.limit, onSessionChange]);

  return {
    open,
    kpi,
    stack,
    currentStep,
    rows,
    insight,
    total,
    pagination,
    loading,
    loadingMore,
    openKpi,
    openStep,
    close,
    drillIntoRow,
    navigateTo,
    loadMore,
    drillNotice,
    search,
    setSearch,
    hasMore:
      Boolean(currentStep?.view)
      && Boolean(pagination)
      && Number(pagination.page) < Number(pagination.totalPages),
  };
}
