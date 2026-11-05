import React, { useState, useRef, useEffect, useCallback } from "react";
import { ChevronDown, Check, X, Search, Loader2 } from "lucide-react";
import api from "../../helper/apiInterceptor";
import { getBackendAPI } from "../../config/getBackendAPI";
import {
  mapListItemToOption,
  parsePaginatedListResponse,
} from "../../helper/parsePaginatedListResponse";

const FormMultiSelect = React.forwardRef(
  (
    {
      label,
      options = [],
      value = [],
      onChange,
      placeholder = "Select",
      disabled = false,
      searchable = false,
      infiniteScroll = false,
      onLoadMore,
      hasMore = false,
      loading = false,
      onSearch,
      size = "md",
      maxDisplay = 3,
      className = "",
      required = false,
      isRequired = false,
      error,
      setIsDropdownOpen=()=>{}
    },
    ref
  ) => {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");

    const triggerRef = useRef(null);
    const dropdownRef = useRef(null);
    const scrollRef = useRef(null);
    const sentinelRef = useRef(null);

    const sizeClasses = {
      sm: "px-3 py-2 text-sm min-h-[36px]",
      md: "px-4 py-2.5 text-base min-h-[44px]",
      lg: "px-4 py-3 text-lg min-h-[52px]",
    };

    const toggle = (option) => {
      if (disabled) return;
      const exists = value.some((v) => v.value === option.value);
      onChange(
        exists
          ? value.filter((v) => v.value !== option.value)
          : [...value, option]
      );
    };

    useEffect(() => {
      if (!open || !infiniteScroll || !onLoadMore) return;
      if (!scrollRef.current || !sentinelRef.current) return;

      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting && hasMore && !loading) {
            onLoadMore();
          }
        },
        {
          root: scrollRef.current,
          rootMargin: "48px",
        }
      );

      observer.observe(sentinelRef.current);
      return () => observer.disconnect();
    }, [open, infiniteScroll, hasMore, loading, onLoadMore]);

    /** Outside click close */
    useEffect(() => {
      const handler = (e) => {
        if (
          !triggerRef.current?.contains(e.target) &&
          !dropdownRef.current?.contains(e.target)
        ) {
          setOpen(false);
          setIsDropdownOpen(false)
          setSearch("");
        }
      };
      document.addEventListener("mousedown", handler);
      return () => document.removeEventListener("mousedown", handler);
    }, []);

    /** Server search */
    useEffect(() => {
      if (onSearch) onSearch(search);
    }, [search]);

    return (
      <div ref={ref} className="w-full space-y-2">
        {label && (
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            {label}
            {(required || isRequired) && (
              <span className="text-red-500 ml-1">*</span>
            )}
          </label>
        )}

        <div className="relative">
          <div
            ref={triggerRef}
            onClick={() => {
              if (!disabled) {
                setOpen((prev) => {
                  const newValue = !prev;
                  setIsDropdownOpen(newValue);
                  return newValue;
                });
              }
            }}
            className={`border rounded-xl cursor-pointer pr-12 flex flex-wrap items-center gap-1 ${sizeClasses[size]} ${className} dark:bg-gray-900 ${
              error ? "border-red-500 dark:border-red-400" : ""
            }`}
          >
            {value.length === 0 ? (
              <span className="text-gray-500">{placeholder}</span>
            ) : (
              <>
                {value.slice(0, maxDisplay).map((o) => (
                  <span
                    key={o.value}
                    className="text-gray-600 bg-blue-100 dark:text-blue-700 dark:bg-blue-200 px-2 py-0.5 rounded text-sm font-medium flex items-center gap-1"
                  >
                    {o.label}
                    <X
                      className="h-3 w-3 cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggle(o);
                      }}
                    />
                  </span>
                ))}
                {value.length > maxDisplay && (
                  <span className="text-gray-600 bg-blue-100 dark:text-blue-700 dark:bg-blue-200 px-2 py-0.5 rounded text-sm font-medium">
                    +{value.length - maxDisplay}
                  </span>
                )}
              </>
            )}
          </div>

          <ChevronDown className="absolute right-3 top-3 h-5 w-5 text-gray-400" />

          {open && (
            <div
              ref={dropdownRef}
              className="absolute z-50 w-full mt-2 bg-white dark:bg-gray-800 border rounded-xl shadow-lg"
            >
              {searchable && (
                <div className="p-2 border-b">
                  <div className="relative">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-gray-400" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 border rounded-md text-sm dark:text-white dark:bg-gray-800"
                      placeholder="Search..."
                    />
                  </div>
                </div>
              )}

              {/* 🔥 FIXED SCROLL CONTAINER */}
              <div ref={scrollRef} className="max-h-[260px] overflow-y-auto">
                {options.map((opt) => {
                  const selected = value.some((v) => v.value === opt.value);
                  return (
                    <div
                      key={opt.value}
                      onClick={() => toggle(opt)}
                      className="px-4 py-3 flex items-center gap-3 hover:bg-gray-50 hover:dark:bg-gray-700 cursor-pointer"
                    >
                      <div
                        className={`w-4 h-4 border rounded ${selected ? "bg-blue-600" : ""
                          }`}
                      >
                        {selected && <Check className="h-3 w-3 text-white" />}
                      </div>
                      <span>{opt.label}</span>
                    </div>
                  );
                })}

                {infiniteScroll && (
                  <div ref={sentinelRef} className="py-3 flex justify-center">
                    {loading && (
                      <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                    )}
                    {!hasMore && !loading && (
                      <span className="text-xs text-gray-400">
                        No more results
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {error ? <p className="text-sm text-red-500">{error}</p> : null}
      </div>
    );
  }
);

export const MultiSelectWithApiSearch = React.forwardRef(
  (
    {
      label,
      apiUrl,
      value = [],
      onChange,
      placeholder = "Select options",
      size = "md",
      maxDisplay = 3,
      error,
      helpText,
      required = false,
      disabled = false,
      debounce = 300,
      pageSize = 20,
      optionLabel = "label",
      optionValue = "value",
      extraParams = {},
      ...props
    },
    ref
  ) => {
    const [open, setOpen] = React.useState(false);
    const [search, setSearch] = React.useState("");
    const [options, setOptions] = React.useState([]);
    const [loading, setLoading] = React.useState(false);
    const [loadingMore, setLoadingMore] = React.useState(false);
    const [hasMore, setHasMore] = React.useState(false);
    const [page, setPage] = React.useState(0);
    const [debouncedSearch, setDebouncedSearch] = React.useState("");

    const triggerRef = React.useRef(null);
    const dropdownRef = React.useRef(null);
    const scrollRef = React.useRef(null);
    const fetchGenRef = React.useRef(0);
    const extraParamsRef = React.useRef(extraParams);
    const fetchPageRef = React.useRef(null);
    const loadMoreRef = React.useRef(() => {});
    const loadMoreInFlightRef = React.useRef(false);
    const lastInitialQueryRef = React.useRef(null);
    const listStateRef = React.useRef({
      loading: false,
      loadingMore: false,
      hasMore: false,
      page: 0,
    });

    extraParamsRef.current = extraParams;

    const sizeClasses = {
      sm: "px-3 py-2 text-sm min-h-[36px]",
      md: "px-4 py-2.5 text-base min-h-[44px]",
      lg: "px-4 py-3 text-lg min-h-[52px]",
    };

    React.useEffect(() => {
      const timer = setTimeout(() => {
        setDebouncedSearch(search);
      }, debounce);
      return () => clearTimeout(timer);
    }, [search, debounce]);

    const mergeOptions = useCallback((prev, next) => {
      const map = new Map(prev.map((o) => [String(o.value), o]));
      next.forEach((o) => {
        if (o) map.set(String(o.value), o);
      });
      return [...map.values()];
    }, []);

    const fetchPage = useCallback(
      async (pageToFetch, { append = false } = {}) => {
        if (!apiUrl) return;
        const generation = ++fetchGenRef.current;
        if (append) setLoadingMore(true);
        else setLoading(true);

        try {
          const backendUrl = await getBackendAPI();
          if (!backendUrl) {
            if (!append) setOptions([]);
            setHasMore(false);
            return;
          }

          const params = new URLSearchParams();
          params.set("page", String(pageToFetch));
          params.set("limit", String(pageSize));
          if (debouncedSearch.trim()) {
            params.set("search", debouncedSearch.trim());
          }
          Object.entries(extraParamsRef.current || {}).forEach(([key, val]) => {
            if (val !== undefined && val !== null && val !== "") {
              params.set(key, String(val));
            }
          });

          const separator = apiUrl.includes("?") ? "&" : "?";
          const response = await api.get(`${backendUrl}${apiUrl}${separator}${params.toString()}`);

          if (generation !== fetchGenRef.current) return;

          const parsed = parsePaginatedListResponse(response, pageSize);
          const mapped = parsed.items
            .map((item) => mapListItemToOption(item, optionLabel, optionValue))
            .filter(Boolean);

          setOptions((prev) => (append ? mergeOptions(prev, mapped) : mapped));
          setPage(pageToFetch);
          setHasMore(parsed.hasMore);
        } catch (err) {
          if (generation !== fetchGenRef.current) return;
          console.error("Error fetching options:", err);
          if (!append) setOptions([]);
          setHasMore(false);
        } finally {
          if (generation === fetchGenRef.current) {
            setLoading(false);
            setLoadingMore(false);
          }
        }
      },
      [apiUrl, debouncedSearch, mergeOptions, optionLabel, optionValue, pageSize]
    );

    fetchPageRef.current = fetchPage;

    listStateRef.current = { loading, loadingMore, hasMore, page };

    const queryKey = `${apiUrl ?? ""}\0${debouncedSearch}`;

    React.useEffect(() => {
      if (!open || !apiUrl) {
        if (!open) lastInitialQueryRef.current = null;
        return;
      }
      if (lastInitialQueryRef.current === queryKey) return;
      lastInitialQueryRef.current = queryKey;
      setPage(0);
      setHasMore(false);
      setOptions([]);
      fetchPageRef.current?.(0, { append: false });
    }, [open, apiUrl, queryKey]);

    const loadMore = useCallback(() => {
      const state = listStateRef.current;
      if (
        loadMoreInFlightRef.current ||
        state.loading ||
        state.loadingMore ||
        !state.hasMore
      ) {
        return;
      }
      loadMoreInFlightRef.current = true;
      const nextPage = state.page + 1;
      fetchPageRef.current?.(nextPage, { append: true }).finally(() => {
        loadMoreInFlightRef.current = false;
      });
    }, []);

    loadMoreRef.current = loadMore;

    const handleListScroll = React.useCallback((event) => {
      const el = event.currentTarget;
      const state = listStateRef.current;
      if (state.loading || state.loadingMore || !state.hasMore || loadMoreInFlightRef.current) {
        return;
      }
      if (el.scrollTop + el.clientHeight < el.scrollHeight - 48) return;
      loadMoreRef.current();
    }, []);

    const listLoading = loading && !loadingMore;

    const toggle = (option) => {
      if (disabled) return;
      const exists = value.some((v) => String(v.value) === String(option.value));
      onChange(
        exists
          ? value.filter((v) => String(v.value) !== String(option.value))
          : [...value, option]
      );
    };

    // Outside click close
    React.useEffect(() => {
      const handler = (e) => {
        if (
          !triggerRef.current?.contains(e.target) &&
          !dropdownRef.current?.contains(e.target)
        ) {
          setOpen(false);
          setSearch("");
        }
      };
      document.addEventListener("mousedown", handler);
      return () => document.removeEventListener("mousedown", handler);
    }, []);

    return (
      <div ref={ref} className="w-full space-y-2">
        {label && (
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            {label}
            {required && <span className="text-red-500 ml-1">*</span>}
          </label>
        )}

        <div className="relative">
          <div
            ref={triggerRef}
            onClick={() => !disabled && setOpen((p) => !p)}
            className={`border rounded-xl cursor-pointer pr-12 flex flex-wrap items-center gap-1 ${sizeClasses[size]} dark:bg-gray-900 ${
              error ? "border-red-500 dark:border-red-400" : ""
            }`}
          >
            {value.length === 0 ? (
              <span className="text-gray-500">{placeholder}</span>
            ) : (
              <>
                {value.slice(0, maxDisplay).map((o) => (
                  <span
                    key={o.value}
                    className="text-gray-600 bg-blue-100 dark:text-blue-700 dark:bg-blue-200 px-2 py-0.5 rounded text-sm font-medium flex items-center gap-1"
                  >
                    {o.label}
                    <X
                      className="h-3 w-3 cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggle(o);
                      }}
                    />
                  </span>
                ))}
                {value.length > maxDisplay && (
                  <span className="text-gray-600 bg-blue-100 dark:text-blue-700 dark:bg-blue-200 px-2 py-0.5 rounded text-sm font-medium">
                    +{value.length - maxDisplay}
                  </span>
                )}
              </>
            )}
          </div>

          <ChevronDown className="absolute right-3 top-3 h-5 w-5 text-gray-400" />

          {open && (
            <div
              ref={dropdownRef}
              className="absolute z-50 w-full mt-2 bg-white dark:bg-gray-800 border rounded-xl shadow-lg"
            >
              <div className="p-2 border-b">
                <div className="relative">
                  <Search className="absolute left-2 top-2.5 h-4 w-4 text-gray-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 border rounded-md text-sm dark:text-white dark:bg-gray-800"
                    placeholder="Search..."
                  />
                </div>
              </div>

              <div
                ref={scrollRef}
                className="max-h-[260px] overflow-y-auto"
                onScroll={handleListScroll}
              >
                {listLoading ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                  </div>
                ) : options.length === 0 ? (
                  <div className="py-6 text-center text-sm text-gray-500">No options found</div>
                ) : (
                  options.map((opt) => {
                    const selected = value.some((v) => String(v.value) === String(opt.value));
                    return (
                      <div
                        key={opt.value}
                        onClick={() => toggle(opt)}
                        className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-700"
                      >
                        <div
                          className={`flex h-4 w-4 items-center justify-center rounded border ${
                            selected ? "bg-blue-600" : ""
                          }`}
                        >
                          {selected && <Check className="h-3 w-3 text-white" />}
                        </div>
                        <span className="text-sm">{opt.label}</span>
                      </div>
                    );
                  })
                )}

                {!listLoading && options.length > 0 && (loadingMore || !hasMore) && (
                  <div className="flex justify-center py-3">
                    {loadingMore && (
                      <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                    )}
                    {!hasMore && !loadingMore && (
                      <span className="text-xs text-gray-400">End of list</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {error ? <p className="text-sm text-red-500">{error}</p> : null}

        {helpText && !error && (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {helpText}
          </p>
        )}
      </div>
    );
  }
);

export default FormMultiSelect;