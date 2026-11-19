import { ValidationError } from './app-error.js';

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

export function parseLicenseTimestamp(value, fieldName) {
  if (value == null || value === '') {
    throw new ValidationError(`${fieldName} is required`);
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new ValidationError(`Invalid ${fieldName}`);
  }
  return d;
}

export function assertLicenseDateRange(startDate, endDate) {
  const start = parseLicenseTimestamp(startDate, 'start_date');
  const end = parseLicenseTimestamp(endDate, 'end_date');
  if (end <= start) {
    throw new ValidationError('end_date must be after start_date');
  }
}
