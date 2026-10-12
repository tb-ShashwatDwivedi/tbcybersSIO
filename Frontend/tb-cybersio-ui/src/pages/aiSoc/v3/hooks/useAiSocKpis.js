import { useCallback, useMemo, useRef, useState } from 'react';
import { fetchV3DashboardBundle, windowPreset } from '../api';
import { fetchAllScannersVulnerabilitySummary } from '../../../../components/api/apiHelpers';
import { buildSecurityKpisFromV3, mapVulnSummaryToKpi } from '../adapter';

/** Security KPI grid — bundle comes from App.load(); this hook only applies it + loads VA summary. */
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
  }, [loadEpochRef, windowRef]);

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
      const bundle =
        opts.bundle != null
          ? opts.bundle
          : await fetchV3DashboardBundle(range);

      if (isStaleRequest(preset, range, epoch)) return;

      setSecurityKpis(buildSecurityKpisFromV3(bundle));
      setError(null);

      try {
        const vuln = await fetchAllScannersVulnerabilitySummary({ interval: windowPreset(range) });
        if (!isStaleRequest(preset, range, epoch)) {
          setVulnKpi(mapVulnSummaryToKpi(vuln));
        }
      } catch {
        if (!isStaleRequest(preset, range, epoch) && !silent) {
          setVulnKpi(null);
        }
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

  const kpis = useMemo(() => {
    if (!vulnKpi) return securityKpis;
    return [
      ...securityKpis,
      { ...vulnKpi, number: String(securityKpis.length + 1).padStart(2, '0') },
    ];
  }, [securityKpis, vulnKpi]);

  return { kpis, securityKpis, vulnKpi, loading, error, refresh };
}
