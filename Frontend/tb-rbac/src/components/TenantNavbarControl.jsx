import React, { useEffect, useRef, useState } from "react";
import { Building2, ChevronDown, Loader2, Search } from "lucide-react";
import { getData } from "../utils/api/apiHelper";
import { Endpoints } from "../utils/api/Endpoints";
import { useRbacTenant } from "../context/RbacTenantContext";

const PAGE_SIZE = 20;

function mapTenantOption(item) {
  if (!item) return null;
  const id = item.id ?? item.tenant_id ?? item.tenantId;
  if (!id) return null;
  const slug = item.slug || null;
  const name = item.name || item.display_name || item.tenant_name || String(id);
  return { id, slug, name, label: slug || name };
}

export default function TenantNavbarControl() {
  const { canSwitchTenant, tenantId, tenantName, setSelectedTenant } = useRbacTenant();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!canSwitchTenant) return undefined;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
        if (debouncedSearch) params.set("search", debouncedSearch);
        const res = await getData(`${Endpoints.TENANTS}?${params.toString()}`);
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        if (!cancelled) {
          setOptions(list.map(mapTenantOption).filter(Boolean));
        }
      } catch {
        if (!cancelled) setOptions([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [canSwitchTenant, debouncedSearch, open]);

  useEffect(() => {
    const onDocClick = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  if (!canSwitchTenant && !tenantId) {
    return null;
  }

  if (!canSwitchTenant) {
    return (
      <div
        className="flex max-w-[200px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        title={tenantName || ""}
      >
        <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-500" />
        <span className="truncate font-medium">{tenantName || "—"}</span>
      </div>
    );
  }

  return (
    <div ref={rootRef} className="relative min-w-[180px] max-w-[260px]">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-left text-xs text-slate-800 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          <span className="truncate font-medium">{tenantName || "Select tenant"}</span>
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
      </button>

      {open ? (
        <div className="absolute right-0 z-[200] mt-2 w-full min-w-[260px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <div className="border-b border-slate-200 p-2 dark:border-slate-700">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-2 h-4 w-4 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tenants…"
                className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-8 pr-2 text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>
          <div className="max-h-56 overflow-y-auto p-1">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading…
              </div>
            ) : options.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-500">No tenants found</p>
            ) : (
              options.map((option) => {
                const selected = option.id === tenantId;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      setSelectedTenant(option);
                      setOpen(false);
                    }}
                    className={`flex w-full flex-col rounded-md px-3 py-2 text-left text-xs transition ${
                      selected
                        ? "bg-blue-50 font-semibold text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                        : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className="truncate font-medium">{option.label}</span>
                    {option.slug && option.name !== option.slug ? (
                      <span className="truncate text-[10px] text-slate-500">{option.name}</span>
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
