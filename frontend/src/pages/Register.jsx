import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import AuthShell from "../components/AuthShell";
import { ui } from "../components/authUi";
import { errorMessage } from "../utils";

export default function Register() {
  const { auth } = useAuth();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const res = await auth.register(form);
      setDone(res.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <AuthShell title="Check your inbox">
        <div className={ui.ok}>{done}</div>
        <p className={ui.muted}>
          Click the link in the e-mail to verify your address, then{" "}
          <Link className={ui.link} to="/login">log in</Link>.
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Create your account" subtitle="Free. Takes less than a minute.">
      <form onSubmit={submit}>
        <label className={ui.label}>Name</label>
        <input className={ui.input} value={form.name} onChange={set("name")} required maxLength={80} autoComplete="name" />

        <label className={ui.label}>Email</label>
        <input className={ui.input} type="email" value={form.email} onChange={set("email")} required autoComplete="email" />

        <label className={ui.label}>Password</label>
        <input className={ui.input} type="password" value={form.password} onChange={set("password")} required minLength={12} autoComplete="new-password" />
        <p className={ui.muted}>At least 12 characters, with letters and numbers.</p>

        {error && <div className={ui.error}>{error}</div>}
        <button className={ui.primary} disabled={busy}>{busy ? "Creating…" : "Register"}</button>

        <p className={ui.muted}>
          Already have an account? <Link className={ui.link} to="/login">Login</Link>
        </p>
      </form>
    </AuthShell>
  );
}
