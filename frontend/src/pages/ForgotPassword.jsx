import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import AuthShell from "../components/AuthShell";
import { ui } from "../components/authUi";
import { errorMessage } from "../utils";

export default function ForgotPassword() {
  const { auth } = useAuth();
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      setMsg((await auth.forgotPassword(email)).message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Forgot password" subtitle="We'll e-mail you a link to choose a new one.">
      <form onSubmit={submit}>
        <label className={ui.label}>Email</label>
        <input className={ui.input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        {msg && <div className={ui.ok}>{msg}</div>}
        {error && <div className={ui.error}>{error}</div>}
        <button className={ui.primary} disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
        <p className={ui.muted}><Link className={ui.link} to="/login">Back to login</Link></p>
      </form>
    </AuthShell>
  );
}
