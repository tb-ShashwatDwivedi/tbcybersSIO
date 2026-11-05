const EMAIL_MAX_LENGTH = 255;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Trim and lowercase for storage and lookup. Returns null if input is not a non-empty string.
 */
export function normalizeEmail(value) {
  if (value == null) return null;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const normalized = trimmed.toLowerCase();
  if (normalized.length > EMAIL_MAX_LENGTH) return null;
  return normalized;
}

export function isValidEmailFormat(email) {
  if (!email || typeof email !== 'string') return false;
  return EMAIL_PATTERN.test(email);
}

/**
 * Normalize and validate email for user create/update/login.
 * @returns {string|null}
 */
export function parseEmailForAuth(value) {
  const normalized = normalizeEmail(value);
  if (!normalized || !isValidEmailFormat(normalized)) return null;
  return normalized;
}
