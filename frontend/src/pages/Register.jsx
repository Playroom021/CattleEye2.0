import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../utils';

export default function Register() {
  const { auth } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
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
      <div className="card">
        <h2>Check your inbox</h2>
        <div className="msg-ok">{done}</div>
        <p className="muted">Click the link in the e-mail to verify your address, then <Link to="/login">log in</Link>.</p>
      </div>
    );
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>Create account</h2>
      <label>Name</label>
      <input value={form.name} onChange={set('name')} required maxLength={80} autoComplete="name" />
      <label>Email</label>
      <input type="email" value={form.email} onChange={set('email')} required autoComplete="email" />
      <label>Password</label>
      <input type="password" value={form.password} onChange={set('password')} required minLength={12} autoComplete="new-password" />
      <p className="muted">At least 12 characters, with letters and numbers.</p>
      {error && <div className="msg-error">{error}</div>}
      <button disabled={busy}>{busy ? 'Creating…' : 'Register'}</button>
      <p className="muted">Already have an account? <Link to="/login">Login</Link></p>
    </form>
  );
}
