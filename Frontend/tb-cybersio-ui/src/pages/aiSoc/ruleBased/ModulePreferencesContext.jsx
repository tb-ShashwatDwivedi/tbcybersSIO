import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useSharedUser } from '@tb/cybersio-platform-shared';
import { fetchModulePreferences, saveModulePreferences } from './modulePreferencesApi';

const ModulePreferencesContext = createContext(null);
const cache = new Map();

function cacheKey(userId, moduleKey) {
  return `${userId}::${moduleKey}`;
}

export function ModulePreferencesProvider({ children }) {
  const { user_info } = useSharedUser();
  const userId = user_info?.user_name || user_info?.username || user_info?.sub || null;
  const prevUser = useRef(userId);
  const draftsRef = useRef(new Map());
  const payloadBuildersRef = useRef(new Map());
  const [draftVersion, setDraftVersion] = useState(0);
  const [builderVersion, setBuilderVersion] = useState(0);

  useEffect(() => {
    if (prevUser.current && prevUser.current !== userId) {
      cache.clear();
      draftsRef.current.clear();
      payloadBuildersRef.current.clear();
      setDraftVersion((v) => v + 1);
      setBuilderVersion((v) => v + 1);
    }
    prevUser.current = userId;
  }, [userId]);

  const getEffective = useCallback(
    (moduleKey) => {
      if (!userId || !moduleKey) return null;
      const ck = cacheKey(userId, moduleKey);
      return { ...(cache.get(ck) || {}), ...(draftsRef.current.get(ck) || {}) };
    },
    [userId, draftVersion],
  );

  const loadSettings = useCallback(
    async (moduleKey) => {
      if (!userId || !moduleKey) return null;
      const ck = cacheKey(userId, moduleKey);
      if (cache.has(ck)) return cache.get(ck);
      try {
        const settings = await fetchModulePreferences(moduleKey);
        cache.set(ck, settings || {});
        return settings;
      } catch {
        cache.set(ck, {});
        return null;
      }
    },
    [userId],
  );

  const registerPayloadBuilder = useCallback((moduleKey, fn) => {
    if (!moduleKey || typeof fn !== 'function') return () => {};
    if (!payloadBuildersRef.current.has(moduleKey)) {
      payloadBuildersRef.current.set(moduleKey, new Set());
    }
    const set = payloadBuildersRef.current.get(moduleKey);
    set.add(fn);
    setBuilderVersion((v) => v + 1);
    return () => {
      set.delete(fn);
      if (set.size === 0) payloadBuildersRef.current.delete(moduleKey);
      setBuilderVersion((v) => v + 1);
    };
  }, []);

  const hasPayloadBuilder = useCallback(
    (moduleKey) => Boolean(payloadBuildersRef.current.get(moduleKey)?.size),
    [builderVersion],
  );

  const buildSavePayload = useCallback((moduleKey) => {
    const set = payloadBuildersRef.current.get(moduleKey);
    if (!set?.size) return {};
    return [...set].reduce((acc, fn) => ({ ...acc, ...(fn() || {}) }), {});
  }, [builderVersion]);

  const saveSettings = useCallback(
    async (moduleKey, partial = {}) => {
      if (!userId || !moduleKey) return { ok: false };
      const ck = cacheKey(userId, moduleKey);
      const merged = { ...(cache.get(ck) || {}), ...partial };
      cache.set(ck, merged);
      setDraftVersion((v) => v + 1);
      try {
        await saveModulePreferences(moduleKey, merged);
        return { ok: true };
      } catch {
        return { ok: false };
      }
    },
    [userId],
  );

  const value = useMemo(
    () => ({
      userId,
      loadSettings,
      saveSettings,
      getEffective,
      registerPayloadBuilder,
      hasPayloadBuilder,
      buildSavePayload,
      builderVersion,
    }),
    [
      userId,
      loadSettings,
      saveSettings,
      getEffective,
      registerPayloadBuilder,
      hasPayloadBuilder,
      buildSavePayload,
      builderVersion,
    ],
  );

  return (
    <ModulePreferencesContext.Provider value={value}>{children}</ModulePreferencesContext.Provider>
  );
}

export function useModulePreferencesContext() {
  return useContext(ModulePreferencesContext);
}

export function useModulePreferences(moduleKey, { enabled = true } = {}) {
  const ctx = useModulePreferencesContext();
  const [hydrated, setHydrated] = useState(false);
  const loadedKeyRef = useRef(null);

  useEffect(() => {
    if (!enabled || !moduleKey || !ctx?.userId) {
      setHydrated(true);
      return;
    }
    if (loadedKeyRef.current === moduleKey) return;
    loadedKeyRef.current = moduleKey;
    let cancelled = false;
    setHydrated(false);
    ctx.loadSettings(moduleKey).then(() => {
      if (!cancelled) setHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, [moduleKey, enabled, ctx?.userId, ctx?.loadSettings]);

  const settings = useMemo(() => {
    if (!enabled || !moduleKey || !ctx) return null;
    return ctx.getEffective(moduleKey);
  }, [enabled, moduleKey, ctx, hydrated]);

  return { settings, hydrated, userId: ctx?.userId };
}
