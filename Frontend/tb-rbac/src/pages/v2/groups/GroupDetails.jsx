import React, { useEffect, useState } from "react";
import { API_NOTICE_TEXT_CLASS, parseApiErrorMessage } from "../../../utils/apiNotice";
import { Loader } from "@tb/cybersio-platform-shared";
import { Pencil, Trash2, Users as UsersIcon } from "lucide-react";
import { getData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import {
  formatGroupSource,
  isDirectoryManagedGroup,
  unwrapEntity,
} from "./groupUtils";

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
};

function EnabledBadge({ enabled }) {
  const on = enabled === true || enabled === "true";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm font-medium ${
        on
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          : "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400"
      }`}
    >
      <span className="h-2 w-2 rounded-full bg-current" />
      {on ? "Enabled" : "Disabled"}
    </span>
  );
}

function ChipList({ items, emptyLabel }) {
  if (!items?.length) {
    return <p className="text-sm text-slate-500">{emptyLabel}</p>;
  }
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li
          key={item.id}
          className="rounded-md bg-slate-100 px-2.5 py-1 text-sm text-slate-800 dark:bg-slate-800 dark:text-slate-200"
        >
          {item.display_name || item.name || item.username || item.email || item.id}
        </li>
      ))}
    </ul>
  );
}

export default function GroupDetails({ groupId, summary, onEdit, onDelete }) {
  const [detail, setDetail] = useState(summary || null);
  const [loading, setLoading] = useState(Boolean(groupId));
  const [loadNotice, setLoadNotice] = useState("");

  useEffect(() => {
    if (!groupId) return undefined;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadNotice("");
      try {
        const body = await getData(Endpoints.groupById(groupId));
        const group = unwrapEntity(body);
        if (!cancelled && group) setDetail(group);
      } catch (err) {
        if (!cancelled) {
          setLoadNotice(parseApiErrorMessage(err, "Failed to load group details."));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [groupId]);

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

  const directoryManaged = isDirectoryManagedGroup(detail);

  return (
    <div className="space-y-5 p-5 text-slate-700 dark:text-slate-300">
      {loadNotice ? <p className={API_NOTICE_TEXT_CLASS}>{loadNotice}</p> : null}
      <div className="flex items-start gap-3">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-900/10 text-slate-800 dark:bg-slate-100/10 dark:text-slate-100">
          <UsersIcon size={28} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{detail.name}</h2>
            <EnabledBadge enabled={detail.is_enabled} />
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {formatGroupSource(detail.source)}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {detail.description || "No description."}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        {onEdit ? (
          <button
            type="button"
            onClick={onEdit}
            className="flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Pencil size={14} />
            Edit group
          </button>
        ) : null}
        {onDelete && !directoryManaged ? (
          <button
            type="button"
            onClick={onDelete}
            className="flex min-h-[36px] items-center gap-1.5 rounded-md border border-red-500/40 px-3 py-2 text-xs text-red-600 transition hover:bg-red-500/10 dark:text-red-400"
          >
            <Trash2 size={14} />
            Delete group
          </button>
        ) : null}
      </div>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Members</h3>
        <ChipList items={detail.members} emptyLabel="No members assigned." />
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Inherited roles</h3>
        <ChipList items={detail.roles} emptyLabel="No roles mapped to this group." />
      </section>

      <div className="grid grid-cols-2 gap-4 border-t border-slate-200 pt-4 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500">Created</p>
          <p className="mt-1 text-sm">{formatDateTime(detail.created_at)}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Updated</p>
          <p className="mt-1 text-sm">{formatDateTime(detail.updated_at)}</p>
        </div>
      </div>
    </div>
  );
}
