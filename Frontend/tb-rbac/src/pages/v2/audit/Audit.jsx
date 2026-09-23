import React, { useMemo, useState } from "react";
import { FormInput, FormSelect, Table } from "@tb/cybersio-platform-shared";
import PageHeader from "../common/PageHeader";
import { useRbacMock } from "../../../mock/RbacMockContext";

function SeverityBadge({ value }) {
  const map = {
    critical: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400",
    warning: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
    info: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  };
  return (
    <span className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-medium capitalize ${map[value] || map.info}`}>
      {value}
    </span>
  );
}

export default function Audit() {
  const { auditEntries } = useRbacMock();
  const [query, setQuery] = useState("");
  const [severity, setSeverity] = useState("all");
  const [actor, setActor] = useState("all");

  const actors = useMemo(
    () => [...new Set(auditEntries.map((a) => a.actor))],
    [auditEntries]
  );

  const rows = useMemo(
    () =>
      auditEntries.filter(
        (a) =>
          (!query ||
            `${a.details} ${a.target} ${a.action}`
              .toLowerCase()
              .includes(query.toLowerCase())) &&
          (severity === "all" || a.severity === severity) &&
          (actor === "all" || a.actor === actor)
      ),
    [auditEntries, query, severity, actor]
  );

  const columns = [
    {
      key: "timestamp",
      header: "Timestamp",
      renderCell: ({ value }) => (
        <span className="font-mono text-xs text-slate-500">{value}</span>
      ),
    },
    {
      key: "severity",
      header: "Severity",
      renderCell: ({ value }) => <SeverityBadge value={value} />,
    },
    { key: "actor", header: "Actor" },
    { key: "action", header: "Action" },
    {
      key: "target",
      header: "Target",
      renderCell: ({ value }) => (
        <span className="font-mono text-xs">{value}</span>
      ),
    },
    { key: "tenant", header: "Tenant" },
    {
      key: "details",
      header: "Details",
      renderCell: ({ value }) => (
        <span className="line-clamp-1 max-w-xs text-xs text-slate-500">{value}</span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Authorization Audit"
        description="Immutable record of administrative actions, policy changes, and access events"
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <FormInput
          placeholder="Search audit entries…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          size="sm"
        />
        <FormSelect
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          size="sm"
          options={[
            { value: "all", label: "All Severities" },
            { value: "info", label: "Info" },
            { value: "warning", label: "Warning" },
            { value: "critical", label: "Critical" },
          ]}
        />
        <FormSelect
          value={actor}
          onChange={(e) => setActor(e.target.value)}
          size="sm"
          options={[
            { value: "all", label: "All Actors" },
            ...actors.map((a) => ({ value: a, label: a })),
          ]}
        />
      </div>
      <Table
        data={rows}
        columns={columns}
        total={rows.length}
        max={20}
        pagination
        showColumnSelector={false}
      />
    </div>
  );
}
