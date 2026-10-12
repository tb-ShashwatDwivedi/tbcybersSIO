import { useEffect, useRef } from 'react';
import { useModulePreferencesContext } from './ModulePreferencesContext';

export function useRegisterModuleViewSave(moduleKey, buildPayload, enabled = true) {
  const ctx = useModulePreferencesContext();
  const buildRef = useRef(buildPayload);
  buildRef.current = buildPayload;

  useEffect(() => {
    if (!enabled || !moduleKey || !ctx?.registerPayloadBuilder) return undefined;
    return ctx.registerPayloadBuilder(moduleKey, () => buildRef.current());
  }, [moduleKey, enabled, ctx?.registerPayloadBuilder]);
}
