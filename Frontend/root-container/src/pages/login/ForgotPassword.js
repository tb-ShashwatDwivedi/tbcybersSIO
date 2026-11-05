import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { FormInput, Footer, requestPasswordReset, tb_logo } from "@tb/cybersio-platform-shared";
import loginBg from "../../../public/login_bg2.png";

export default function ForgotPassword() {
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email || "");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    const normalized = String(email || "").trim();
    if (!normalized) {
      setError("Email is required.");
      return;
    }
    setLoading(true);
    try {
      const res = await requestPasswordReset({ email: normalized });
      const body = res.data?.data ?? res.data;
      setMessage(body?.message || "If the account exists, a password reset link was sent.");
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Could not send reset email.");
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
          <h1 className="mb-2 text-center text-xl font-semibold text-slate-900 dark:text-slate-100">
            Forgot password
          </h1>
          <p className="mb-6 text-center text-sm text-slate-600 dark:text-slate-400">
            {location.state?.expired
              ? "Your password has expired. Request a reset link for your local account."
              : "Enter your account email. We will send a reset link for local accounts."}
          </p>
          <form onSubmit={submit} className="space-y-4">
            <FormInput
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
            {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white disabled:opacity-60"
            >
              {loading ? "Sending…" : "Send reset link"}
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
