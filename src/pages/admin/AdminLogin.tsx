import React, { useEffect, useState } from "react";
import { KeyRound, Lock, ShieldAlert } from "lucide-react";
import { useUniverse } from "../../context/UniverseContext";
import { api } from "../../lib/api";

export function AdminLogin() {
  const { setUser } = useUniverse();
  const [authStatus, setAuthStatus] = useState<{ authProvider: string; configured: boolean } | null>(
    null
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [cognitoToken, setCognitoToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getAuthStatus()
      .then(setAuthStatus)
      .catch(() => setAuthStatus({ authProvider: "local", configured: false }));
  }, []);

  const handleQuickLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await api.quickLoginAdmin();
      setUser(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Quick login failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        authStatus?.authProvider === "cognito"
          ? await api.loginCognito(cognitoToken)
          : await api.loginLocal(email, password);
      setUser(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="glass-card border-aws-purple/35 p-7 sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-aws-purple/15 text-aws-purple">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <span className="font-mono text-[11px] uppercase tracking-widest text-aws-purple">
              Protected Route • /admin
            </span>
            <h1 className="font-display text-2xl font-bold text-white">Admin Sign In</h1>
          </div>
        </div>

        <p className="mt-3 text-sm text-slate-300">
          Pre-authorized accounts only. Sessions are validated server-side with{" "}
          <code className="font-mono text-xs text-aws-blue">HttpOnly</code> signed cookies and
          role-based access control.
        </p>

        {authStatus && !authStatus.configured && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-aws-orange/40 bg-aws-orange/10 p-4 text-xs text-amber-200"
          >
            <div className="flex items-center gap-2 font-semibold text-aws-orange">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              No Pre-Authorized Admin Configured Yet
            </div>
            <p className="mt-1.5 leading-relaxed text-slate-200">
              No hardcoded passwords exist in this app. Create a pre-authorized admin account on the
              server via:
            </p>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-navy-950 p-2 font-mono text-[11px] text-aws-blue">
              npm run admin:setup
            </pre>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleQuickLogin}
          disabled={loading}
          className="btn-primary mt-5 w-full justify-center py-2.5 text-sm"
        >
          <KeyRound className="h-4 w-4" />
          {loading ? "Signing in..." : "Quick Admin Login (No Setup Needed)"}
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-slate-500">
          <div className="h-px flex-1 bg-slate-800" />
          <span>or sign in with credentials</span>
          <div className="h-px flex-1 bg-slate-800" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {authStatus?.authProvider === "cognito" ? (
            <div>
              <label htmlFor="cognito-token" className="label-universe">
                Amazon Cognito ID Token (JWT)
              </label>
              <textarea
                id="cognito-token"
                rows={4}
                required
                value={cognitoToken}
                onChange={(e) => setCognitoToken(e.target.value)}
                placeholder="Paste verified Cognito ID token..."
                className="input-universe font-mono text-xs"
              />
            </div>
          ) : (
            <>
              <div>
                <label htmlFor="admin-email" className="label-universe">
                  Authorized Admin Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@rbu-builders.local"
                  className="input-universe"
                />
              </div>
              <div>
                <label htmlFor="admin-password" className="label-universe">
                  Password
                </label>
                <input
                  id="admin-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="input-universe"
                />
              </div>
            </>
          )}

          <button type="submit" disabled={loading} className="btn-aws-primary w-full">
            <KeyRound className="h-4 w-4" />
            {loading ? "Verifying Credentials..." : "Sign In to Admin Console"}
          </button>
        </form>
      </div>
    </div>
  );
}
