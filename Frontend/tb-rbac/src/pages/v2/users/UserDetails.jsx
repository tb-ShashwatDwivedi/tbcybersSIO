import React, { useEffect, useState } from "react";
import { Loader } from "@tb/cybersio-platform-shared";
import { Pencil, Trash2 } from "lucide-react";
import { getData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { API_NOTICE_TEXT_CLASS, parseApiErrorMessage } from "../../../utils/apiNotice";
export function StatusBadge({ status }) {
    const normalized = String(status || "").toLowerCase();
    const isActive = normalized === "active";
    const label = status
        ? String(status).charAt(0).toUpperCase() + String(status).slice(1).toLowerCase()
        : "—";

    return (
        <span
            className={`
          inline-flex items-center gap-1.5
          rounded-md border
          px-1.5 py-0.5
          text-[10px] font-medium
          ${isActive
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-700/30 dark:text-slate-400"
                }
        `}
        >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {label}
        </span>
    );
}

const formatIdentitySource = (source) => {
    const labels = {
        local: "Local DB",
        "ad/ldap": "AD/LDAP",
        saml: "SAML",
        oidc: "OIDC",
    };
    const key = String(source || "").toLowerCase();
    return labels[key] || source || "—";
};

const formatDateTime = (value) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleString();
};
export function Badge({ children, muted = false }) {
    return (
        <span
            className={`
        inline-flex items-center
        rounded-md border
        px-1.5 py-0.5
        text-[10px] font-medium
        whitespace-nowrap
        ${muted
                    ? "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400"
                    : "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400"
                }
      `}
        >
            {children}
        </span>
    );
}
function normalizeProfiles(user) {
    if (Array.isArray(user?.profiles) && user.profiles.length) {
        return user.profiles;
    }
    const ids = user?.profileIds;
    if (Array.isArray(ids) && ids.length) {
        return ids.map((id) => ({ id, name: id }));
    }
    return [];
}

function ProfileChipList({ profiles }) {
    if (!profiles.length) {
        return <p className="text-sm text-slate-500">No profiles assigned.</p>;
    }
    return (
        <ul className="flex flex-wrap gap-2">
            {profiles.map((profile) => (
                <li
                    key={profile.id}
                    className="inline-flex max-w-full flex-col gap-0.5 rounded-md border border-blue-500/25 bg-blue-500/10 px-2.5 py-1.5 text-sm text-slate-800 dark:text-slate-200"
                >
                    <span className="font-medium">{profile.name || profile.id}</span>
                    {profile.product_code ? (
                        <span className="text-[10px] font-mono uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            {profile.product_code}
                        </span>
                    ) : null}
                </li>
            ))}
        </ul>
    );
}

export function Info({ label, children }) {
    return (
        <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                {label}
            </p>

            <div className="mt-1.5 text-sm text-slate-800 dark:text-slate-200">
                {children}
            </div>
        </div>
    );
}
export default function UserDetails({
    userId,
    summary,
    refreshKey,
    onManageAccess,
    onEdit,
    onDelete,
}) {
    const [detail, setDetail] = useState(summary || null);
    const [loading, setLoading] = useState(Boolean(userId));
    const [loadNotice, setLoadNotice] = useState("");

    useEffect(() => {
        if (!userId) return undefined;
        let cancelled = false;
        (async () => {
            setLoading(true);
            setLoadNotice("");
            try {
                const body = await getData(Endpoints.userById(userId));
                const user = body?.data ?? body;
                if (!cancelled && user) setDetail(user);
            } catch (err) {
                if (!cancelled) {
                    setLoadNotice(parseApiErrorMessage(err, "Failed to load user details."));
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [userId, refreshKey]);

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

    const user = detail;
    const profiles = normalizeProfiles(user);
    const displayName = user.display_name || user.username || "—";
    const initials = displayName
        .split(" ")
        .map((name) => name[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();

    return (
        <div className="space-y-5 p-5 text-slate-700 dark:text-slate-300">
            {loadNotice ? <p className={API_NOTICE_TEXT_CLASS}>{loadNotice}</p> : null}

            {/* User Header */}
            <div className="flex items-start gap-3">

                <div
                    className="
              flex h-16 w-16 shrink-0
              items-center justify-center
              rounded-xl
              bg-blue-600
              text-xl font-semibold
              text-white
            "
                >
                    {initials}
                </div>

                <div className="min-w-0">

                    <div className="flex flex-wrap items-center gap-2">

                        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                            {displayName}
                        </h2>

                        <StatusBadge status={user.status} />

                    </div>

                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        {user.email}
                    </p>

                    <p className="mt-1.5 text-xs text-slate-500">
                        CyberSIO ID: {user.id}
                    </p>

                </div>
            </div>

            {/* Actions */}
            {onManageAccess || onEdit || onDelete ? (
            <div className="flex items-center gap-3">

                {/* {onManageAccess ? (
                <button
                    type="button"
                    onClick={onManageAccess}
                    className="
                            btn-primary flex min-h-[36px] items-center gap-1.5 rounded-md px-3 py-2 text-xs
                        "
                >
                    <UserRound size={14} />
                    Manage Access
                </button>
                ) : null} */}

                {onEdit ? (
                <button
                    type="button"
                    onClick={onEdit}
                    className="flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                    <Pencil size={14} />
                    Edit User
                </button>
                ) : null}

                {onDelete ? (
                <button
                    type="button"
                    onClick={onDelete}
                    className="flex min-h-[36px] items-center gap-1.5 rounded-md border border-red-500/40 px-3 py-2 text-xs text-red-600 transition hover:bg-red-500/10 dark:text-red-400"
                >
                    <Trash2 size={14} />
                    Delete User
                </button>
                ) : null}

            </div>
            ) : null}

            {/* Identity */}
            <section>

                <h3
                    className="
              mb-3
              text-xs
              font-semibold
              uppercase
              tracking-wider
              text-slate-500
            "
                >
                    Identity
                </h3>

                <div className="grid grid-cols-2 gap-x-6 gap-y-4">

                    <Info label="Username">
                        {user.username || "—"}
                    </Info>

                    <Info label="Identity Source">
                        <Badge muted>{formatIdentitySource(user.identity_source)}</Badge>
                    </Info>

                    <Info label="Email">
                        {user.email || "—"}
                    </Info>

                    {/* <Info label="User ID">
                        {user.id || "—"}
                    </Info>

                    <Info label="Tenant ID">
                        {user.tenant_id || "—"}
                    </Info> */}

                    <Info label="Last Login">
                        {formatDateTime(user.last_login_at)}
                    </Info>

                    <Info label="Created">
                        {formatDateTime(user.created_at)}
                    </Info>

                    <Info label="Status">
                        <StatusBadge status={user.status} />
                    </Info>

                </div>

            </section>

            <section className="space-y-2">
                <h3
                    className="
              text-xs
              font-semibold
              uppercase
              tracking-wider
              text-slate-500
            "
                >
                    Profiles
                </h3>
                <ProfileChipList profiles={profiles} />
            </section>

        </div>
    );
}
