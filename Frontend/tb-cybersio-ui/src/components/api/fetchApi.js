import {
  getBackendAPI,
  api,
  appendSseTokenQuery,
  openCredentialedEventSource,
} from '@tb/cybersio-platform-shared';
import { API } from './main';

export const NAC_NODE_HTTPS_PORT = 9005;

export function getAuthToken() {
  try {
    return (
      sessionStorage.getItem('access_token')
      || localStorage.getItem('access_token')
      || localStorage.getItem('userJWT')
      || ''
    );
  } catch (_) {
    return '';
  }
}

/** SSE URL via platform BACKEND_URL — use with openCredentialedSse (cookies + optional Bearer). */
export async function buildBackendSseUrl(apiPath) {
  const backend = (await getBackendAPI()).replace(/\/$/, '');
  if (!backend) throw new Error('BACKEND_URL is not configured');
  return appendSseTokenQuery(`${backend}${apiPath}`, getAuthToken());
}

/** SSE URL for a tbNAC node: https://{ip}:9005/v1/tbnac/... */
export function buildNacNodeSseUrl(ip, apiPath) {
  const host = String(ip ?? '').trim();
  if (!host) throw new Error('NAC cluster IP is required');
  const base = `https://${host}:${NAC_NODE_HTTPS_PORT}${apiPath}`;
  return appendSseTokenQuery(base, getAuthToken());
}

/** EventSource with credentials (cookies + optional ?token=). */
export function openBackendEventSource(url) {
  return openCredentialedEventSource(url);
}

/** Call a tbNAC node directly: https://{ip}:9005/v1/tbnac/... */
export const getNacNodeData = async (ip, apiPath, params = {}) => {
  const host = String(ip ?? '').trim();
  if (!host) throw new Error('NAC cluster IP is required');

  const base = `https://${host}:${NAC_NODE_HTTPS_PORT}`;
  const query = { ...params };
  const token = getAuthToken();
  if (token) query.token = token;

  const response = await api.get(`${base}${apiPath}`, { params: query, withCredentials: true });
  return response?.data?.data ?? response?.data ?? null;
};

/** True when pagination carries list meta (not an empty `{}` from dashboard APIs). */
function hasPaginationMeta(pagination) {
  if (pagination == null || typeof pagination !== 'object' || Array.isArray(pagination)) {
    return false;
  }
  return (
    pagination.page != null
    || pagination.limit != null
    || pagination.total != null
    || pagination.totalPages != null
    || pagination.offset != null
    || pagination.size != null
    || pagination.count != null
  );
}

/** Normalize GET …/devices body so failed_devices[] is always at top level. */
function normalizeJobDevicesEnvelope(raw) {
  if (!raw || typeof raw !== 'object') return null
  let data = raw.data
  let failed_devices = raw.failed_devices
  let job = raw.job
  let pagination = raw.pagination

  if (data && !Array.isArray(data) && typeof data === 'object') {
    failed_devices = failed_devices ?? data.failed_devices
    job = job ?? data.job
    pagination = pagination ?? data.pagination
    if (Array.isArray(data.data)) data = data.data
    else if (Array.isArray(data.items)) data = data.items
    else data = []
  }
  if (!Array.isArray(data)) data = []
  if (!Array.isArray(failed_devices)) failed_devices = []

  return { ...raw, data, failed_devices, job, pagination }
}

/** Full SNMP job devices envelope: { data, failed_devices, job, pagination }. */
export const getDiscoveryJobDevices = async (jobUuid, params = {}) => {
  const backend = await getBackendAPI();
  const response = await api.get(`${backend}${API.SNMP_DISCOVERY_JOB_DEVICES(jobUuid)}`, {
    params,
    withCredentials: true,
  });
  return normalizeJobDevicesEnvelope(response?.data ?? null);
};

/** Unwrap `{ success, message, data: { device_uuid, … } }` or a bare device row. */
export function normalizeSnmpDeviceResponse(payload) {
  if (!payload || typeof payload !== 'object') return null;
  if (payload.device_uuid) return payload;
  const inner = payload.data;
  if (inner && typeof inner === 'object' && inner.device_uuid) return inner;
  return null;
}

export const getSnmpDevice = async (deviceUuid) => {
  const backend = await getBackendAPI();
  const response = await api.get(
    `${backend}${API.SNMP_DEVICE(deviceUuid)}`,
    { withCredentials: true },
  );
  return normalizeSnmpDeviceResponse(response?.data);
};

export const getData = async (apiUrl, params = {}) => {
    const backend = await getBackendAPI();
    const response = await api.get(`${backend}${apiUrl}`, {
      params,
      withCredentials: true,
    });
    const body = response?.data;
    if (!body) return null;
    // Keep full envelope when list pagination meta is present: { success, data, pagination }
    // Empty `pagination: {}` (common on SIEM dashboard endpoints) must not block unwrapping `data`.
    if (hasPaginationMeta(body.pagination)) {
      return body;
    }
    return body.data ?? body;
}

export const postData = async (apiUrl, payload = {}, headers = {}) => {
    const backend = await getBackendAPI();
    const response = await api.post(`${backend}${apiUrl}`, payload, { headers, withCredentials: true });
    return response?.data?.data ?? response?.data ?? null;
}

/** Multipart upload — strip default application/json so File bytes are sent. */
export const postFormData = async (apiUrl, formData) => {
  const backend = await getBackendAPI();
  const response = await api.post(`${backend}${apiUrl}`, formData, {
    withCredentials: true,
    transformRequest: [(data, headers) => {
      if (data instanceof FormData) {
        delete headers['Content-Type'];
      }
      return data;
    }],
  });
  return response?.data?.data ?? response?.data ?? null;
};

export const deleteData = async (apiUrl, payload = {}, headers = {}) => {
    const backend = await getBackendAPI();
    const response = await api.delete(`${backend}${apiUrl}`, { data: payload, headers, withCredentials: true });
    return response?.data?.data ?? response?.data ?? null;
}

export const putData = async (apiUrl, payload = {}, headers = {}) => {
    const backend = await getBackendAPI();
    const response = await api.put(`${backend}${apiUrl}`, payload, { headers, withCredentials: true });
    return response?.data?.data ?? response?.data ?? null;
}

export const patchData = async (apiUrl, payload = {}, headers = {}) => {
    const backend = await getBackendAPI();
    const response = await api.patch(`${backend}${apiUrl}`, payload, { headers, withCredentials: true });
    return response?.data?.data ?? response?.data ?? null;
}