export const SIEM_TIME_ZONE = 'Asia/Kolkata';

export function formatIstDateTime(value, { withSeconds = true } = {}) {
  if (value == null || value === '') return '-';
  try {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString('en-IN', {
      timeZone: SIEM_TIME_ZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      ...(withSeconds ? { second: '2-digit' } : {}),
      hour12: false,
    });
  } catch {
    return String(value);
  }
}
