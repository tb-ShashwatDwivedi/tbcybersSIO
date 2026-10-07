import React, { useMemo, useState } from "react";
import { FormInput, FormSelect, Table } from "@tb/cybersio-platform-shared";
import PageHeader from "../common/PageHeader";
import { useRbacMock } from "../../../mock/RbacMockContext";

function DecisionBadge({ value }) {
  const map = {
    ALLOW: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    DENY: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400",
    "REQUIRE MFA": "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
    "REQUIRE APPROVAL": "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  };
  return (
    <span className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${map[value] || map.ALLOW}`}>
      {value}
    </span>
  );
}

export default function AuthLogs() {
  const { authLogs, products } = useRbacMock();
  const [query, setQuery] = useState("");
  const [decision, setDecision] = useState("all");
  const [product, setProduct] = useState("all");

  const rows = useMemo(
    () =>
      authLogs.filter(
        (l) =>
          (!query ||
            `${l.user} ${l.resource} ${l.requestId}`
              .toLowerCase()
              .includes(query.toLowerCase())) &&
          (decision === "all" || l.decision === decision) &&
          (product === "all" || l.product === product)
      ),
    [authLogs, query, decision, product]
  );

  const columns = [
    {
      key: "timestamp",
      header: "Time",
      renderCell: ({ value }) => (
        <span className="font-mono text-xs text-slate-500">
          {(value || "").split(" ")[1] || value}
        </span>
      ),
    },
    { key: "user", header: "User" },
    { key: "tenant", header: "Tenant" },
    { key: "product", header: "Product" },
    { key: "resource", header: "Resource" },
    { key: "action", header: "Action" },
    {
      key: "decision",
      header: "Decision",
      renderCell: ({ value }) => <DecisionBadge value={value} />,
    },
    {
      key: "requestId",
      header: "Request ID",
      renderCell: ({ value }) => (
        <span className="font-mono text-xs text-slate-500">{value}</span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Authorization Logs"
        description="Complete record of authorization decisions with Who, What, and When context"
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <FormInput
          placeholder="Search user/resource…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          size="sm"
        />
        <FormSelect
          value={decision}
          onChange={(e) => setDecision(e.target.value)}
          size="sm"
          options={[
            { value: "all", label: "All Decisions" },
            { value: "ALLOW", label: "ALLOW" },
            { value: "DENY", label: "DENY" },
            { value: "REQUIRE MFA", label: "REQUIRE MFA" },
            { value: "REQUIRE APPROVAL", label: "REQUIRE APPROVAL" },
          ]}
        />
        <FormSelect
          value={product}
          onChange={(e) => setProduct(e.target.value)}
          size="sm"
          options={[
            { value: "all", label: "All Products" },
            ...products.map((p) => ({ value: p, label: p })),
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
