import React, { useMemo, useState } from "react";
import {
  FormInput,
  FormSelect,
  Modal,
  Table,
} from "@tb/cybersio-platform-shared";
import { FileText, Plus } from "lucide-react";
import PageHeader from "../common/PageHeader";
import { useRbacMock } from "../../../mock/RbacMockContext";
import { clearFieldError, createPolicySchema, validateForm } from "../../../validation";

const selectClass =
  "h-10 w-full rounded-lg border-slate-300 bg-white text-sm shadow-sm dark:border-slate-700 dark:bg-slate-800/80";

export default function Policies() {
  const { policies, products, addPolicy, togglePolicyStatus } = useRbacMock();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [product, setProduct] = useState("all");
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    product: products[0] || "tbSIEM",
    resource: "",
    action: "READ",
    control: "None",
    decision: "ALLOW",
  });
  const [errors, setErrors] = useState({});

  const filtered = useMemo(
    () =>
      policies.filter((p) => {
        const q = query.trim().toLowerCase();
        if (q && !`${p.name} ${p.description}`.toLowerCase().includes(q)) return false;
        if (status !== "all" && p.status !== status) return false;
        if (product !== "all" && p.product !== product) return false;
        return true;
      }),
    [policies, query, status, product]
  );

  const columns = [
    {
      key: "name",
      header: "Policy",
      renderCell: ({ row }) => (
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <FileText size={15} />
          </span>
          <span>
            <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">{row.name}</span>
            <span className="block text-xs text-slate-500">{row.description}</span>
          </span>
        </div>
      ),
    },
    {
      key: "resource",
      header: "Resource",
      renderCell: ({ row }) => `${row.product} / ${row.resource}`,
    },
    {
      key: "conditions",
      header: "Conditions",
      renderCell: ({ row }) => `${row.conditions?.length ?? 0} condition(s)`,
    },
    { key: "control", header: "Control" },
    { key: "priority", header: "Priority" },
    {
      key: "status",
      header: "Status",
      renderCell: ({ row }) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            togglePolicyStatus(row.id);
          }}
          className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${
            row.status === "on"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400"
          }`}
        >
          {row.status === "on" ? "On" : "Off"}
        </button>
      ),
    },
  ];

  const save = () => {
    const validation = validateForm(createPolicySchema, form);
    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }
    addPolicy(form);
    setShowCreate(false);
    setErrors({});
    setForm({
      name: "",
      description: "",
      product: products[0] || "tbSIEM",
      resource: "",
      action: "READ",
      control: "None",
      decision: "ALLOW",
    });
  };

  return (
    <div>
      <PageHeader
        title="Policies"
        description="Conditional controls that refine allow, deny, MFA, and approval decisions"
        action={
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="btn-primary flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm"
          >
            <Plus size={17} />
            Create Policy
          </button>
        }
      />

      <div className="policies-filter-toolbar mb-6">
        <FormInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search policies..."
          size="sm"
          className={selectClass}
        />
        <div className="policies-filter-selects mt-2">
          <FormSelect
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            options={[
              { value: "all", label: "All Status" },
              { value: "on", label: "On" },
              { value: "off", label: "Off" },
            ]}
            size="sm"
            className={selectClass}
          />
          <FormSelect
            value={product}
            onChange={(e) => setProduct(e.target.value)}
            options={[
              { value: "all", label: "All Products" },
              ...products.map((p) => ({ value: p, label: p })),
              { value: "All", label: "All" },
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
      />

      {showCreate && (
        <Modal isOpen onClose={() => setShowCreate(false)} title="Create Policy" size="lg">
          <div className="space-y-3">
            <FormInput
              label="Name"
              required
              value={form.name}
              onChange={(e) => {
                clearFieldError(setErrors, "name");
                setForm((f) => ({ ...f, name: e.target.value }));
              }}
              error={errors.name}
            />
            <FormInput
              label="Description"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
            <FormSelect
              label="Product"
              value={form.product}
              onChange={(e) => setForm((f) => ({ ...f, product: e.target.value }))}
              options={[...products, "All"].map((p) => ({ value: p, label: p }))}
            />
            <FormInput
              label="Resource"
              required
              value={form.resource}
              onChange={(e) => {
                clearFieldError(setErrors, "resource");
                setForm((f) => ({ ...f, resource: e.target.value }));
              }}
              error={errors.resource}
            />
            <FormSelect
              label="Action"
              value={form.action}
              onChange={(e) => setForm((f) => ({ ...f, action: e.target.value }))}
              options={["READ", "UPDATE", "DELETE", "EXECUTE", "DEPLOY", "CONNECT", "ROTATE"].map((a) => ({
                value: a,
                label: a,
              }))}
            />
            <FormSelect
              label="Control"
              value={form.control}
              onChange={(e) => setForm((f) => ({ ...f, control: e.target.value }))}
              options={[
                { value: "None", label: "None" },
                { value: "MFA", label: "MFA" },
                { value: "Approval", label: "Approval" },
              ]}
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
