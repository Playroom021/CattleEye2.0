import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import AuthShell from "../components/AuthShell";
import { ui } from "../components/authUi";
import { errorMessage } from "../utils";

// The e-mail link opens: /reset-password?token=...
export default function ResetPassword() {
  const { auth } = useAuth();
  const [params] = useSearchParams();
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      setMsg((await auth.resetPassword(params.get("token") || "", password)).message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (msg) {
    return (
      <AuthShell title="Password updated">
        <div className={ui.ok}>{msg}</div>
        <p className={ui.muted}><Link className={ui.link} to="/login">Go to login</Link></p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password">
      <form onSubmit={submit}>
        <label className={ui.label}>New password</label>
        <input className={ui.input} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={12} autoComplete="new-password" />
        <p className={ui.muted}>At least 12 characters, with letters and numbers.</p>
        {error && <div className={ui.error}>{error}</div>}
        <button className={ui.primary} disabled={busy}>{busy ? "Saving…" : "Reset password"}</button>
      </form>
    </AuthShell>
  );
}
