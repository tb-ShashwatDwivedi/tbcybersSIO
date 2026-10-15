import { getBackendAPI, api } from '@tb/cybersio-platform-shared';
import {
  appendTenantIdToUrl,
  isTenantCatalogUrl,
  shouldAttachTenantToReads,
  shouldAttachTenantToWrites,
} from '../tenantQuery';

export const apiClient = api;

function withTenantOnRead(url) {
  if (!shouldAttachTenantToReads()) return url;
  if (isTenantCatalogUrl(url)) return url;
  return appendTenantIdToUrl(url);
}

function withTenantOnWrite(url) {
  if (!shouldAttachTenantToWrites()) return url;
  if (isTenantCatalogUrl(url)) return url;
  return appendTenantIdToUrl(url);
}

export const postData = async (url, payload, headers = {}) => {
  const backendUrl = await getBackendAPI();
  const response = await apiClient.post(withTenantOnWrite(backendUrl + url), payload, { headers });
  return response.data;
};
export const getData = async (url, headers = {}) => {
  const backendUrl = await getBackendAPI();
  const response = await apiClient.get(withTenantOnRead(backendUrl + url), { headers });
  return response.data;
};

/** GET /v2/api/tenants/:id — never adds tenantId query (home tenant slug for non–super-admin). */
export const getTenantById = async (tenantId, headers = {}) => {
  if (!tenantId) return null;
  const backendUrl = await getBackendAPI();
  const path = `/v2/api/tenants/${encodeURIComponent(tenantId)}`;
  const response = await apiClient.get(`${backendUrl}${path}`, { headers });
  return response.data;
};
export const putData = async (url, payload, headers = {}) => {
  const backendUrl = await getBackendAPI();
  const response = await apiClient.put(withTenantOnWrite(backendUrl + url), payload, { headers });
  return response.data;
};

export const patchData = async (url, payload, headers = {}) => {
  const backendUrl = await getBackendAPI();
  const response = await apiClient.patch(withTenantOnWrite(backendUrl + url), payload, { headers });
  return response.data;
};
export const deleteData = async (url, payload = {}, headers = {}) => {
  const backendUrl = await getBackendAPI();
  const response = await apiClient.delete(withTenantOnWrite(backendUrl + url), { data: payload, headers });
  return response.data;
}
