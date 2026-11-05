import { useEffect, useState } from "react";
import api from "../helper/apiInterceptor";
import { fetchConfig } from "../config";

async function resolveBackendUrl() {
  try {
    const config = await fetchConfig();
    if (config?.BACKEND_URL) {
      return config?.BACKEND_URL;
    }
  } catch {
    /* config unavailable — use stored URL */
  }
  return localStorage.getItem("BACKEND_URL") || "";
}
export const useFetchData = (url, deps) => {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (!url) {
            setLoading(false);
            return;
        }

        const fetchData = async () => {
            try {
                setLoading(true);
                setError(null);
                const backendUrl = await resolveBackendUrl();

                if (!backendUrl) {
                  throw new Error("Backend URL not configured");
                }
                
                const response = await api.get(backendUrl + url);
                setData(response.data);
            } catch (err) {
                setError(err?.response?.data?.message || err?.message || "An error occurred");
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [url, ...deps]);

    return { data, loading, error };
}