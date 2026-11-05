import React, { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Check, Loader2, Shield, X } from "lucide-react";
import { getData, patchData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { clearFieldError, manageUserAccessSchema, validateForm } from "../../../validation";

const PAGE_SIZE = 200;

function getApiErrorMessage(err) {
    const data = err?.response?.data;
    if (typeof data === "string" && data.trim()) return data;
    if (data?.message) return data.message;
    if (data?.error) return data.error;
    if (Array.isArray(data?.errors) && data.errors.length) {
        return data.errors.map((e) => e.message || e).join(", ");
    }
    return err?.message || "Failed to update user access.";
}

function mapUserRoleIds(source) {
    const raw = source?.role_ids || source?.roleIds || source?.roles || [];
    if (!Array.isArray(raw)) return { ids: [], extras: [] };

    const ids = [];
    const extras = [];

    raw.forEach((role) => {
        if (role && typeof role === "object") {
            const id = role.id ?? role.role_id ?? role.value;
            if (!id) return;
            ids.push(id);
            extras.push({
                id,
                name: role.name ?? role.label ?? role.display_name ?? String(id),
                description: role.description ?? "",
            });
            return;
        }
        if (role) {
            ids.push(role);
            extras.push({ id: role, name: String(role), description: "" });
        }
    });

    return { ids, extras };
}

// function mergeRoles(existing, incoming) {
//     const map = new Map(existing.map((role) => [role.id, role]));
//     incoming.forEach((role) => {
//         if (role?.id) map.set(role.id, role);
//     });
//     console.log("map", map, "existing", existing, "incoming", incoming);
//     return [...map.values()];
// }


function mergeRoles(existing, incoming) {
    const map = new Map(
        existing.map((role) => [String(role.id), role])
    );

    incoming.forEach((role) => {
        if (!role?.id) return;

        const id = String(role.id);

        // Only add roles that don't already exist
        if (!map.has(id)) {
            map.set(id, role);
        }
    });

    return [...map.values()];
}


export default function ManageAccessModal({ user, onClose, onSave }) {
    const [roles, setRoles] = useState([]);
    const [selectedRoleIds, setSelectedRoleIds] = useState(() => new Set());
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(true);
    const [loadingRoles, setLoadingRoles] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [errors, setErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);
    const [isClosing, setIsClosing] = useState(false);
    const closeTimer = useRef(null);
    const scrollRef = useRef(null);
    const sentinelRef = useRef(null);
    const fetchingRef = useRef(false);

    const displayName = user.display_name || user.username || "user";

    const loadMoreRoles = useCallback(async (pageNum) => {
        if (fetchingRef.current) return;
        fetchingRef.current = true;
        setLoadingMore(true);

        try {
            const params = new URLSearchParams({
                page: String(pageNum),
                limit: String(PAGE_SIZE),
            });
            const res = await getData(`${Endpoints.ROLES}?${params.toString()}`);
            const list = Array.isArray(res?.data) ? res.data : [];
            const pagination = res?.pagination ?? res?.data?.pagination;
            const total = pagination?.total ?? list.length;

            setRoles((current) => {
                const next = mergeRoles(current, list);
                setHasMore(next.length < total && list.length === PAGE_SIZE);
                return next;
            });
            setPage(pageNum);
        } catch {
            setHasMore(false);
        } finally {
            fetchingRef.current = false;
            setLoadingMore(false);
        }
    }, []);

    useEffect(() => {
        let cancelled = false;

        const init = async () => {
            setLoadingRoles(true);
            fetchingRef.current = true;

            try {
                let userDetail = user;
                try {
                    const userRes = await getData(`${Endpoints.USERS}/${user.id}`);
                    userDetail = userRes?.data ?? userRes;
                } catch {
                    userDetail = user;
                }
                if (cancelled) return;

                const { ids, extras } = mapUserRoleIds(userDetail);
                setSelectedRoleIds(new Set(ids));

                const params = new URLSearchParams({
                    page: "0",
                    limit: String(PAGE_SIZE),
                });
                const rolesRes = await getData(`${Endpoints.ROLES}?${params.toString()}`);
                if (cancelled) return;

                const list = Array.isArray(rolesRes?.data) ? rolesRes.data : [];
                const pagination = rolesRes?.pagination ?? rolesRes?.data?.pagination;
                const total = pagination?.total ?? list.length;
                const merged = mergeRoles(list, extras);
                console.log("merged", merged);

                setRoles(merged);
                setHasMore(merged.length < total && list.length === PAGE_SIZE);
                setPage(0);
            } catch {
                if (!cancelled) {
                    setRoles([]);
                    setHasMore(false);
                }
            } finally {
                fetchingRef.current = false;
                if (!cancelled) setLoadingRoles(false);
            }
        };

        init();
        return () => {
            cancelled = true;
        };
    }, [user]);

    useEffect(() => {
        const root = scrollRef.current;
        const sentinel = sentinelRef.current;
        if (!root || !sentinel || !hasMore || loadingRoles || loadingMore) return;

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting && hasMore && !fetchingRef.current) {
                    loadMoreRoles(page + 1);
                }
            },
            { root, rootMargin: "48px" }
        );

        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [hasMore, loadMoreRoles, loadingMore, loadingRoles, page]);

    useEffect(() => {
        const handleEscape = (event) => {
            if (event.key === "Escape") requestClose();
        };

        document.addEventListener("keydown", handleEscape);
        return () => {
            document.removeEventListener("keydown", handleEscape);
            window.clearTimeout(closeTimer.current);
        };
    }, []);

    const requestClose = () => {
        if (isClosing || submitting) return;
        setIsClosing(true);
        closeTimer.current = window.setTimeout(onClose, 180);
    };

    const toggleRole = (roleId) => {
        clearFieldError(setErrors, "roleIds");
        setSelectedRoleIds((current) => {
            const next = new Set(current);
            if (next.has(roleId)) next.delete(roleId);
            else next.add(roleId);
            return next;
        });
    };

    const save = async () => {
        const validation = validateForm(manageUserAccessSchema, {
            roleIds: [...selectedRoleIds],
        });
        if (!validation.success) {
            setErrors(validation.errors);
            return;
        }

        const payload = {
            roleIds: [...selectedRoleIds],
        };

        setSubmitting(true);
        setErrors({});
        try {
            await patchData(Endpoints.userById(user.id), payload);
            toast.success("User access updated.");
            onSave?.(payload);
            setSubmitting(false);
            requestClose();
        } catch (err) {
            toast.error(getApiErrorMessage(err));
            setSubmitting(false);
        }
    };

    const selectedCount = selectedRoleIds.size;

    return (
        <div
            className={`fixed inset-0 z-[110] flex items-center justify-center p-4 transition-opacity duration-200 ${isClosing ? "opacity-0" : "opacity-100"}`}
            role="presentation"
        >
            <button
                aria-label="Close manage access dialog"
                className="absolute inset-0 cursor-default bg-slate-950/45 backdrop-blur-sm dark:bg-slate-950/70"
                onClick={requestClose}
            />

            <section
                aria-labelledby="manage-access-title"
                aria-modal="true"
                role="dialog"
                className={`relative w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl transition duration-200 ease-out dark:border-slate-700 dark:bg-slate-900 ${isClosing ? "translate-y-3 scale-[0.98] opacity-0" : "translate-y-0 scale-100 opacity-100"}`}
            >
                <header className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                    <div className="flex gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/15 text-blue-700 dark:text-blue-400">
                            <Shield size={20} />
                        </div>
                        <div>
                            <h2 id="manage-access-title" className="text-base font-semibold text-slate-900 dark:text-white">
                                Manage access
                            </h2>
                            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                                Assign one or more roles to {displayName}.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        aria-label="Close"
                        onClick={requestClose}
                        disabled={submitting}
                        className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                        <X size={19} />
                    </button>
                </header>

                <div className="px-5 pt-3">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        Roles
                        <span className="ml-1 text-red-500">*</span>
                    </p>
                </div>

                <div ref={scrollRef} className="max-h-[52vh] space-y-2 overflow-y-auto px-4 pb-2">
                    {loadingRoles ? (
                        <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Loading roles…
                        </div>
                    ) : roles.length === 0 ? (
                        <p className="py-8 text-center text-sm text-slate-500">No roles found.</p>
                    ) : (
                        roles.map((role) => {
                            const selected = selectedRoleIds.has(role.id);
                            return (
                                <button
                                    key={role.id}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() => toggleRole(role.id)}
                                    className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition focus:outline-none focus:ring-2 focus:ring-blue-500 ${selected ? "border-blue-500/70 bg-blue-500/10" : "border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/30 dark:hover:border-slate-600 dark:hover:bg-slate-800/70"}`}
                                >
                                    <span
                                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition ${selected ? "border-blue-500 bg-blue-500 text-white" : "border-slate-400 bg-white dark:border-slate-600 dark:bg-slate-900"}`}
                                    >
                                        {selected && <Check size={14} strokeWidth={3} />}
                                    </span>
                                    <span className="min-w-0">
                                        <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                                            {role.name || "—"}
                                        </span>
                                        {role.description ? (
                                            <span className="mt-0.5 block text-xs text-slate-600 dark:text-slate-400">
                                                {role.description}
                                            </span>
                                        ) : null}
                                    </span>
                                </button>
                            );
                        })
                    )}

                    <div ref={sentinelRef} className="h-1" />

                    {loadingMore ? (
                        <div className="flex items-center justify-center gap-2 py-3 text-xs text-slate-500">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Loading more…
                        </div>
                    ) : null}
                </div>

                {errors.roleIds ? (
                    <p className="px-5 text-sm text-red-500">{errors.roleIds}</p>
                ) : null}

                <footer className="flex items-center justify-between border-t border-slate-200 px-5 py-3 dark:border-slate-800">
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                        {selectedCount} {selectedCount === 1 ? "role" : "roles"} selected
                    </p>
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={requestClose}
                            disabled={submitting}
                            className="rounded-lg px-3 py-2 text-sm text-slate-600 transition hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:text-white"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={save}
                            disabled={submitting || loadingRoles}
                            className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {submitting ? "Saving…" : "Save access"}
                        </button>
                    </div>
                </footer>
            </section>
        </div>
    );
}
