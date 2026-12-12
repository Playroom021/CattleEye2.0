import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import AuthShell from "../components/AuthShell";
import { ui } from "../components/authUi";
import { errorMessage } from "../utils";

function ChangePassword() {
  const { auth } = useAuth();
  const [f, setF] = useState({ currentPassword: "", newPassword: "" });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault(); setMsg(""); setError("");
    try {
      await auth.changePassword(f.currentPassword, f.newPassword);
      setMsg("Password changed. Your other devices were logged out.");
      setF({ currentPassword: "", newPassword: "" });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={submit} className="border-b border-gray-200 pb-6">
      <h2 className="mt-4 text-lg font-bold text-gray-900">Change password</h2>
      <label className={ui.label}>Current password</label>
      <input className={ui.input} type="password" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} required autoComplete="current-password" />
      <label className={ui.label}>New password</label>
      <input className={ui.input} type="password" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} required minLength={12} autoComplete="new-password" />
      {msg && <div className={ui.ok}>{msg}</div>}
      {error && <div className={ui.error}>{error}</div>}
      <button className={ui.primary}>Update password</button>
    </form>
  );
}

function TwoFactor() {
  const { user, auth, refreshUser } = useAuth();
  const [setup, setSetup] = useState(null);       // { qrCodeDataUrl, secret }
  const [recovery, setRecovery] = useState(null); // string[]
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const run = async (fn) => {
    setError(""); setMsg("");
    try { await fn(); } catch (err) { setError(errorMessage(err)); }
  };

  const start = () => run(async () => setSetup(await auth.setup2FA()));
  const enable = () => run(async () => {
    const res = await auth.enable2FA(code);
    setRecovery(res.recoveryCodes); setSetup(null); setCode("");
    await refreshUser();
  });
  const disable = () => run(async () => {
    await auth.disable2FA(password, code);
    setPassword(""); setCode(""); setMsg("Two-factor authentication disabled.");
    await refreshUser();
  });

  return (
    <div className="border-b border-gray-200 pb-6">
      <h2 className="mt-4 text-lg font-bold text-gray-900">
        Two-factor authentication
        {user.twoFactorEnabled && <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">on</span>}
      </h2>

      {recovery && (
        <>
          <div className={ui.ok}>2FA enabled. Save these recovery codes now – they are shown only once.</div>
          <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm text-gray-800">
            {recovery.map((c) => <span key={c}>{c}</span>)}
          </div>
        </>
      )}

      {!user.twoFactorEnabled && !setup && !recovery && (
        <>
          <p className={ui.muted}>Protect your account with an authenticator app (Google Authenticator, Authy, 1Password…).</p>
          <button className={ui.primary} onClick={start}>Enable 2FA</button>
        </>
      )}

      {setup && (
        <>
          <p className={ui.muted}>Scan this QR code with your authenticator app, then enter the 6-digit code.</p>
          <img className="mx-auto my-3 rounded-lg bg-white p-2" src={setup.qrCodeDataUrl} alt="2FA QR code" width="200" height="200" />
          <p className={ui.muted}>Can’t scan? Enter this key manually: <code className="break-all">{setup.secret}</code></p>
          <input className={`${ui.input} mt-3`} value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" inputMode="numeric" maxLength={6} />
          <button className={ui.primary} onClick={enable}>Confirm &amp; enable</button>
        </>
      )}

      {user.twoFactorEnabled && !recovery && (
        <>
          <p className={ui.muted}>To turn 2FA off, confirm your password and a current code (or a recovery code).</p>
          <input className={`${ui.input} mt-3`} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" />
          <input className={`${ui.input} mt-3`} value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456 or recovery code" />
          <button className={ui.danger} onClick={disable}>Disable 2FA</button>
        </>
      )}

      {msg && <div className={ui.ok}>{msg}</div>}
      {error && <div className={ui.error}>{error}</div>}
    </div>
  );
}

export default function Account() {
  const { user, auth } = useAuth();
  const navigate = useNavigate();

  async function logoutAll() {
    localStorage.removeItem("cattleeye_last_prediction");
    await auth.logoutAll();
    navigate("/login");
  }

  return (
    <AuthShell title="My account" subtitle={`${user.name} · ${user.email}`} wide>
      <ChangePassword />
      <TwoFactor />
      <div>
        <h2 className="mt-4 text-lg font-bold text-gray-900">Sessions</h2>
        <p className={ui.muted}>Sign out of every browser and device, including this one.</p>
        <button className={ui.danger} onClick={logoutAll}>Log out everywhere</button>
      </div>
    </AuthShell>
  );
}
