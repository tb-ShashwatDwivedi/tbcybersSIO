import React, { useCallback, useEffect, useState } from "react";
import { recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import toast from "react-hot-toast";
import { FormInput, Loader, useSharedUser as useUser } from "@tb/cybersio-platform-shared";
import { KeyRound, RefreshCw } from "lucide-react";
import PageHeader from "../common/PageHeader";
import { getData, patchData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { useRbacTenant } from "../../../context/RbacTenantContext";
import {
  canReadPasswordPolicy,
  canUpdatePasswordPolicy,
} from "../../../utils/passwordPolicyAccess";

function Toggle({ label, checked, onChange, disabled }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800/60">
      <span className="text-sm text-slate-700 dark:text-slate-200">{label}</span>
      <input
        type="checkbox"
        className="h-4 w-4 rounded border-slate-300"
        checked={Boolean(checked)}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
      />
    </label>
  );
}

function unwrapPolicy(body) {
  const inner = body?.success === true && body?.data != null ? body.data : body;
  return inner?.effective ?? inner;
}

/** type=text + digits only — avoids number input leading-zero / backspace quirks. */
function policyIntegerInputProps(value, onSet) {
  return {
    type: "text",
    inputMode: "numeric",
    autoComplete: "off",
    value: value === undefined || value === null ? "" : String(value),
    onChange: (e) => {
      const raw = e.target.value.trim();
      if (raw === "") {
        onSet(undefined);
        return;
      }
      if (!/^\d+$/.test(raw)) return;
      onSet(Number(raw));
    },
  };
}

export default function Policies() {
  const [apiNotice, setApiNotice] = useState("");
  const { user, user_info } = useUser();
  const sessionUser = user || user_info;
  const { tenantRevision, tenantName, canSwitchTenant } = useRbacTenant();
  const canRead = canReadPasswordPolicy(sessionUser);
  const canUpdate = canUpdatePasswordPolicy(sessionUser);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [complexity, setComplexity] = useState({});
  const [rotation, setRotation] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const body = await getData(Endpoints.PASSWORD_POLICY);
      const policy = unwrapPolicy(body);
      setComplexity(policy.complexity || {});
      setRotation(policy.rotation || {});
    } catch (err) {
      recordApiError(setApiNotice, err, "Failed to load password policies.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }
    load();
  }, [load, tenantRevision, canRead]);

  const save = async () => {
    setSaving(true);
    try {
      const body = await patchData(Endpoints.PASSWORD_POLICY, { complexity, rotation });
      const policy = unwrapPolicy(body);
      setComplexity(policy.complexity || {});
      setRotation(policy.rotation || {});
      toast.success("Password policies saved.");
    } catch (err) {
      recordApiError(setApiNotice, err, "Failed to save password policies.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[240px] items-center justify-center">
        <Loader />
      </div>
    );
  }

  if (!canRead) {
    return (
      <div className="min-h-full text-slate-700 dark:text-slate-300">
        <PageHeader
          title="Policies"
          description="You do not have permission to view password policies for this tenant."
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Policies"
        description={
          canSwitchTenant
            ? `Password complexity and rotation for tenant “${tenantName || "—"}” (local users only).`
            : "Tenant password complexity and rotation (local users only). Access policies (ABAC) remain catalog-only for now."
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900/40">
          <div className="mb-4 flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <KeyRound size={18} className="text-amber-600" />
            <h2 className="text-base font-semibold">Set password policy</h2>
          </div>
          <div className="space-y-3">
            <Toggle
              label="Enforce complexity rules"
              checked={complexity.enabled}
              onChange={(v) => setComplexity((c) => ({ ...c, enabled: v }))}
              disabled={!canUpdate}
            />
            <FormInput
              size="sm"
              label="Minimum length"
              disabled={!canUpdate}
              {...policyIntegerInputProps(complexity.min_length, (min_length) =>
                setComplexity((c) => ({ ...c, min_length }))
              )}
            />
            <Toggle
              label="Require uppercase"
              checked={complexity.require_uppercase}
              onChange={(v) => setComplexity((c) => ({ ...c, require_uppercase: v }))}
              disabled={!canUpdate}
            />
            <Toggle
              label="Require lowercase"
              checked={complexity.require_lowercase}
              onChange={(v) => setComplexity((c) => ({ ...c, require_lowercase: v }))}
              disabled={!canUpdate}
            />
            <Toggle
              label="Require digit"
              checked={complexity.require_digit}
              onChange={(v) => setComplexity((c) => ({ ...c, require_digit: v }))}
              disabled={!canUpdate}
            />
            <Toggle
              label="Require special character"
              checked={complexity.require_special}
              onChange={(v) => setComplexity((c) => ({ ...c, require_special: v }))}
              disabled={!canUpdate}
            />
            <Toggle
              label="Disallow username / email in password"
              checked={complexity.disallow_username_email}
              onChange={(v) => setComplexity((c) => ({ ...c, disallow_username_email: v }))}
              disabled={!canUpdate}
            />
            <FormInput
              size="sm"
              label="Password history (reuse last N passwords, 0 = off)"
              disabled={!canUpdate}
              {...policyIntegerInputProps(complexity.history_count, (history_count) =>
                setComplexity((c) => ({ ...c, history_count }))
              )}
            />
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900/40">
          <div className="mb-4 flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <RefreshCw size={18} className="text-sky-600" />
            <h2 className="text-base font-semibold">Password rotation policy</h2>
          </div>
          <div className="space-y-3">
            <Toggle
              label="Require periodic password change"
              checked={rotation.enabled}
              onChange={(v) => setRotation((r) => ({ ...r, enabled: v }))}
              disabled={!canUpdate}
            />
            <FormInput
              size="sm"
              label="Max password age (days)"
              disabled={!canUpdate || !rotation.enabled}
              {...policyIntegerInputProps(rotation.max_age_days, (max_age_days) =>
                setRotation((r) => ({ ...r, max_age_days }))
              )}
            />
            <FormInput
              size="sm"
              label="Warn before expiry (days, audit/logging in v1)"
              disabled={!canUpdate || !rotation.enabled}
              {...policyIntegerInputProps(rotation.warn_before_days, (warn_before_days) =>
                setRotation((r) => ({ ...r, warn_before_days }))
              )}
            />
            <p className="text-xs text-slate-500">
              When rotation is enabled, expired passwords block login until the user completes email reset.
            </p>
          </div>
        </section>
      </div>

      {canUpdate ? (
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900"
          >
            {saving ? "Saving…" : "Save password policies"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
