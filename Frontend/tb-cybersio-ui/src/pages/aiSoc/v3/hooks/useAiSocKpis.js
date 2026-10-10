import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchV3DashboardBundle, windowPreset } from '../api';
import { fetchAllScannersVulnerabilitySummary } from '../../../../components/api/apiHelpers';
import { buildSecurityKpisFromV3, mapVulnSummaryToKpi } from '../adapter';

/** Security KPI grid — aisoc3 only + VA scanner summary (external). */
export default function useAiSocKpis({ queryWindow, timeRange, loadEpochRef, windowRef: parentWindowRef }) {
  const [securityKpis, setSecurityKpis] = useState([]);
  const [vulnKpi, setVulnKpi] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const rangeRef = useRef(timeRange);
  const localWindowRef = useRef(queryWindow);
  const windowRef = parentWindowRef || localWindowRef;
  rangeRef.current = timeRange;
  windowRef.current = queryWindow;

  const isStaleRequest = useCallback((preset, range, epoch) => {
    const stamp = `${range.date_from}|${range.date_to}`;
    const current = windowRef.current;
    return (
      epoch !== loadEpochRef.current ||
      preset !== rangeRef.current ||
      stamp !== `${current.date_from}|${current.date_to}`
    );
  }, [loadEpochRef]);

  const refresh = useCallback(async (opts = {}) => {
    const preset = rangeRef.current;
    const range = windowRef.current;
    const epoch = loadEpochRef.current;
    const silent = Boolean(opts.silent);

    if (!silent) {
      setLoading(true);
      setSecurityKpis([]);
    }

    try {
      const [bundleResult, vulnResult] = await Promise.allSettled([
        fetchV3DashboardBundle(range),
        fetchAllScannersVulnerabilitySummary({ interval: windowPreset(range) }),
      ]);

      if (isStaleRequest(preset, range, epoch)) return;

      if (bundleResult.status === 'fulfilled') {
        setSecurityKpis(buildSecurityKpisFromV3(bundleResult.value));
        setError(null);
      } else if (!silent) {
        setSecurityKpis([]);
        const reason = bundleResult.reason;
        setError(reason instanceof Error ? reason.message : 'Failed to load security KPIs');
      }

      if (vulnResult.status === 'fulfilled') {
        setVulnKpi(mapVulnSummaryToKpi(vulnResult.value));
      } else if (!silent) {
        setVulnKpi(null);
      }
    } catch (e) {
      if (!isStaleRequest(preset, range, epoch) && !silent) {
        setSecurityKpis([]);
        setVulnKpi(null);
        setError(e instanceof Error ? e.message : 'Failed to load security KPIs');
      }
    } finally {
      if (!isStaleRequest(preset, range, epoch) && !silent) {
        setLoading(false);
      }
    }
  }, [isStaleRequest]);

  useEffect(() => {
    setSecurityKpis([]);
    setVulnKpi(null);
    void refresh({ fresh: true });
  }, [timeRange, refresh]);

  const kpis = useMemo(() => {
    if (!vulnKpi) return securityKpis;
    return [
      ...securityKpis,
      { ...vulnKpi, number: String(securityKpis.length + 1).padStart(2, '0') },
    ];
  }, [securityKpis, vulnKpi]);

  return { kpis, securityKpis, vulnKpi, loading, error, refresh };
}
