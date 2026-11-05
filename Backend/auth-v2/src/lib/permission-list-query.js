/**
 * Maps list API ?status= to permission catalog filter.
 * Frontend may send active/inactive; legacy clients may send disabled.
 */
export function parsePermissionIncludeDisabled(status) {
  const raw = String(status ?? '').trim().toLowerCase();
  if (!raw || raw === 'all') return 'all';
  if (raw === 'disabled' || raw === 'inactive') return 'disabled';
  return false;
}
