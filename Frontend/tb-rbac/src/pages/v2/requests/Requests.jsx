import React, { useMemo, useState } from "react";
import { FormInput, FormSelect, Table } from "@tb/cybersio-platform-shared";
import { Check, X } from "lucide-react";
import PageHeader from "../common/PageHeader";
import { useRbacMock } from "../../../mock/RbacMockContext";

function StatusBadge({ value }) {
  const cls =
    value === "pending"
      ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
      : value === "approved"
        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
        : "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400";
  return (
    <span className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-medium capitalize ${cls}`}>
      {value}
    </span>
  );
}

export default function Requests() {
  const { accessRequests, resolveAccessRequest } = useRbacMock();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");

  const rows = useMemo(
    () =>
      accessRequests.filter(
        (r) =>
          (!query ||
            `${r.requester} ${r.resource} ${r.reason}`
              .toLowerCase()
              .includes(query.toLowerCase())) &&
          (status === "all" || r.status === status)
      ),
    [accessRequests, query, status]
  );

  const columns = [
    { key: "requester", header: "Requester" },
    { key: "resource", header: "Resource" },
    { key: "action", header: "Action" },
    {
      key: "reason",
      header: "Reason",
      renderCell: ({ value }) => (
        <span className="line-clamp-1 max-w-xs text-xs">{value}</span>
      ),
    },
    { key: "approver", header: "Approver" },
    { key: "submittedAt", header: "Submitted" },
    {
      key: "status",
      header: "Status",
      renderCell: ({ value }) => <StatusBadge value={value} />,
    },
    {
      key: "actions",
      header: "",
      renderCell: ({ row: r }) =>
        r.status === "pending" ? (
          <div className="flex gap-1">
            <button
              type="button"
              title="Approve"
              className="rounded p-1.5 text-emerald-600 hover:bg-emerald-500/10"
              onClick={(e) => {
                e.stopPropagation();
                resolveAccessRequest(r.id, "approved");
              }}
            >
              <Check size={15} />
            </button>
            <button
              type="button"
              title="Reject"
              className="rounded p-1.5 text-red-600 hover:bg-red-500/10"
              onClick={(e) => {
                e.stopPropagation();
                resolveAccessRequest(r.id, "rejected");
              }}
            >
              <X size={15} />
            </button>
          </div>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Access Requests"
        description="Approval requests triggered by authorization policies requiring additional controls"
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <FormInput
          placeholder="Search requests…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          size="sm"
        />
        <FormSelect
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          size="sm"
          options={[
            { value: "all", label: "All Status" },
            { value: "pending", label: "Pending" },
            { value: "approved", label: "Approved" },
            { value: "rejected", label: "Rejected" },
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
