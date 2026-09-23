import { getBackendAPI, api } from '@tb/cybersio-platform-shared';
export const apiClient = api;

export const postData = async (url, payload, headers = {}) => {
  const backendUrl = await getBackendAPI();
  const response = await apiClient.post(backendUrl + url, payload, { headers });
  return response.data;
};
export const getData = async (url, headers = {}) => {
  const backendUrl = await getBackendAPI();
  console.log("url", backendUrl + url);

  const response = await apiClient.get(backendUrl + url, { headers });
  return response.data;
}
export const putData = async (url, payload, headers = {}) => {
  const backendUrl = await getBackendAPI();
  console.log("url",  url);
  const response = await apiClient.put(backendUrl + url, payload, { headers });
  return response.data;
};

export const patchData = async (url, payload, headers = {}) => {
  const backendUrl = await getBackendAPI();
  const response = await apiClient.patch(backendUrl + url, payload, { headers });
  return response.data;
};
export const deleteData = async (url, payload = {}, headers = {}) => {
  const backendUrl = await getBackendAPI();
  const response = await apiClient.delete(backendUrl + url, { data: payload, headers });
  return response.data;
}