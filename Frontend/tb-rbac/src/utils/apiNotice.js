export function parseApiErrorMessage(err, fallback = "Request failed.") {
  const data = err?.response?.data;
  if (typeof data === "string" && data.trim()) return data.trim();
  if (data?.message) return String(data.message);
  if (data?.error) return String(data.error);
  if (Array.isArray(data?.errors) && data.errors.length) {
    return data.errors.map((e) => e?.message || e).join(", ");
  }
  if (err?.message) return String(err.message);
  return fallback;
}

export const API_NOTICE_TEXT_CLASS = "text-sm text-slate-600 dark:text-slate-400";

export function recordApiError(setMessage, err, fallback) {
  if (typeof setMessage === "function") {
    setMessage(parseApiErrorMessage(err, fallback));
  }
}

/** Neutral inline help under a field when the API message clearly refers to it. */
export function fieldHelpFromApiMessage(message, field) {
  if (!message) return "";
  const m = message.toLowerCase();
  if (field === "password" && m.includes("password")) return message;
  if (field === "email" && m.includes("email")) return message;
  if (field === "username" && m.includes("username")) return message;
  return "";
}

/**
 * Show API errors as FormApiNotice or field helpText (not red field errors).
 * fieldHelps: { password: setPasswordHelp, ... }
 */
export function recordFormApiError(err, fallback, { setNotice, fieldHelps = {} }) {
  const message = parseApiErrorMessage(err, fallback);
  let onField = false;
  Object.entries(fieldHelps).forEach(([field, setter]) => {
    if (typeof setter !== "function") return;
    const hint = fieldHelpFromApiMessage(message, field);
    if (hint) {
      setter(hint);
      onField = true;
    } else {
      setter("");
    }
  });
  if (typeof setNotice === "function") {
    setNotice(onField ? "" : message);
  }
}