import { useEffect, useMemo, useState } from 'react';
import { loadAlertsMapping, subscribeMapping } from './alertsMapping';
import { getAllColumns, refreshAllColumns } from './allAvailableColumns';
import { createSecurityEventHeaderCells } from './securityEventColumns';

/** SIEM Security Events column pool: 6 default visible + full mapping-driven allColumns. */
export function useSecurityEventColumns(onRowOpen) {
  const [mappingVersion, setMappingVersion] = useState(0);

  useEffect(() => {
    const unsub = subscribeMapping(() => {
      refreshAllColumns();
      setMappingVersion((v) => v + 1);
    });
    loadAlertsMapping().then(() => setMappingVersion((v) => v + 1));
    return unsub;
  }, []);

  const columns = useMemo(
    () => createSecurityEventHeaderCells(onRowOpen),
    [onRowOpen],
  );

  const allColumns = useMemo(() => getAllColumns(), [mappingVersion]);

  return { columns, allColumns };
}
