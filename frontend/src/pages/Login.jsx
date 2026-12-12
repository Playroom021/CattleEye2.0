import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import AuthShell from "../components/AuthShell";
import { ui } from "../components/authUi";
import { errorMessage } from "../utils";

export default function Login() {
  const { auth } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ email: "", password: "", code: "" });
  const [needCode, setNeedCode] = useState(false);
  const [unverified, setUnverified] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError(""); setInfo(""); setUnverified(false);
    try {
      const res = await auth.login(form.email, form.password, needCode ? form.code : undefined);
      if (res.twoFactorRequired) {
        setNeedCode(true);
        setInfo("Enter the 6-digit code from your authenticator app (or a recovery code).");
        return;
      }
      localStorage.removeItem("cattleeye_last_prediction"); // never show someone else's last result
      navigate(location.state?.from?.pathname || "/", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      if (err.code === "EMAIL_NOT_VERIFIED") setUnverified(true);
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    try {
      const res = await auth.resendVerification(form.email);
      setInfo(res.message); setError(""); setUnverified(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <AuthShell title="Welcome back" subtitle="Log in to analyse cattle and see your history.">
      <form onSubmit={submit}>
        <label className={ui.label}>Email</label>
        <input className={ui.input} type="email" value={form.email} onChange={set("email")} required autoComplete="email" />

        <label className={ui.label}>Password</label>
        <input className={ui.input} type="password" value={form.password} onChange={set("password")} required autoComplete="current-password" />

        {needCode && (
          <>
            <label className={ui.label}>Authentication code</label>
            <input className={ui.input} value={form.code} onChange={set("code")} required autoFocus autoComplete="one-time-code" placeholder="123456 or recovery code" />
          </>
        )}

        {info && <div className={ui.ok}>{info}</div>}
        {error && <div className={ui.error}>{error}</div>}
        {unverified && (
          <button type="button" className={ui.secondary} onClick={resend}>Resend verification email</button>
        )}

        <button className={ui.primary} disabled={busy}>
          {busy ? "Signing in…" : needCode ? "Verify & login" : "Login"}
        </button>

        <p className={ui.muted}>
          <Link className={ui.link} to="/forgot-password">Forgot password?</Link>
          {" · "}
          <Link className={ui.link} to="/register">Create account</Link>
        </p>
      </form>
    </AuthShell>
  );
}
