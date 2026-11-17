import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import Loader from '../../fallbacks/Loader';
import { fetchConfig, isAppConfigReady, getAppConfig } from '../../../config';

const AppConfigContext = createContext(null);

export function useAppConfig() {
  const ctx = useContext(AppConfigContext);
  if (!ctx) {
    throw new Error('useAppConfig must be used within AppConfigProvider');
  }
  return ctx;
}

/** Optional hook — safe when provider is absent (standalone tooling). */
export function useOptionalAppConfig() {
  return useContext(AppConfigContext);
}

export function AppConfigProvider({
  children,
  fallback = null,
  blockUntilReady = true,
}) {
  const [ready, setReady] = useState(() => isAppConfigReady());
  const [config, setConfig] = useState(() => getAppConfig());
  const [error, setError] = useState(null);

  useEffect(() => {
    if (ready && config) return undefined;

    let cancelled = false;
    (async () => {
      try {
        const merged = await fetchConfig();
        if (!cancelled) {
          setConfig(merged);
          setReady(true);
          setError(null);
        }
      } catch (err) {
        console.error('[AppConfigProvider] Failed to load app config:', err);
        if (!cancelled) {
          setError(err);
          setReady(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ready, config]);

  const value = useMemo(
    () => ({
      config: config || {},
      ready,
      error,
      useLegacyRBAC: config?.USE_LEGACY_RBAC === true,
    }),
    [config, ready, error],
  );

  if (blockUntilReady && !ready) {
    if (fallback) return fallback;
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
        <Loader size="" />
      </div>
    );
  }

  return (
    <AppConfigContext.Provider value={value}>{children}</AppConfigContext.Provider>
  );
}