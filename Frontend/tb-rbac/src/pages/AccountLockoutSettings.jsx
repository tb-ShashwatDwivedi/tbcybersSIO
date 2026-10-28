import React, { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { Loader } from "@tb/cybersio-platform-shared";
import { getAPIBase } from "../services/api";
import { getBackendErrorMessage } from "./UserManagement";
import { isValidPolicyNumber } from "../utils/parseNumericInput";
import PolicyNumberField from "../components/PolicyNumberField";
import {
  LOCKOUT_ATTEMPT_WINDOW_MINUTES,
  LOCKOUT_DURATION_MINUTES,
  LOCKOUT_MAX_FAILED_ATTEMPTS,
  policyRangeLabel,
} from "../utils/accountLockoutPolicyLimits";

const fieldClass =
  "w-full max-w-md rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500";

function getAuthHeaders() {
  const token = localStorage.getItem("access_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function normalizeLockoutType(lockoutType) {
  return lockoutType === "permanent" ? "permanent" : "temporary";
}

function mapLockoutTypeToFlags(lockoutType) {
  if (normalizeLockoutType(lockoutType) === "permanent") {
    return { temporaryEnabled: false, permanentEnabled: true };
  }
  return { temporaryEnabled: true, permanentEnabled: false };
}

export default function AccountLockoutSettings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [policy, setPolicy] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const base = await getAPIBase();
        const res = await fetch(`${base}/api/auth/security/account-lockout`, {
          headers: { ...getAuthHeaders() },
        });
        const data = await res.json();
        const loaded = data.policy || null;
        if (loaded) {
          loaded.lockoutType = normalizeLockoutType(loaded.lockoutType);
        }
        if (!cancelled) setPolicy(loaded);
      } catch {
        if (!cancelled) {
          Swal.fire("Error", "Failed to load lockout policy.", "error");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateField = (key, value) => {
    setPolicy((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const lockoutType = normalizeLockoutType(policy.lockoutType);
      const typeFlags = mapLockoutTypeToFlags(lockoutType);
      const payload = {
        enabled: Boolean(policy.enabled),
        lockoutType,
        ...typeFlags,
        maxFailedAttempts: Number(policy.maxFailedAttempts),
        lockDurationMinutes: Number(policy.lockDurationMinutes),
        attemptWindowMinutes: Number(policy.attemptWindowMinutes),
        permanentEscalationAttempts: policy.permanentEscalationAttempts ?? 10,
        permanentEscalationWindowMinutes: policy.permanentEscalationWindowMinutes ?? 60,
      };

      const base = await getAPIBase();
      const res = await fetch(`${base}/api/auth/security/account-lockout`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw { response: { data, status: res.status } };
      }
      setPolicy(data.policy);
      Swal.fire("Saved", "Account lockout policy updated.", "success");
    } catch (error) {
      Swal.fire("Error", getBackendErrorMessage(error), "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !policy) {
    return <Loader />;
  }

  const lockoutType = normalizeLockoutType(policy.lockoutType);
  const showTemporaryFields = lockoutType === "temporary";

  const saveDisabled =
    saving ||
    (policy.enabled &&
      (!isValidPolicyNumber(policy.maxFailedAttempts) ||
        !isValidPolicyNumber(policy.attemptWindowMinutes) ||
        (showTemporaryFields &&
          !isValidPolicyNumber(policy.lockDurationMinutes))));

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
          Account lockout policy
        </h2>
        <p className="text-gray-600 dark:text-gray-400 mt-1">
          Choose temporary or permanent lockout after failed logins.
        </p>
      </div>

      <div className="space-y-5 rounded-lg border border-gray-200 dark:border-gray-700 p-5">
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Lockout enabled
          </label>
          <select
            className={fieldClass}
            value={policy.enabled ? "yes" : "no"}
            onChange={(e) => updateField("enabled", e.target.value === "yes")}
          >
            <option value="no">No</option>
            <option value="yes">Yes</option>
          </select>
        </div>

        {policy.enabled && (
          <>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Lockout type
              </label>
              <select
                className={fieldClass}
                value={lockoutType}
                onChange={(e) => updateField("lockoutType", e.target.value)}
              >
                <option value="temporary">Temporary only</option>
                <option value="permanent">Permanent only</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                {lockoutType === "permanent"
                  ? "Max failed attempts before permanent lock"
                  : "Max failed attempts before temporary lock"}
              </label>
              <PolicyNumberField
                fieldClass={fieldClass}
                placeholder="5"
                value={policy.maxFailedAttempts}
                onChange={(n) => updateField("maxFailedAttempts", n)}
              />
            </div>

            {showTemporaryFields && (
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Temporary lock duration (minutes)
                </label>
                <PolicyNumberField
                  fieldClass={fieldClass}
                  placeholder="15"
                  value={policy.lockDurationMinutes}
                min={LOCKOUT_MAX_FAILED_ATTEMPTS.min}
                max={LOCKOUT_MAX_FAILED_ATTEMPTS.max}
                rangeHint={policyRangeLabel(LOCKOUT_MAX_FAILED_ATTEMPTS, "attempts")}
                  onChange={(n) => updateField("lockDurationMinutes", n)}
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Failed-attempt counting window (minutes)
              </label>
              <PolicyNumberField
                fieldClass={fieldClass}
                placeholder="15"
                value={policy.attemptWindowMinutes}
                  min={LOCKOUT_DURATION_MINUTES.min}
                  max={LOCKOUT_DURATION_MINUTES.max}
                  rangeHint={policyRangeLabel(
                    LOCKOUT_DURATION_MINUTES,
                    "minutes (max 24 hours)",
                  )}
                onChange={(n) => updateField("attemptWindowMinutes", n)}
              />
            </div>
          </>
        )}
      </div>

      <button
        type="button"
        disabled={saveDisabled}
        onClick={handleSave}
        className="px-5 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
      >
                min={LOCKOUT_ATTEMPT_WINDOW_MINUTES.min}
                max={LOCKOUT_ATTEMPT_WINDOW_MINUTES.max}
                rangeHint={policyRangeLabel(
                  LOCKOUT_ATTEMPT_WINDOW_MINUTES,
                  "minutes (max 24 hours)",
                )}
        {saving ? "Saving…" : "Save policy"}
      </button>
    </div>
  );
}
