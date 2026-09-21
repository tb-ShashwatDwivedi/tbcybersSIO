import React, { useMemo, useState } from "react";
import { FormInput, FormSelect, Modal, Table } from "@tb/cybersio-platform-shared";
import { KeyRound, MoreHorizontal, Plus } from "lucide-react";
import PageHeader from "../common/PageHeader";
import { useRbacMock } from "../../../mock/RbacMockContext";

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
const Status = ({ value }) => (
  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
    <span className="h-1.5 w-1.5 rounded-full bg-current" />
    {value}
  </span>
);

export default function Permissions() {
  const { permissions, products, addPermission } = useRbacMock();
  const [query, setQuery] = useState("");
  const [product, setProduct] = useState("all");
  const [resource, setResource] = useState("all");
  const [action, setAction] = useState("all");
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    id: "",
    product: products[0] || "tbSIEM",
    resource: "",
    action: "READ",
    description: "",
  });

  const visible = useMemo(
    () =>
      permissions.filter(
        (p) =>
          (!query ||
            `${p.id} ${p.canonicalId || ""} ${p.description}`
              .toLowerCase()
              .includes(query.toLowerCase())) &&
          (product === "all" || p.product === product) &&
          (resource === "all" || p.resource === resource) &&
          (action === "all" || p.action === action)
      ),
    [permissions, query, product, resource, action]
  );

  const resourceOptions = useMemo(() => {
    const set = new Set(permissions.map((p) => p.resource).filter(Boolean));
    return [{ value: "all", label: "All Resources" }, ...[...set].map((r) => ({ value: r, label: r }))];
  }, [permissions]);

  const columns = [
    {
      key: "id",
      header: "Permission ID",
      width: 380,
      renderCell: ({ row }) => (
        <span className="flex items-center gap-3 font-mono text-base text-cyan-700 dark:text-cyan-400">
          <KeyRound size={18} />
          {row.canonicalId || row.id}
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
      renderCell: ({ value }) => <Status value={value} />,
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

  const selectClass =
    "h-10 border-slate-300 bg-white text-sm shadow-sm dark:border-slate-700 dark:bg-slate-800/80";

  const save = () => {
    if (!form.id.trim() || !form.resource.trim()) return;
    addPermission({
      ...form,
      canonicalId: form.id.trim(),
      id: form.id.trim(),
    });
    setShowCreate(false);
    setForm({
      id: "",
      product: products[0] || "tbSIEM",
      resource: "",
      action: "READ",
      description: "",
    });
  };

  return (
    <div className="min-h-full text-slate-700 dark:text-slate-300">
      <PageHeader
        title="Permissions"
        description="Define granular product, resource, and action rights used to compose access roles."
        action={
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="btn-primary flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm"
          >
            <Plus size={17} />
            Create Permission
          </button>
        }
      />
      <div className="permissions-filter-toolbar mb-6">
        <FormInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search permissions..."
          size="sm"
          className={selectClass}
        />
        <div className="permissions-filter-selects mt-2">
          <FormSelect
            value={product}
            onChange={(event) => setProduct(event.target.value)}
            options={[
              { value: "all", label: "All Products" },
              ...products.map((p) => ({ value: p, label: p })),
            ]}
            size="sm"
            className={selectClass}
          />
          <FormSelect
            value={resource}
            onChange={(event) => setResource(event.target.value)}
            options={resourceOptions}
            size="sm"
            className={selectClass}
          />
          <FormSelect
            value={action}
            onChange={(event) => setAction(event.target.value)}
            options={[
              { value: "all", label: "All Actions" },
              { value: "READ", label: "READ" },
              { value: "UPDATE", label: "UPDATE" },
              { value: "DELETE", label: "DELETE" },
              { value: "EXECUTE", label: "EXECUTE" },
              { value: "CONNECT", label: "CONNECT" },
              { value: "ROTATE", label: "ROTATE" },
              { value: "DEPLOY", label: "DEPLOY" },
            ]}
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

      {showCreate && (
        <Modal isOpen onClose={() => setShowCreate(false)} title="Create Permission" size="md">
          <div className="space-y-3">
            <FormInput
              label="Permission ID"
              value={form.id}
              onChange={(e) => setForm((f) => ({ ...f, id: e.target.value }))}
              placeholder="product.resource.action"
            />
            <FormSelect
              label="Product"
              value={form.product}
              onChange={(e) => setForm((f) => ({ ...f, product: e.target.value }))}
              options={products.map((p) => ({ value: p, label: p }))}
            />
            <FormInput
              label="Resource"
              value={form.resource}
              onChange={(e) => setForm((f) => ({ ...f, resource: e.target.value }))}
            />
            <FormSelect
              label="Action"
              value={form.action}
              onChange={(e) => setForm((f) => ({ ...f, action: e.target.value }))}
              options={["READ", "UPDATE", "DELETE", "EXECUTE", "CONNECT", "ROTATE", "DEPLOY"].map((a) => ({
                value: a,
                label: a,
              }))}
            />
            <FormInput
              label="Description"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="rounded-lg px-3 py-2 text-sm">
                Cancel
              </button>
              <button type="button" onClick={save} className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold">
                Create
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
