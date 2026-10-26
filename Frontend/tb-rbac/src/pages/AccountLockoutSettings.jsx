import React, { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { Loader } from "@tb/cybersio-platform-shared";
import { API_BASE } from "../services/api";
import { getBackendErrorMessage } from "./UserManagement";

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
    fetch(`${API_BASE}/api/auth/security/account-lockout`, {
      headers: { ...getAuthHeaders() },
    })
      .then((res) => res.json())
      .then((data) => {
        const loaded = data.policy || null;
        if (loaded) {
          loaded.lockoutType = normalizeLockoutType(loaded.lockoutType);
        }
        setPolicy(loaded);
      })
      .catch(() => {
        Swal.fire("Error", "Failed to load lockout policy.", "error");
      })
      .finally(() => setLoading(false));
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
        maxFailedAttempts: Number(policy.maxFailedAttempts) || 5,
        lockDurationMinutes: Number(policy.lockDurationMinutes) || 15,
        attemptWindowMinutes: Number(policy.attemptWindowMinutes) || 15,
        permanentEscalationAttempts: policy.permanentEscalationAttempts ?? 10,
        permanentEscalationWindowMinutes: policy.permanentEscalationWindowMinutes ?? 60,
      };

      const res = await fetch(`${API_BASE}/api/auth/security/account-lockout`, {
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
              <input
                type="number"
                min={1}
                max={50}
                className={fieldClass}
                value={policy.maxFailedAttempts ?? 5}
                onChange={(e) => updateField("maxFailedAttempts", Number(e.target.value))}
              />
            </div>

            {showTemporaryFields && (
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Temporary lock duration (minutes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  className={fieldClass}
                  value={policy.lockDurationMinutes ?? 15}
                  onChange={(e) => updateField("lockDurationMinutes", Number(e.target.value))}
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Failed-attempt counting window (minutes)
              </label>
              <input
                type="number"
                min={1}
                max={1440}
                className={fieldClass}
                value={policy.attemptWindowMinutes ?? 15}
                onChange={(e) => updateField("attemptWindowMinutes", Number(e.target.value))}
              />
            </div>
          </>
        )}
      </div>

      <button
        type="button"
        disabled={saving}
        onClick={handleSave}
        className="px-5 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
      >
        {saving ? "Saving…" : "Save policy"}
      </button>
    </div>
  );
}
