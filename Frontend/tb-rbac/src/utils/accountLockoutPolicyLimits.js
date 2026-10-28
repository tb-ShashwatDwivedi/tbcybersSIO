/** Matches PUT /api/auth/security/account-lockout validators in api-gateway auth routes. */
export const LOCKOUT_MAX_FAILED_ATTEMPTS = { min: 1, max: 50 };
export const LOCKOUT_DURATION_MINUTES = { min: 1, max: 1440 };
export const LOCKOUT_ATTEMPT_WINDOW_MINUTES = { min: 1, max: 1440 };

export function policyRangeLabel({ min, max }, unit = "") {
  const suffix = unit ? ` ${unit}` : "";
  return `Allowed range: ${min}–${max}${suffix}`;
}
