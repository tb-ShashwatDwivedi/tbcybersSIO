import React, { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FormInput, Footer, confirmPasswordReset, tb_logo } from "@tb/cybersio-platform-shared";
import loginBg from "../../../public/login_bg2.png";

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = useMemo(() => searchParams.get("token") || "", [searchParams]);
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!token) {
      setError("Reset link is invalid or missing a token.");
      return;
    }
    if (!password) {
      setError("Enter a new password.");
      return;
    }
    setLoading(true);
    try {
      const res = await confirmPasswordReset({ token, newPassword: password });
      const body = res.data?.data ?? res.data;
      setMessage(body?.message || "Password updated. You can sign in now.");
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Could not reset password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="flex min-h-screen flex-col bg-cover bg-center"
      style={{ backgroundImage: `url(${loginBg})` }}
    >
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl bg-white/95 p-8 shadow-xl dark:bg-slate-900/95">
          <img src={tb_logo} alt="Logo" className="mx-auto mb-6 h-10" />
          <h1 className="mb-6 text-center text-xl font-semibold text-slate-900 dark:text-slate-100">
            Set new password
          </h1>
          <form onSubmit={submit} className="space-y-4">
            <FormInput
              label="New password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="new-password"
            />
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
            {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white disabled:opacity-60"
            >
              {loading ? "Saving…" : "Update password"}
            </button>
          </form>
          <p className="mt-4 text-center text-sm">
            <Link to="/login" className="text-sky-700 hover:underline">Back to login</Link>
          </p>
        </div>
      </div>
      <Footer />
    </div>
  );
}
