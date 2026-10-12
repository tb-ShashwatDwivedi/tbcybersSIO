import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { api, useSharedUser } from "@tb/cybersio-platform-shared";
import { getData } from "../utils/api/apiHelper";
import { Endpoints } from "../utils/api/Endpoints";
import {
  canSwitchRbacTenant,
  readStoredTenantId,
  resolveUserTenant,
  writeStoredTenantId,
} from "../utils/tenantAccess";
import { setActiveTenantId, setAttachTenantOnWrites } from "../utils/tenantQuery";
import { installRbacTenantInterceptor } from "../utils/rbacApiTenant";

const RbacTenantContext = createContext(null);

function tenantLabelFromApi(tenant) {
  if (!tenant) return "";
  return tenant.slug || tenant.name || tenant.id || "";
}

export function RbacTenantProvider({ children }) {
  const { user, user_info } = useSharedUser();
  const sessionUser = user || user_info;
  const canSwitchTenant = canSwitchRbacTenant(sessionUser);
  const homeTenant = useMemo(
    () => resolveUserTenant(sessionUser, null, user_info),
    [sessionUser, user_info]
  );

  const [selectedTenantId, setSelectedTenantIdState] = useState("");
  const [selectedTenantLabel, setSelectedTenantLabel] = useState("");
  const [tenantRevision, setTenantRevision] = useState(0);

  const effectiveTenantId = canSwitchTenant
    ? selectedTenantId || homeTenant.id || ""
    : homeTenant.id || "";

  const setSelectedTenant = useCallback((tenant) => {
    if (!tenant?.id) return;
    const label = tenant.slug || tenant.label || tenant.name || tenant.id;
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
    let cancelled = false;
    const tenantId = canSwitchTenant ? selectedTenantId : homeTenant.id;
    if (!tenantId) return undefined;

    (async () => {
      try {
        const res = await getData(Endpoints.tenantById(tenantId));
        const tenant = res?.data ?? res;
        if (cancelled || !tenant) return;
        const label = tenantLabelFromApi(tenant);
        if (canSwitchTenant) setSelectedTenantLabel(label);
        else setSelectedTenantLabel(label);
      } catch {
        if (!cancelled) {
          const fallback = homeTenant.slug || homeTenant.name || tenantId;
          setSelectedTenantLabel(fallback);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [canSwitchTenant, homeTenant.id, homeTenant.name, homeTenant.slug, selectedTenantId]);

  const value = useMemo(
    () => ({
      canSwitchTenant,
      tenantId: effectiveTenantId,
      tenantName: selectedTenantLabel || homeTenant.slug || homeTenant.name || effectiveTenantId || "—",
      tenantRevision,
      setSelectedTenant,
      homeTenant,
    }),
    [
      canSwitchTenant,
      effectiveTenantId,
      homeTenant,
      selectedTenantLabel,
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
