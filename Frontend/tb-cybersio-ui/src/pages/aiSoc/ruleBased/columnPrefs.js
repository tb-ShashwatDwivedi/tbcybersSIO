const fieldKey = (col) => col?.key || col?.field;

export function normalizeColumnPrefs(input) {
  if (!input) return null;
  if (input.visible?.length || input.order?.length) {
    return {
      visible: input.visible || input.order || [],
      order: input.order || input.visible || [],
    };
  }
  const list = Array.isArray(input) ? input : input.visibleColumns;
  if (!Array.isArray(list) || !list.length) return null;
  const fields = list
    .map((col) => (typeof col === 'string' ? col : col?.field || col?.key))
    .filter(Boolean);
  return fields.length ? { visible: fields, order: fields } : null;
}

export function mergeColumnPool(columns = [], allColumns = []) {
  const byField = new Map();
  (allColumns || []).forEach((c) => {
    const k = fieldKey(c);
    if (k) byField.set(k, c);
  });
  (columns || []).forEach((c) => {
    const k = fieldKey(c);
    if (k) byField.set(k, c);
  });
  return byField;
}

export function mergeColumnDefinitions(columns = [], allColumns = []) {
  const byField = mergeColumnPool(columns, allColumns);
  const merged = [];
  const seen = new Set();
  (allColumns || []).forEach((c) => {
    const k = fieldKey(c);
    if (!k || seen.has(k)) return;
    seen.add(k);
    merged.push(byField.get(k));
  });
  (columns || []).forEach((c) => {
    const k = fieldKey(c);
    if (!k || seen.has(k)) return;
    seen.add(k);
    merged.push(byField.get(k));
  });
  return merged.length ? merged : columns;
}

export function applyColumnPreferences(columns = [], allColumns, columnPrefs) {
  if (!columnPrefs?.visible?.length && !columnPrefs?.order?.length) return columns;
  const byField = mergeColumnPool(columns, allColumns);
  const pool = mergeColumnDefinitions(columns, allColumns);
  let ordered = [];
  if (columnPrefs.order?.length) {
    columnPrefs.order.forEach((f) => {
      const col = byField.get(f);
      if (col) ordered.push(col);
    });
    pool.forEach((c) => {
      const k = fieldKey(c);
      if (!ordered.some((o) => fieldKey(o) === k)) ordered.push(c);
    });
  } else {
    ordered = [...columns];
  }
  if (columnPrefs.visible?.length) {
    const visible = new Set(columnPrefs.visible);
    ordered = ordered.filter((c) => visible.has(fieldKey(c)));
  }
  return ordered.length ? ordered : columns;
}
