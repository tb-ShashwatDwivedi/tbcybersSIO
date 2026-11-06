import { getToken } from './getToken';

/** Bearer fallback when cookies are blocked; cookies still sent via credentials: 'include'. */
export function getAuthHeaders(extra = {}) {
  const headers = { ...(extra || {}) };
  const token = getToken();
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export function fetchWithCredentials(url, options = {}) {
  const { headers, credentials, ...rest } = options;
  return fetch(url, {
    ...rest,
    credentials: credentials ?? 'include',
    headers: {
      ...getAuthHeaders(),
      ...(headers || {}),
    },
  });
}
