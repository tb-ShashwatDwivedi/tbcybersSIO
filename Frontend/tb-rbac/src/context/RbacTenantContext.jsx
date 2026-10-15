import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { api, useSharedUser } from "@tb/cybersio-platform-shared";
import { getTenantById } from "../utils/api/apiHelper";
import {
  canSwitchRbacTenant,
  readStoredTenantId,
  resolveUserTenant,
  writeStoredTenantId,
} from "../utils/tenantAccess";
import { setActiveTenantId, setAttachTenantOnWrites } from "../utils/tenantQuery";
import { installRbacTenantInterceptor } from "../utils/rbacApiTenant";

const RbacTenantContext = createContext(null);

function unwrapTenantPayload(res) {
  if (!res) return null;
  if (res.data && (res.data.slug || res.data.id)) return res.data;
  if (res.slug || res.id) return res;
  return null;
}

function tenantSlugFromApi(tenant) {
  if (!tenant) return "";
  return tenant.slug || tenant.name || "";
}

export function RbacTenantProvider({ children }) {
  const { user, user_info, loading: userLoading } = useSharedUser();
  const sessionUser = user || user_info;
  const canSwitchTenant = canSwitchRbacTenant(sessionUser);
  const homeTenant = useMemo(
    () => resolveUserTenant(sessionUser, null, user_info),
    [sessionUser, user_info]
  );

  const [selectedTenantId, setSelectedTenantIdState] = useState("");
  const [selectedTenantLabel, setSelectedTenantLabel] = useState("");
  const [tenantLabelLoading, setTenantLabelLoading] = useState(false);
  const [tenantRevision, setTenantRevision] = useState(0);

  const effectiveTenantId = canSwitchTenant
    ? selectedTenantId || homeTenant.id || ""
    : homeTenant.id || "";

  const setSelectedTenant = useCallback((tenant) => {
    if (!tenant?.id) return;
    const label = tenant.slug || tenant.label || tenant.name || "";
    setSelectedTenantIdState(tenant.id);
    setSelectedTenantLabel(label);
    writeStoredTenantId(tenant.id);
    setTenantRevision((n) => n + 1);
  }, []);

  useEffect(() => {
    installRbacTenantInterceptor(api);
  }, []);

  useEffect(() => {
    setActiveTenantId(effectiveTenantId || null);
    setAttachTenantOnWrites(canSwitchTenant);
  }, [effectiveTenantId, canSwitchTenant]);

  useEffect(() => {
    if (!canSwitchTenant) return;
    const stored = readStoredTenantId();
    if (stored) {
      setSelectedTenantIdState(stored);
    } else if (homeTenant.id) {
      setSelectedTenantIdState(homeTenant.id);
      writeStoredTenantId(homeTenant.id);
    }
  }, [canSwitchTenant, homeTenant.id]);

  useEffect(() => {
    if (userLoading) return undefined;

    let cancelled = false;
    const tenantId = canSwitchTenant ? selectedTenantId : homeTenant.id;
    if (!tenantId) {
      setSelectedTenantLabel("");
      return undefined;
    }

    const cachedSlug = homeTenant.slug && homeTenant.id === tenantId ? homeTenant.slug : "";
    if (!canSwitchTenant && cachedSlug) {
      setSelectedTenantLabel(cachedSlug);
      return undefined;
    }

    (async () => {
      setTenantLabelLoading(true);
      try {
        const res = await getTenantById(tenantId);
        const tenant = unwrapTenantPayload(res);
        if (cancelled) return;
        const slug = tenantSlugFromApi(tenant);
        setSelectedTenantLabel(slug || cachedSlug || "—");
      } catch {
        if (!cancelled) {
          setSelectedTenantLabel(cachedSlug || homeTenant.name || "—");
        }
      } finally {
        if (!cancelled) setTenantLabelLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    userLoading,
    canSwitchTenant,
    homeTenant.id,
    homeTenant.name,
    homeTenant.slug,
    selectedTenantId,
  ]);

  const displayTenantName = useMemo(() => {
    if (tenantLabelLoading && !selectedTenantLabel) return "Loading…";
    if (selectedTenantLabel) return selectedTenantLabel;
    if (homeTenant.slug) return homeTenant.slug;
    if (homeTenant.name) return homeTenant.name;
    return "—";
  }, [homeTenant.name, homeTenant.slug, selectedTenantLabel, tenantLabelLoading]);

  const value = useMemo(
    () => ({
      canSwitchTenant,
      tenantId: effectiveTenantId,
      tenantName: displayTenantName,
      tenantRevision,
      setSelectedTenant,
      homeTenant,
    }),
    [
      canSwitchTenant,
      displayTenantName,
      effectiveTenantId,
      homeTenant,
      tenantRevision,
      setSelectedTenant,
    ]
  );

  return (
    <RbacTenantContext.Provider value={value}>{children}</RbacTenantContext.Provider>
  );
}

export function useRbacTenant() {
  const ctx = useContext(RbacTenantContext);
  if (!ctx) {
    throw new Error("useRbacTenant must be used within RbacTenantProvider");
  }
  return ctx;
}
