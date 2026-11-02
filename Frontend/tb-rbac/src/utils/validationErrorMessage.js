const AUTH_FIELD_LABELS = {
  validityDays: "Password validity (days)",
  maxFailedAttempts: "Max failed attempts",
  lockDurationMinutes: "Temporary lock duration (minutes)",
  attemptWindowMinutes: "Failed-attempt counting window (minutes)",
  permanentEscalationAttempts: "Permanent escalation attempts",
  permanentEscalationWindowMinutes: "Permanent escalation window (minutes)",
  enabled: "Enabled",
  lockoutType: "Lockout type",
};

function friendlyFieldLabel(path) {
  if (!path || typeof path !== "string") return "Field";
  if (AUTH_FIELD_LABELS[path]) return AUTH_FIELD_LABELS[path];
  return path
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

/** express-validator `details[]` → multi-line user-facing text. */
export function formatValidationDetails(details) {
  if (!Array.isArray(details) || details.length === 0) return "";
  return details
    .map((d) => {
      const label = friendlyFieldLabel(d?.path);
      const msg = d?.msg || "Invalid value";
      return `${label}: ${msg}`;
    })
    .join(", ");
}
