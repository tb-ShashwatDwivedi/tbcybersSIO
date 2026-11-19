import React, { useMemo, useState } from "react";
import {
  DetailsDrawer,
  FormInput,
  FormSelect,
  Modal,
  Table,
} from "@tb/cybersio-platform-shared";
import { Plus, Target } from "lucide-react";
import PageHeader from "../common/PageHeader";
import { useRbacMock } from "../../../mock/RbacMockContext";

const Status = ({ value }) => (
  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
    <span className="h-1.5 w-1.5 rounded-full bg-current" />
    {value}
  </span>
);

const selectClass =
  "h-10 w-full rounded-lg border-slate-300 bg-white text-sm shadow-sm dark:border-slate-700 dark:bg-slate-800/80";

export default function Scopes() {
  const { scopes, tenants, products, addScope } = useRbacMock();
  const [query, setQuery] = useState("");
  const [tenant, setTenant] = useState("all");
  const [product, setProduct] = useState("all");
  const [type, setType] = useState("all");
  const [selected, setSelected] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    name: "",
    type: "Tenant",
    tenant: tenants[0] || "Acme Corp",
    product: products[0] || "tbSIEM",
  });

  const filtered = useMemo(
    () =>
      scopes.filter((s) => {
        const q = query.trim().toLowerCase();
        if (q && !s.name.toLowerCase().includes(q)) return false;
        if (tenant !== "all" && s.tenant !== tenant) return false;
        if (product !== "all" && s.product !== product) return false;
        if (type !== "all" && s.type !== type) return false;
        return true;
      }),
    [scopes, query, tenant, product, type]
  );

  const columns = [
    {
      key: "name",
      header: "Scope Name",
      renderCell: ({ row }) => (
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400">
            <Target size={15} />
          </span>
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{row.name}</span>
        </div>
      ),
    },
    { key: "type", header: "Type" },
    { key: "tenant", header: "Tenant" },
    { key: "product", header: "Product" },
    {
      key: "objects",
      header: "Objects",
      renderCell: ({ row }) => row.objects?.length ?? 0,
    },
    {
      key: "assignedRoles",
      header: "Roles",
      renderCell: ({ row }) => (row.assignedRoles || []).join(", ") || "—",
    },
    {
      key: "status",
      header: "Status",
      renderCell: ({ value }) => <Status value={value} />,
    },
  ];

  const save = () => {
    if (!form.name.trim()) return;
    addScope(form);
    setShowCreate(false);
    setForm({
      name: "",
      type: "Tenant",
      tenant: tenants[0] || "Acme Corp",
      product: products[0] || "tbSIEM",
    });
  };

  return (
    <div>
      <PageHeader
        title="Scopes"
        description="Limit role grants to tenants, products, or specific assets"
        action={
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="btn-primary flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm"
          >
            <Plus size={17} />
            Create Scope
          </button>
        }
      />

      <div className="scopes-filter-toolbar mb-6">
        <FormInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search scopes..."
          size="sm"
          className={selectClass}
        />
        <div className="scopes-filter-selects mt-2">
          <FormSelect
            value={tenant}
            onChange={(e) => setTenant(e.target.value)}
            options={[{ value: "all", label: "All Tenants" }, ...tenants.map((t) => ({ value: t, label: t }))]}
            size="sm"
            className={selectClass}
          />
          <FormSelect
            value={product}
            onChange={(e) => setProduct(e.target.value)}
            options={[{ value: "all", label: "All Products" }, ...products.map((p) => ({ value: p, label: p }))]}
            size="sm"
            className={selectClass}
          />
          <FormSelect
            value={type}
            onChange={(e) => setType(e.target.value)}
            options={[
              { value: "all", label: "All Types" },
              { value: "Tenant", label: "Tenant" },
              { value: "Product", label: "Product" },
              { value: "Asset/Object", label: "Asset/Object" },
            ]}
            size="sm"
            className={selectClass}
          />
        </div>
      </div>

      <Table
        data={filtered}
        columns={columns}
        total={filtered.length}
        max={20}
        pagination
        showColumnSelector={false}
        onRowClick={setSelected}
      />

      {selected && (
        <DetailsDrawer
          isOpen
          onClose={() => setSelected(null)}
          title={`${selected.name} · Scope`}
          width="40vw"
          minWidth="420px"
        >
          <div className="space-y-3 text-sm">
            <Status value={selected.status} />
            <div><span className="text-slate-500">Type:</span> {selected.type}</div>
            <div><span className="text-slate-500">Tenant:</span> {selected.tenant}</div>
            <div><span className="text-slate-500">Product:</span> {selected.product}</div>
            <div>
              <h4 className="mb-1 text-xs font-semibold uppercase text-slate-500">Objects</h4>
              <ul className="list-disc pl-4">
                {(selected.objects || []).map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
            </div>
          </div>
        </DetailsDrawer>
      )}

      {showCreate && (
        <Modal isOpen onClose={() => setShowCreate(false)} title="Create Scope" size="md" closeOnBackdropClick={false}>
          <div className="space-y-3">
            <FormInput
              label="Name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
            <FormSelect
              label="Type"
              value={form.type}
              onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
              options={[
                { value: "Tenant", label: "Tenant" },
                { value: "Product", label: "Product" },
                { value: "Asset/Object", label: "Asset/Object" },
              ]}
            />
            <FormSelect
              label="Tenant"
              value={form.tenant}
              onChange={(e) => setForm((f) => ({ ...f, tenant: e.target.value }))}
              options={tenants.map((t) => ({ value: t, label: t }))}
            />
            <FormSelect
              label="Product"
              value={form.product}
              onChange={(e) => setForm((f) => ({ ...f, product: e.target.value }))}
              options={products.map((p) => ({ value: p, label: p }))}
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
