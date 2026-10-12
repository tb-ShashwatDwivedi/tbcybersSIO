import { useEffect, useRef } from 'react';

/** AI SOC v2 — default poll interval when config.json omits AISOC_NGSIEM_Refresh_Time. */
export const AI_SOC_V2_POLL_MS = 45_000;

export const AISOC_REFRESH_CONFIG_KEY = 'AISOC_NGSIEM_Refresh_Time';

/** Milliseconds between silent dashboard refreshes (from root-config `config.json`). */
export function resolveAiSocRefreshMs(config, fallback = AI_SOC_V2_POLL_MS) {
  const raw = config?.[AISOC_REFRESH_CONFIG_KEY];
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

/**
 * Invoke `fn` every `intervalMs` while mounted.
 * Does not run on mount (use your own initial fetch).
 * Skips a tick if the previous call is still in flight.
 *
 * @param {() => void | Promise<void>} fn
 * @param {unknown[]} [deps] — restart timer when these change (e.g. timeRange)
 * @param {number} [intervalMs]
 */
export function usePolling(fn, deps = [], intervalMs = AI_SOC_V2_POLL_MS) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const inFlight = useRef(false);

  useEffect(() => {
    if (!intervalMs || intervalMs < 0) return undefined;

    const tick = async () => {
      if (document.visibilityState === 'hidden') return;
      if (inFlight.current) return;
      inFlight.current = true;
      try {
        await fnRef.current?.();
      } catch {
        // Caller handles errors; never break the poll loop.
      } finally {
        inFlight.current = false;
      }
    };

    const id = setInterval(tick, intervalMs);
    return () => clearInterval(id);
    // deps intentionally spread — consumers pass [timeRange, …]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervalMs, ...deps]);
}
