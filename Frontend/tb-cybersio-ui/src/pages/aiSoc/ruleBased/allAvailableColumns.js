import { genrateHeaderCells } from './genrateHeaderCell';
import { mapping, getMappingVersion, subscribeMapping } from './alertsMapping';

const buildAllColumns = () =>
  genrateHeaderCells(mapping, 'default').map((col) => ({
    key: col.field,
    header: col.headerName,
    flex: 1,
    renderCell: col.renderCell,
  }));

export const allColumns = buildAllColumns();

let cachedVersion = getMappingVersion();

export const refreshAllColumns = () => {
  const next = buildAllColumns();
  allColumns.length = 0;
  allColumns.push(...next);
  cachedVersion = getMappingVersion();
  return allColumns;
};

export const getAllColumns = () => {
  if (cachedVersion !== getMappingVersion()) refreshAllColumns();
  return allColumns;
};

subscribeMapping(() => {
  refreshAllColumns();
});
