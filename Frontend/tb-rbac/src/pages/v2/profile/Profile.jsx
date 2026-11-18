import React, { useEffect, useMemo, useState } from "react";
import {
  Loader,
  normalizeRoleNames,
  useSharedUser as useUser,
} from "@tb/cybersio-platform-shared";
import PageHeader from "../common/PageHeader";
import { useRbacTenant } from "../../../context/RbacTenantContext";
import { getData } from "../../../utils/api/apiHelper";

function formatIdentitySource(source) {
  const labels = {
    local: "Local DB",
    "ad/ldap": "AD/LDAP",
    saml: "SAML",
    oidc: "OIDC",
  };
  const key = String(source || "").toLowerCase();
  return labels[key] || source || "—";
}

function mapItemNames(items) {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => {
      if (typeof item === "string") return item;
      return item?.name ?? item?.label ?? item?.display_name ?? "";
    })
    .filter(Boolean);
}

function formatStatus(status) {
  if (!status) return "—";
  const value = String(status);
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

export default function Profile() {
  const { user_info, user, loading } = useUser();
  const { tenantName } = useRbacTenant();
  const [meLoading, setMeLoading] = useState(true);
  const [meUser, setMeUser] = useState(null);

  // Session context is hydrated at login; refetch so role/group changes show without re-login.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setMeLoading(true);
      try {
        const res = await getData("/v2/api/auth/me");
        const data = res?.data ?? res;
        if (!cancelled && data) setMeUser(data);
      } catch {
        if (!cancelled) setMeUser(null);
      } finally {
        if (!cancelled) setMeLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const sessionUser = meUser || user || user_info;

  const display = useMemo(() => {
    if (!sessionUser) {
      return {
        name: "—",
        email: "—",
        roles: [],
        groups: [],
        tenant: tenantName || "—",
        status: "—",
        source: "—",
        profiles: [],
      };
    }

    const name =
      sessionUser.display_name ||
      sessionUser.displayName ||
      sessionUser.name ||
      sessionUser.username ||
      "—";
    const email = sessionUser.email || sessionUser.user_email || "—";
    const roles = normalizeRoleNames(sessionUser.roles);
    const groups = mapItemNames(sessionUser.groups);
    const profiles = mapItemNames(sessionUser.profiles);

    return {
      name,
      email,
      roles,
      groups,
      tenant: tenantName || sessionUser.tenant_slug || sessionUser.tenant_name || "—",
      status: formatStatus(sessionUser.status),
      source: formatIdentitySource(
        sessionUser.identity_source || sessionUser.identitySource,
      ),
      profiles,
    };
  }, [sessionUser, tenantName]);

  if (loading || meLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader />
      </div>
    );
  }

  return (
    <div className="min-h-full text-slate-700 dark:text-slate-300">
      <PageHeader
        title="Profile"
        description="Your CyberSIO identity and authorization context"
      />

      <div className="max-w-2xl space-y-4">
        <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900/60">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-lg font-semibold text-white">
            {display.name
              .split(" ")
              .map((n) => n[0])
              .join("")
              .slice(0, 2)
              .toUpperCase()}
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{display.name}</h2>
            <p className="text-sm text-slate-500">{display.email}</p>
            <p className="mt-1 text-xs text-slate-500">
              {display.status} · {display.source}
            </p>
          </div>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900/60">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Identity</h3>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
            <div>
              <dt className="text-slate-500">Tenant</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">{display.tenant}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Auth Profile</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">
                {display.profiles.length ? display.profiles.join(", ") : "—"}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900/60">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Roles</h3>
          <div className="flex flex-wrap gap-2">
            {display.roles.length ? (
              display.roles.map((r) => (
                <span key={r} className="rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-1 text-xs text-blue-700 dark:text-blue-400">
                  {r}
                </span>
              ))
            ) : (
              <span className="text-sm text-slate-500">No roles assigned</span>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900/60">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Groups</h3>
          <div className="flex flex-wrap gap-2">
            {display.groups.length ? (
              display.groups.map((g) => (
                <span key={g} className="rounded-md border border-slate-300 px-2 py-1 text-xs dark:border-slate-600">
                  {g}
                </span>
              ))
            ) : (
              <span className="text-sm text-slate-500">No groups</span>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
