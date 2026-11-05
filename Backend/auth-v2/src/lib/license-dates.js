/** Grace end = end_date + grace_days (no generated column — PG requires immutable gens). */
export function graceEndDate(license) {
  const end = new Date(license?.end_date);
  if (Number.isNaN(end.getTime())) return end;
  const days = Number(license?.grace_days ?? 0);
  return new Date(end.getTime() + days * 86400000);
}

export function isWithinLicenseWindow(license) {
  const now = new Date();
  const start = new Date(license.start_date);
  const graceEnd = graceEndDate(license);
  return now >= start && now <= graceEnd;
}
