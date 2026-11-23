import React, { useEffect, useState } from "react";
import { Loader } from "@tb/cybersio-platform-shared";
import { API_NOTICE_TEXT_CLASS, parseApiErrorMessage, recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import { IdCard, Pencil, Shield, Trash2, Users } from "lucide-react";
import { getData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
};

function ProductBadge({ code, name }) {
  if (!code && !name) {
    return (
      <span className="inline-flex rounded-md border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
        Platform-wide
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 rounded-lg border border-violet-500/30 bg-violet-500/10 px-3 py-1.5">
      <span className="text-sm font-medium text-slate-900 dark:text-white">{name || code}</span>
      {code && name ? (
        <span className="rounded bg-slate-900/5 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-500 dark:bg-white/10">
          {code}
        </span>
      ) : null}
    </span>
  );
}

function StatCard({ icon: Icon, value, label }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/90 p-4 dark:border-slate-700 dark:bg-slate-800/40">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-400">
        <Icon size={20} strokeWidth={1.75} />
      </div>
      <div>
        <p className="text-2xl font-semibold tabular-nums leading-none text-slate-900 dark:text-white">
          {value}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{label}</p>
      </div>
    </div>
  );
}

function UserRow({ user }) {
  const display = user.display_name || user.username || user.email || "—";
  const initials = display
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <li className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900/40">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">
        {initials}
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{display}</p>
        {user.email ? (
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
        ) : null}
      </div>
    </li>
  );
}

function RoleRow({ role, onSelect }) {
  const clickable = Boolean(onSelect && role?.id);
  const className =
    "rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-left dark:border-slate-700 dark:bg-slate-900/40" +
    (clickable
      ? " w-full cursor-pointer transition hover:border-blue-500/40 hover:bg-blue-500/5 dark:hover:border-blue-500/30"
      : "");

  if (clickable) {
    return (
      <li>
        <button type="button" className={className} onClick={() => onSelect(role)}>
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{role.name}</p>
          {role.description ? (
            <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
              {role.description}
            </p>
          ) : null}
        </button>
      </li>
    );
  }

  return (
    <li className={className}>
      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{role.name}</p>
      {role.description ? (
        <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
          {role.description}
        </p>
      ) : null}
    </li>
  );
}

function DetailSection({ title, children }) {
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{title}</h3>
      {children}
    </section>
  );
}

export default function ProfileDetails({ profileId, summary, onEdit, onDelete, onRoleClick }) {
  const [apiNotice, setApiNotice] = useState("");
  const [detail, setDetail] = useState(summary || null);
  const [loading, setLoading] = useState(Boolean(profileId));
  const [loadNotice, setLoadNotice] = useState("");

  useEffect(() => {
    if (!profileId) return undefined;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadNotice("");
      try {
        const body = await getData(Endpoints.profileById(profileId));
        if (!cancelled) setDetail(body?.data ?? body);
      } catch (err) {
        if (!cancelled) {
          recordApiError(setApiNotice, err, "Failed to load profile.");
          setLoadNotice(parseApiErrorMessage(err, "Failed to load profile."));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  if (loading && !detail) {
    return (
      <div className="flex justify-center py-16">
        <Loader />
      </div>
    );
  }

  if (!detail) {
    return loadNotice ? (
      <p className={`p-5 ${API_NOTICE_TEXT_CLASS}`}>{loadNotice}</p>
    ) : null;
  }

  const roles = detail.roles || [];
  const users = detail.users || [];
  const attributes =
    detail.attributes && typeof detail.attributes === "object" && !Array.isArray(detail.attributes)
      ? Object.entries(detail.attributes)
      : [];

  return (
    <div className="space-y-5 p-5 text-slate-700 dark:text-slate-300">
      {apiNotice ? <FormApiNotice message={apiNotice} className="mb-1" /> : null}

      <div className="flex items-start gap-3">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-400">
          <IdCard size={30} strokeWidth={1.75} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{detail.name}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {detail.description?.trim() || "No description."}
          </p>
          <div className="mt-2.5">
            <ProductBadge code={detail.product_code} name={detail.product_name} />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {onEdit ? (
          <button
            type="button"
            onClick={onEdit}
            className="flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Pencil size={14} />
            Edit profile
          </button>
        ) : null}
        {onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            className="flex min-h-[36px] items-center gap-1.5 rounded-md border border-red-500/40 px-3 py-2 text-xs text-red-600 transition hover:bg-red-500/10 dark:text-red-400"
          >
            <Trash2 size={14} />
            Delete
          </button>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard icon={Users} value={users.length} label="Users assigned" />
        <StatCard icon={Shield} value={roles.length} label="Roles in bundle" />
      </div>

      <DetailSection title="Roles">
        {roles.length ? (
          <ul className="space-y-2">
            {roles.map((role) => (
              <RoleRow key={role.id} role={role} onSelect={onRoleClick} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No roles linked yet.</p>
        )}
      </DetailSection>

      <DetailSection title="Users">
        {users.length ? (
          <ul className="space-y-2">
            {users.map((user) => (
              <UserRow key={user.id} user={user} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No users assigned.</p>
        )}
      </DetailSection>

      {attributes.length > 0 ? (
        <DetailSection title="Attributes">
          <dl className="grid gap-2 sm:grid-cols-2">
            {attributes.map(([key, value]) => (
              <div
                key={key}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900/40"
              >
                <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  {key}
                </dt>
                <dd className="mt-0.5 text-sm text-slate-900 dark:text-slate-100">{String(value)}</dd>
              </div>
            ))}
          </dl>
        </DetailSection>
      ) : null}

      <div className="grid grid-cols-2 gap-4 border-t border-slate-200 pt-4 dark:border-slate-800">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Created</p>
          <p className="mt-1 text-sm">{formatDateTime(detail.created_at)}</p>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Updated</p>
          <p className="mt-1 text-sm">{formatDateTime(detail.updated_at)}</p>
        </div>
      </div>
    </div>
  );
}