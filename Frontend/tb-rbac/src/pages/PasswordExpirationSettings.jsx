import React, { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { Loader } from "@tb/cybersio-platform-shared";
import { getAPIBase } from "../services/api";
import { getBackendErrorMessage } from "./UserManagement";
import { isValidPolicyNumber } from "../utils/parseNumericInput";
import PolicyNumberField from "../components/PolicyNumberField";

const fieldClass =
  "w-full max-w-md rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500";

function getAuthHeaders() {
  const token = localStorage.getItem("access_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function PasswordExpirationSettings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [policy, setPolicy] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const base = await getAPIBase();
        const res = await fetch(`${base}/api/auth/security/password-expiration`, {
          headers: { ...getAuthHeaders() },
          credentials: "include",
        });
        const data = await res.json();
        if (!cancelled) setPolicy(data.policy || null);
      } catch {
        if (!cancelled) {
          Swal.fire("Error", "Failed to load password expiration policy.", "error");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const base = await getAPIBase();
      const res = await fetch(`${base}/api/auth/security/password-expiration`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify(policy),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw { response: { data, status: res.status } };
      setPolicy(data.policy);
      Swal.fire("Saved", "Password expiration policy updated.", "success");
    } catch (error) {
      Swal.fire("Error", getBackendErrorMessage(error), "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !policy) return <Loader />;

  const saveDisabled =
    saving || (policy.enabled && !isValidPolicyNumber(policy.validityDays));

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
          Password expiration
        </h2>
        <p className="text-gray-600 dark:text-gray-400 mt-1">
          Local users must change passwords after the validity period. 
        </p>
      </div>

      <div className="space-y-5 rounded-lg border border-gray-200 dark:border-gray-700 p-5">
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Password expiration enabled
          </label>
          <select
            className={fieldClass}
            value={policy.enabled ? "yes" : "no"}
            onChange={(e) =>
              setPolicy((p) => ({ ...p, enabled: e.target.value === "yes" }))
            }
          >
            <option value="no">No</option>
            <option value="yes">Yes</option>
          </select>
        </div>

        {policy.enabled && (
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Password validity (days)
            </label>
            <PolicyNumberField
              fieldClass={fieldClass}
              placeholder="90"
              value={policy.validityDays}
              onChange={(n) => setPolicy((p) => ({ ...p, validityDays: n }))}
            />
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={saveDisabled}
        onClick={handleSave}
        className="px-5 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
      >
        {saving ? "Saving…" : "Save policy"}
      </button>
    </div>
  );
}
