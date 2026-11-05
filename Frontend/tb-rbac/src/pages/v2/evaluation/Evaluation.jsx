import React, { useMemo, useState } from "react";
import { FormSelect, Table } from "@tb/cybersio-platform-shared";
import { Play } from "lucide-react";
import PageHeader from "../common/PageHeader";
import { useRbacMock } from "../../../mock/RbacMockContext";

const DECISIONS = ["ALLOW", "DENY", "REQUIRE MFA", "REQUIRE APPROVAL"];

export default function Evaluation() {
  const { users, products, addAuthLog } = useRbacMock();
  const [userId, setUserId] = useState("");
  const [product, setProduct] = useState(products[0] || "");
  const [resource, setResource] = useState("Alert");
  const [action, setAction] = useState("READ");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const userOptions = useMemo(
    () => [
      { value: "", label: "Select user" },
      ...users.map((u) => ({ value: u.id, label: u.name })),
    ],
    [users]
  );

  const run = () => {
    const selected = users.find((u) => u.id === userId);
    setBusy(true);
    setTimeout(() => {
      const steps = [];
      if (!selected) {
        steps.push({ label: "Identity", status: "fail", detail: "User not found" });
        setResult({ decision: "DENY", steps });
        setBusy(false);
        return;
      }
      steps.push({ label: "Identity", status: "pass", detail: "User authenticated" });
      steps.push({ label: "Profile", status: "pass", detail: selected.profile || "—" });
      steps.push({
        label: "Role",
        status: "pass",
        detail: (selected.roles || []).join(", ") || "none",
      });
      const decision =
        selected.status !== "Active"
          ? "DENY"
          : (selected.roles || []).includes("SUPER_ADMIN")
            ? "ALLOW"
            : DECISIONS[Math.floor(Math.random() * DECISIONS.length)];
      steps.push({
        label: "Permission",
        status: decision === "DENY" ? "fail" : "pass",
        detail: `${product.toLowerCase()}.${resource.toLowerCase()}.${action.toLowerCase()}`,
      });
      setResult({ decision, steps });
      addAuthLog({
        user: selected.name,
        tenant: selected.tenant,
        product,
        resource,
        action,
        role: selected.role,
        permission: `${product.toLowerCase()}.${resource.toLowerCase()}.${action.toLowerCase()}`,
        scope: "—",
        policy: "Evaluation Simulator",
        conditions: [],
        decision,
      });
      setBusy(false);
    }, 400);
  };

  return (
    <div>
      <PageHeader
        title="Access Evaluation"
        description="Simulate authorization decisions for a subject, product, resource, and action"
        action={
          <button
            type="button"
            onClick={run}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            <Play size={16} />
            {busy ? "Evaluating…" : "Evaluate"}
          </button>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormSelect
          label="User"
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          options={userOptions}
        />
        <FormSelect
          label="Product"
          value={product}
          onChange={(e) => setProduct(e.target.value)}
          options={products.map((p) => ({ value: p, label: p }))}
        />
        <FormSelect
          label="Resource"
          value={resource}
          onChange={(e) => setResource(e.target.value)}
          options={["Alert", "Incident", "Credential", "Playbook", "Scan"].map((r) => ({
            value: r,
            label: r,
          }))}
        />
        <FormSelect
          label="Action"
          value={action}
          onChange={(e) => setAction(e.target.value)}
          options={["READ", "UPDATE", "EXECUTE", "CONNECT", "DEPLOY"].map((a) => ({
            value: a,
            label: a,
          }))}
        />
      </div>

      {result ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900/60">
          <div className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Decision:{" "}
            <span className="text-primary">{result.decision}</span>
          </div>
          <ul className="space-y-2">
            {result.steps.map((s) => (
              <li
                key={s.label}
                className="flex items-start justify-between gap-3 text-sm"
              >
                <span className="text-slate-700 dark:text-slate-300">
                  <span
                    className={
                      s.status === "pass"
                        ? "text-emerald-600"
                        : s.status === "warn"
                          ? "text-amber-600"
                          : "text-red-600"
                    }
                  >
                    [{s.status}]
                  </span>{" "}
                  {s.label}
                  {s.detail ? ` — ${s.detail}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700">
          Choose inputs and run an evaluation.
        </div>
      )}
    </div>
  );
}
