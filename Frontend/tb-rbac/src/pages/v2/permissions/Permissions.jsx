import React, { useMemo, useState } from "react";
import { FormInput, FormSelect, Table } from "@tb/cybersio-platform-shared";
import { KeyRound, MoreHorizontal, Search } from "lucide-react";
import PageHeader from "../common/PageHeader";

const records = [
  ["tbsiem.alert.read", "tbSIEM", "Alert", "READ", "View SIEM alerts"],
  ["tbsiem.alert.update", "tbSIEM", "Alert", "UPDATE", "Update SIEM alerts"],
  ["tbsiem.alert.delete", "tbSIEM", "Alert", "DELETE", "Delete SIEM alerts"],
  ["tbsoar.incident.read", "tbSOAR", "Incident", "READ", "View SOAR incidents"],
  [
    "tbsoar.incident.update",
    "tbSOAR",
    "Incident",
    "UPDATE",
    "Update SOAR incidents",
  ],
  [
    "tbsoar.playbook.execute",
    "tbSOAR",
    "Playbook",
    "EXECUTE",
    "Execute SOAR playbooks",
  ],
].map(([id, product, resource, action, description]) => ({
  id,
  product,
  resource,
  action,
  description,
  status: "Active",
}));
const Product = ({ value }) => (
  <span className="inline-flex rounded-md border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:text-blue-400">
    {value}
  </span>
);
const Action = ({ value }) => (
  <span className="inline-flex rounded-md border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
    {value}
  </span>
);
const Status = () => (
  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
    <span className="h-1.5 w-1.5 rounded-full bg-current" />
    Active
  </span>
);

export default function Permissions() {
  const [query, setQuery] = useState("");
  const [product, setProduct] = useState("all");
  const [resource, setResource] = useState("all");
  const [action, setAction] = useState("all");
  const visible = useMemo(
    () =>
      records.filter(
        (p) =>
          (!query ||
            `${p.id} ${p.description}`
              .toLowerCase()
              .includes(query.toLowerCase())) &&
          (product === "all" || p.product === product) &&
          (resource === "all" || p.resource === resource) &&
          (action === "all" || p.action === action)
      ),
    [query, product, resource, action]
  );
  const columns = [
    {
      key: "id",
      header: "Permission ID",
      width: 380,
      renderCell: ({ value }) => (
        <span className="flex items-center gap-3 font-mono text-base text-cyan-700 dark:text-cyan-400">
          <KeyRound size={18} />
          {value}
        </span>
      ),
    },
    {
      key: "product",
      header: "Product",
      width: 155,
      renderCell: ({ value }) => <Product value={value} />,
    },
    { key: "resource", header: "Resource", width: 150 },
    {
      key: "action",
      header: "Action",
      width: 155,
      renderCell: ({ value }) => <Action value={value} />,
    },
    {
      key: "description",
      header: "Description",
      width: 260,
      renderCell: ({ value }) => (
        <span className="text-slate-600 dark:text-slate-400">{value}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      width: 145,
      renderCell: () => <Status />,
    },
    {
      key: "menu",
      header: "",
      width: 55,
      renderCell: () => (
        <button
          type="button"
          aria-label="Permission actions"
          className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <MoreHorizontal size={19} />
        </button>
      ),
    },
  ];
  const options = {
    product: [
      { value: "all", label: "All Products" },
      { value: "tbSIEM", label: "tbSIEM" },
      { value: "tbSOAR", label: "tbSOAR" },
    ],
    resource: [
      { value: "all", label: "All Resources" },
      { value: "Alert", label: "Alert" },
      { value: "Incident", label: "Incident" },
      { value: "Playbook", label: "Playbook" },
    ],
    action: [
      { value: "all", label: "All Actions" },
      { value: "READ", label: "READ" },
      { value: "UPDATE", label: "UPDATE" },
      { value: "DELETE", label: "DELETE" },
      { value: "EXECUTE", label: "EXECUTE" },
    ],
  };
  const selectClass =
    "h-10 border-slate-300 bg-white text-sm shadow-sm dark:border-slate-700 dark:bg-slate-800/80";
  return (
    <div className="min-h-full text-slate-700 dark:text-slate-300">
      <PageHeader
        title="Permissions"
        description="Define granular product, resource, and action rights used to compose access roles."
      />
      <div className="permissions-filter-toolbar mb-6">
        <FormInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search permissions..."
          // icon={Search}
          size="sm"
          className={selectClass}
        />
        <div className="permissions-filter-selects mt-2">
          <FormSelect
            value={product}
            onChange={(event) => setProduct(event.target.value)}
            options={options.product}
            size="sm"
            className={selectClass}
          />
          <FormSelect
            value={resource}
            onChange={(event) => setResource(event.target.value)}
            options={options.resource}
            size="sm"
            className={selectClass}
          />
          <FormSelect
            value={action}
            onChange={(event) => setAction(event.target.value)}
            options={options.action}
            size="sm"
            className={selectClass}
          />
        </div>
      </div>
      <Table
        data={visible}
        columns={columns}
        total={visible.length}
        max={20}
        pagination
        showColumnSelector={false}
      />
    </div>
  );
}
