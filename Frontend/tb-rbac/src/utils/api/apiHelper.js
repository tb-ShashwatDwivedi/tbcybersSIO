import { getBackendAPI, api } from '@tb/cybersio-platform-shared';
import { appendTenantIdToUrl, shouldAttachTenantToReads, shouldAttachTenantToWrites } from '../tenantQuery';

export const apiClient = api;

function withTenantOnRead(url) {
  if (!shouldAttachTenantToReads()) return url;
  return appendTenantIdToUrl(url);
}

function withTenantOnWrite(url) {
  if (!shouldAttachTenantToWrites()) return url;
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
}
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
