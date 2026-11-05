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
  tenantDisplayLabel,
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

    const homeLabel =
      homeTenant.id === tenantId ? tenantDisplayLabel(homeTenant) : "";
    if (!canSwitchTenant) {
      setSelectedTenantLabel(homeLabel || "—");
      return undefined;
    }

    if (homeLabel) {
      setSelectedTenantLabel(homeLabel);
    }

    (async () => {
      setTenantLabelLoading(true);
      try {
        const res = await getTenantById(tenantId);
        const tenant = unwrapTenantPayload(res);
        if (cancelled) return;
        const label = tenant?.name || tenantSlugFromApi(tenant) || homeLabel || "—";
        setSelectedTenantLabel(label);
      } catch {
        if (!cancelled) {
          setSelectedTenantLabel(homeLabel || "—");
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
    return tenantDisplayLabel(homeTenant);
  }, [homeTenant, selectedTenantLabel, tenantLabelLoading]);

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
