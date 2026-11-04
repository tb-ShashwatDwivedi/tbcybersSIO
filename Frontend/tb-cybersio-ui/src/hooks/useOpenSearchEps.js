import { useEffect, useState } from 'react';
import { buildBackendSseUrl, openBackendEventSource } from '../components/api/fetchApi';

const DEFAULT_HISTORY_LEN = 60;
const STREAM_PATH = '/ai-soc/v2/api/metrics/opensearch-indexing/stream';

/** Live OpenSearch alerts EPS via SSE (`event: eps`). */
export function useOpenSearchEps(historyLen = DEFAULT_HISTORY_LEN) {
  const [eps, setEps] = useState(null);
  const [peakEps, setPeakEps] = useState(null);
  const [peakAt, setPeakAt] = useState(null);
  const [epsHistory, setEpsHistory] = useState([]);
  const [epsStatus, setEpsStatus] = useState('connecting');

  useEffect(() => {
    let es;
    let cancelled = false;

    const onEps = (event) => {
      try {
        const payload = JSON.parse(event.data);
        const { eps: sample, peakEps: peak, peakAt: peakTime } = payload;
        if (sample == null) return;
        setEps(sample);
        if (peak != null) setPeakEps(peak);
        if (peakTime) setPeakAt(peakTime);
        setEpsHistory((h) => {
          const next = [...h, sample];
          return next.length > historyLen ? next.slice(-historyLen) : next;
        });
        setEpsStatus('live');
      } catch {
        setEpsStatus('error');
      }
    };

    (async () => {
      try {
        const url = await buildBackendSseUrl(STREAM_PATH);
        if (cancelled) return;
        es = openBackendEventSource(url);
        es.addEventListener('eps', onEps);
        es.addEventListener('error', () => setEpsStatus('error'));
        es.onerror = () => setEpsStatus('error');
      } catch {
        if (!cancelled) setEpsStatus('error');
      }
    })();

    return () => {
      cancelled = true;
      es?.removeEventListener('eps', onEps);
      es?.close();
    };
  }, [historyLen]);

  return { eps, peakEps, peakAt, epsHistory, epsStatus };
}
