import React, { useEffect, useState } from "react";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import toast from "react-hot-toast";
import { IdCard, Pencil, Trash2 } from "lucide-react";
import { getData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
};

function ProductTag({ code, name }) {
  if (!code && !name) {
    return (
      <span className="inline-flex rounded-lg bg-slate-100 px-2.5 py-1 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200">
        Platform-wide
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col gap-0.5">
      <span className="text-sm font-medium text-slate-900 dark:text-white">{name || code}</span>
      {code ? <span className="text-xs text-slate-500">{code}</span> : null}
    </span>
  );
}

function getApiErrorMessage(err, fallback) {
  const data = err?.response?.data;
  if (data?.message) return data.message;
  if (data?.error) return data.error;
  return err?.message || fallback;
}

export default function ProfileDetails({
  profileId, summary, onEdit, onDelete }) {
  const [apiNotice, setApiNotice] = useState("");
  const [detail, setDetail] = useState(summary || null);
  const [loading, setLoading] = useState(Boolean(profileId));

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const body = await getData(Endpoints.profileById(profileId));
        if (!cancelled) setDetail(body?.data ?? body);
      } catch (err) {
        if (!cancelled) recordApiError(setApiNotice, err, "Failed to load profile.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  if (loading && !detail) {
    return <p className="p-5 text-sm text-slate-500">Loading profile…</p>;
  }

  if (!detail) {
    return apiNotice ? (
      <div className="p-5">
        <FormApiNotice message={apiNotice} />
      </div>
    ) : null;
  }

  const roles = detail.roles || [];
  const users = detail.users || [];
  const attributes =
    detail.attributes && typeof detail.attributes === "object" && !Array.isArray(detail.attributes)
      ? Object.entries(detail.attributes)
      : [];

  return (
    <div className="space-y-6 p-5 text-slate-700 dark:text-slate-300">
      <FormApiNotice message={apiNotice} className="mb-3" />
      <div className="flex items-start gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-700 dark:text-violet-300">
          <IdCard size={28} strokeWidth={1.75} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {detail.name}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {detail.description || "No description."}
          </p>
          <div className="mt-3">
            <ProductTag code={detail.product_code} name={detail.product_name} />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {onEdit ? (
          <button
            type="button"
            onClick={onEdit}
            className="flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
          >
            <Pencil size={15} />
            Edit profile
          </button>
        ) : null}
        {onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            className="flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm text-red-600 transition hover:bg-red-500/10 dark:text-red-400"
          >
            <Trash2 size={15} />
            Delete
          </button>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/50">
          <p className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {users.length}
          </p>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">Users assigned</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/50">
          <p className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {roles.length}
          </p>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">Roles in bundle</p>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Roles</h3>
        {roles.length ? (
          <ul className="mt-2 space-y-1.5">
            {roles.map((role) => (
              <li
                key={role.id}
                className="rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/50"
              >
                <span className="font-medium text-slate-900 dark:text-slate-100">{role.name}</span>
                {role.description ? (
                  <span className="mt-0.5 block text-xs text-slate-500">{role.description}</span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No roles linked yet.</p>
        )}
      </div>

      <div>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Users</h3>
        {users.length ? (
          <ul className="mt-2 space-y-1.5">
            {users.map((user) => (
              <li
                key={user.id}
                className="rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/50"
              >
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {user.display_name || user.username}
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">{user.email}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No users assigned.</p>
        )}
      </div>

      {attributes.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Attributes</h3>
          <dl className="mt-2 grid gap-2 sm:grid-cols-2">
            {attributes.map(([key, value]) => (
              <div key={key} className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
                <dt className="text-xs text-slate-500">{key}</dt>
                <dd className="text-sm text-slate-900 dark:text-slate-100">{String(value)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <div className="grid gap-3 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800">
        <p>
          <span className="text-slate-400">ID </span>
          <span className="font-mono text-slate-600 dark:text-slate-400">{detail.id}</span>
        </p>
        <p>Created {formatDateTime(detail.created_at)}</p>
        <p>Updated {formatDateTime(detail.updated_at)}</p>
      </div>
    </div>
  );
}
