import { getBackendAPI, api } from '@tb/cybersio-platform-shared';

export const getData = async (apiUrl, params = {}) => {
    const backend = await getBackendAPI();
    const response = await api.get(`${backend}${apiUrl}`, { params });
    return response?.data?.data || response?.data || null;
}

export const postData = async (apiUrl, payload = {}, headers = {}) => {
    const backend = await getBackendAPI();
    const response = await api.post(`${backend}${apiUrl}`, payload, { headers });
    return response?.data?.data ?? response?.data ?? null;
}

export const deleteData = async (apiUrl, payload = {}, headers = {}) => {
    const backend = await getBackendAPI();
    const response = await api.delete(`${backend}${apiUrl}`, { data: payload, headers });
    return response?.data?.data ?? response?.data ?? null;
}

export const patchData = async (apiUrl, payload = {}, headers = {}) => {
    const backend = await getBackendAPI();
    const response = await api.patch(`${backend}${apiUrl}`, payload, { headers });
    return response?.data?.data ?? response?.data ?? null;
}