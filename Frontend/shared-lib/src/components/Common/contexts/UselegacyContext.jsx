import {
  createContext,
  useState,
  useEffect,
  useContext,
} from "react";
import Loader from "../../fallbacks/Loader";

import { fetchConfig, isAppConfigReady, getAppConfig } from "../../../config";
import { useOptionalAppConfig } from "./AppConfigProvider";

const UseLegacyRBACContext = createContext(null);

export const UseLegacyRBACProvider = ({ children }) => {
  const appConfig = useOptionalAppConfig();
  const [useLegacyRBAC, setUseLegacyRBAC] = useState(
    () => appConfig?.ready && appConfig?.useLegacyRBAC,
  );
  const [useLegacyRBACLoading, setUseLegacyRBACLoading] = useState(
    () => !(appConfig?.ready || isAppConfigReady()),
  );

  useEffect(() => {
    if (appConfig?.ready) {
      setUseLegacyRBAC(appConfig.useLegacyRBAC === true);
      setUseLegacyRBACLoading(false);
      return undefined;
    }

    const cached = getAppConfig();
    if (cached) {
      setUseLegacyRBAC(cached.USE_LEGACY_RBAC === true);
      setUseLegacyRBACLoading(false);
      return undefined;
    }

    let cancelled = false;
    const fetchConfiguration = async () => {
      setUseLegacyRBACLoading(true);
      try {
        const response = await fetchConfig();
        if (!cancelled) {
          setUseLegacyRBAC(response?.USE_LEGACY_RBAC ?? false);
        }
      } catch (error) {
        console.error("Failed to fetch RBAC config:", error);
        if (!cancelled) {
          setUseLegacyRBAC(true);
        }
      } finally {
        if (!cancelled) {
          setUseLegacyRBACLoading(false);
        }
      }
    };

    fetchConfiguration();
    return () => {
      cancelled = true;
    };
  }, [appConfig?.ready, appConfig?.useLegacyRBAC]);

  if (useLegacyRBACLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
        <Loader size="" />
      </div>
    );
  }

  return (
    <UseLegacyRBACContext.Provider
      value={{ useLegacyRBAC, setUseLegacyRBAC, useLegacyRBACLoading }}
    >
      {children}
    </UseLegacyRBACContext.Provider>
  );
};

// Custom hook
export const useLegacyRBACContext = () => {
  const context = useContext(UseLegacyRBACContext);

  if (!context) {
    throw new Error(
      "useLegacyRBACContext must be used within UseLegacyRBACProvider"
    );
  }

  return context;
};