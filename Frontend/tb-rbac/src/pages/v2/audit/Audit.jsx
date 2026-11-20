import React, { useMemo, useState } from "react";
import { FormSelect, SearchInput, Table } from "@tb/cybersio-platform-shared";
import PageHeader from "../common/PageHeader";
import { Endpoints } from "../../../utils/api/Endpoints";
import { useRbacTenant } from "../../../context/RbacTenantContext";
import { AUDIT_EVENT_TYPE_FILTER_OPTIONS } from "./auditEventTypes";

function formatWhen(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
}

function EventBadge({ value }) {
  const label = String(value || "EVENT").replace(/_/g, " ");
  const t = String(value || "").toUpperCase();
  let tone =
    "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300";
  if (t.includes("CREATED") || t.includes("SUCCESS")) {
    tone = "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
  } else if (t.includes("DELETED") || t.includes("FAIL") || t.includes("DENY")) {
    tone = "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400";
  } else if (t.includes("UPDATED") || t.includes("ASSIGNED")) {
    tone = "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400";
  }
  return (
    <span className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${tone}`}>
      {label}
    </span>
  );
}

function DecisionBadge({ value }) {
  if (!value) return <span className="text-xs text-slate-400">—</span>;
  const d = String(value).toUpperCase();
  const allow = d === "ALLOW" || d === "SUCCESS";
  return (
    <span
      className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${
        allow
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          : "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400"
      }`}
    >
      {value}
    </span>
  );
}

const columns = [
  {
    key: "occurred_at",
    header: "Occurred at",
    renderCell: ({ value, row }) => (
      <span className="font-mono text-xs text-slate-500">
        {formatWhen(value ?? row?.occurredAt ?? row?.created_at)}
      </span>
    ),
  },
  {
    key: "event_type",
    header: "Event",
    renderCell: ({ value }) => <EventBadge value={value} />,
  },
  {
    key: "actor_display_name",
    header: "Actor",
    renderCell: ({ value, row }) => {
      const label =
        value ??
        row?.actor_display_name ??
        row?.actorDisplayName ??
        row?.actor_username ??
        row?.actorUsername;
      return (
        <span className="text-xs text-slate-700 dark:text-slate-200">{label || "System"}</span>
      );
    },
  },
  {
    key: "message",
    header: "Summary",
    renderCell: ({ value, row }) => (
      <span className="line-clamp-2 max-w-md text-xs text-slate-600 dark:text-slate-300">
        {value || row?.reason || "—"}
      </span>
    ),
  },
  { key: "actor_ip", header: "IP" },
  {
    key: "action_code",
    header: "Action",
    renderCell: ({ value }) => <span className="font-mono text-xs">{value || "—"}</span>,
  },
  {
    key: "resource_code",
    header: "Resource",
    renderCell: ({ value }) => <span className="font-mono text-xs">{value || "—"}</span>,
  },
  {
    key: "permission_key",
    header: "Permission",
    renderCell: ({ value }) => (
      <span className="line-clamp-1 max-w-[10rem] text-xs text-slate-500">{value || "—"}</span>
    ),
  },
  {
    key: "decision",
    header: "Decision",
    renderCell: ({ value }) => <DecisionBadge value={value} />,
  },
  {
    key: "reason",
    header: "Reason",
    renderCell: ({ value }) => (
      <span className="line-clamp-2 max-w-xs text-xs text-slate-500">{value || "—"}</span>
    ),
  },
];

export default function Audit() {
  const { tenantRevision } = useRbacTenant();
  const [inputValue, setInputValue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [eventType, setEventType] = useState("");

  const extraParams = useMemo(
    () => (eventType ? { eventType } : {}),
    [eventType]
  );

  const handleSearch = (term) => {
    setSearchQuery(term || "");
    setInputValue(term || "");
  };

  return (
    <div>
      <PageHeader
        title="Audit logs"
        description="Tenant-scoped record of security and administrative events"
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="min-w-0 max-w-md flex-1">
          <SearchInput
            value={inputValue}
            onChange={setInputValue}
            onSearch={handleSearch}
            placeholder="Search audit logs…"
            dynamicButton={false}
            searchHistory="rbacAuditRecentSearches"
          />
        </div>
        <FormSelect
          value={eventType}
          onChange={(e) => setEventType(e.target.value)}
          size="sm"
          className="h-10 min-w-[14rem] max-w-full rounded-lg border-slate-300 bg-white text-sm dark:border-slate-700 dark:bg-slate-800/80"
          options={AUDIT_EVENT_TYPE_FILTER_OPTIONS}
        />
      </div>
      <Table
        apiEndpoint={Endpoints.AUDIT_LOGS}
        columns={columns}
        max={20}
        pagination
        externalPagination
        showColumnSelector={false}
        searchQuery={searchQuery}
        extraParams={extraParams}
        refreshTrigger={tenantRevision}
        emptyMessage="No audit logs for this tenant."
      />
    </div>
  );
}
