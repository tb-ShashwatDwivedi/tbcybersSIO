import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Table } from '@tb/cybersio-platform-shared';
import { useModulePreferences } from './ModulePreferencesContext';
import { useRegisterModuleViewSave } from './useRegisterModuleViewSave';
import {
  applyColumnPreferences,
  mergeColumnDefinitions,
  normalizeColumnPrefs,
} from './columnPrefs';
import { RULE_ALERTS_MODULE_KEY } from './constants';

const normalizeTableColumns = (cols = []) =>
  cols
    .filter((col) => col && (col.key || col.field))
    .map((col) => {
      const key = col.key || col.field;
      const header =
        col.header !== undefined
          ? col.header
          : col.headerName !== undefined
            ? col.headerName
            : key;
      return { ...col, key, field: col.field || key, header, headerName: col.headerName || header };
    });

export default function RuleBasedTable({
  moduleKey = RULE_ALERTS_MODULE_KEY,
  columns,
  allColumns,
  showColumnSelector = true,
  ...rest
}) {
  const { settings, hydrated } = useModulePreferences(moduleKey, {
    enabled: showColumnSelector,
  });
  const columnSnapshotRef = useRef(null);

  const savedColumnPrefs = useMemo(() => {
    if (!showColumnSelector || !hydrated) return null;
    return normalizeColumnPrefs(settings?.columns);
  }, [showColumnSelector, hydrated, settings?.columns]);

  useEffect(() => {
    if (savedColumnPrefs) columnSnapshotRef.current = savedColumnPrefs;
  }, [savedColumnPrefs]);

  const mergedAllColumns = useMemo(
    () => normalizeTableColumns(mergeColumnDefinitions(columns, allColumns)),
    [columns, allColumns],
  );

  const displayColumns = useMemo(() => {
    const resolved = !savedColumnPrefs
      ? columns
      : applyColumnPreferences(columns, mergedAllColumns, savedColumnPrefs);
    return normalizeTableColumns(resolved);
  }, [columns, mergedAllColumns, savedColumnPrefs]);

  const initialVisibleColumnKeys = savedColumnPrefs?.visible?.length
    ? savedColumnPrefs.visible
    : null;

  const tableMountKey = useMemo(() => {
    if (!initialVisibleColumnKeys?.length) return `${moduleKey}-default`;
    return `${moduleKey}-${initialVisibleColumnKeys.join('\u0001')}`;
  }, [moduleKey, initialVisibleColumnKeys]);

  const handleVisibleColumnsChange = useCallback(
    (keys) => {
      if (!showColumnSelector || !keys?.length) return;
      columnSnapshotRef.current = { visible: keys, order: keys };
    },
    [showColumnSelector],
  );

  useRegisterModuleViewSave(
    moduleKey,
    () => {
      const cols = columnSnapshotRef.current || savedColumnPrefs;
      return cols ? { columns: cols } : {};
    },
    showColumnSelector,
  );

  const columnBridgeProps = showColumnSelector
    ? {
        initialVisibleColumnKeys,
        preserveSavedColumnVisibility: Boolean(initialVisibleColumnKeys?.length),
        onVisibleColumnsChange: handleVisibleColumnsChange,
      }
    : {};

  if (showColumnSelector && !hydrated) return null;

  return (
    <Table
      key={tableMountKey}
      {...rest}
      columns={displayColumns}
      allColumns={mergedAllColumns}
      showColumnSelector={showColumnSelector}
      {...columnBridgeProps}
    />
  );
}
