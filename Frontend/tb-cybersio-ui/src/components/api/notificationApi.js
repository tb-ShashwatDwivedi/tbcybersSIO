import { getBackendAPI, api, fetchConfig } from '@tb/cybersio-platform-shared';

let cachedApiKey = null;

async function getNotificationApiKey() {
  if (cachedApiKey) return cachedApiKey;
  const config = await fetchConfig();
  console.log('config', config);
  cachedApiKey = config?.['X-API-Key'] || '';
  return cachedApiKey;
}

async function notificationHeaders(extra = {}) {
  const apiKey = await getNotificationApiKey();
  return {
    ...extra,
    ...(apiKey ? { 'X-API-Key': apiKey } : {}),
  };
}

function unwrapBody(body) {
  if (!body) return null;
  if (typeof body === 'object' && !Array.isArray(body) && 'data' in body) {
    return body.data ?? body;
  }
  return body;
}

/** Notification setup APIs — sends X-API-Key from config.json. */
export async function getNotificationData(apiUrl, params = {}) {
  const backend = await getBackendAPI();
  const response = await api.get(`${backend}${apiUrl}`, {
    params,
    headers: await notificationHeaders(),
  });
  return unwrapBody(response?.data);
}

export async function postNotificationData(apiUrl, payload = {}) {
  const backend = await getBackendAPI();
  const response = await api.post(`${backend}${apiUrl}`, payload, {
    headers: await notificationHeaders(),
  });
  return unwrapBody(response?.data);
}

export async function deleteNotificationData(apiUrl, payload = {}) {
  const backend = await getBackendAPI();
  const response = await api.delete(`${backend}${apiUrl}`, {
    data: payload,
    headers: await notificationHeaders(),
  });
  return unwrapBody(response?.data);
}
