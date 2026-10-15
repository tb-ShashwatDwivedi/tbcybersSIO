import React, { useMemo } from "react";
import { useSharedUser as useUser } from "@tb/cybersio-platform-shared";
import PageHeader from "../common/PageHeader";
import { useRbacMock } from "../../../mock/RbacMockContext";

export default function Profile() {
  const { user_info, userProfile } = useUser();
  const { users } = useRbacMock();

  const display = useMemo(() => {
    const email =
      user_info?.email ||
      userProfile?.email ||
      user_info?.user_email ||
      "";
    const name =
      user_info?.name ||
      userProfile?.name ||
      user_info?.username ||
      "";
    const mock =
      users.find((u) => email && u.email?.toLowerCase() === String(email).toLowerCase()) ||
      users.find((u) => u.status === "Active") ||
      users[0];

    return {
      name: name || mock?.name || "Unknown user",
      email: email || mock?.email || "—",
      roles: mock?.roles || [],
      groups: mock?.groups || [],
      tenant: mock?.tenant || "—",
      status: mock?.status || "Active",
      source: mock?.source || "—",
      profile: mock?.profile || "—",
    };
  }, [user_info, userProfile, users]);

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
              <dd className="font-medium text-slate-900 dark:text-slate-100">{display.profile}</dd>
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
