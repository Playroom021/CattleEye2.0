import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../utils';

export default function Login() {
  const { auth } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '', code: '' });
  const [needCode, setNeedCode] = useState(false);
  const [unverified, setUnverified] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError(''); setInfo(''); setUnverified(false);
    try {
      const res = await auth.login(form.email, form.password, needCode ? form.code : undefined);
      if (res.twoFactorRequired) {
        setNeedCode(true);
        setInfo('Enter the 6-digit code from your authenticator app (or a recovery code).');
      } else {
        nav(location.state?.from?.pathname || '/dashboard', { replace: true });
      }
    } catch (err) {
      setError(errorMessage(err));
      if (err.code === 'EMAIL_NOT_VERIFIED') setUnverified(true);
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    try {
      const res = await auth.resendVerification(form.email);
      setInfo(res.message); setError(''); setUnverified(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>Login</h2>
      <label>Email</label>
      <input type="email" value={form.email} onChange={set('email')} required autoComplete="email" />
      <label>Password</label>
      <input type="password" value={form.password} onChange={set('password')} required autoComplete="current-password" />
      {needCode && (
        <>
          <label>Authentication code</label>
          <input value={form.code} onChange={set('code')} required autoFocus autoComplete="one-time-code" placeholder="123456 or recovery code" />
        </>
      )}
      {info && <div className="msg-ok">{info}</div>}
      {error && <div className="msg-error">{error}</div>}
      {unverified && <button type="button" className="secondary" onClick={resend}>Resend verification email</button>}
      <div><button disabled={busy}>{busy ? 'Signing in…' : needCode ? 'Verify & login' : 'Login'}</button></div>
      <p className="muted"><Link to="/forgot-password">Forgot password?</Link> · <Link to="/register">Create account</Link></p>
    </form>
  );
}
