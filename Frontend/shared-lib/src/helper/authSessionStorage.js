export function hasStoredUserSession() {
  try {
    const raw = localStorage.getItem('user_info');
    return !!(raw && String(raw).trim());
  } catch (_) {
    return false;
  }
}

export function readStoredJson(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null || raw === '') return fallback;
    return JSON.parse(raw);
  } catch (_) {
    return fallback;
  }
}
