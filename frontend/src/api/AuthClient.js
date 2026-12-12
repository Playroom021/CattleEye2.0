// Talks to the auth backend. The short-lived access token lives in MEMORY only;
// the long-lived refresh token is an httpOnly cookie the browser manages for us.
export class AuthClient {
  constructor({ baseUrl, onAuthChange } = {}) {
    if (!baseUrl) throw new Error('baseUrl is required');
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.accessToken = null;
    this.user = null;
    this._refreshing = null; // single-flight refresh
    this._onAuthChange = onAuthChange || (() => {});
  }

  async _call(path, { method = 'POST', body, token } = {}) {
    const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(this.baseUrl + path, {
      method,
      headers,
      credentials: 'include', // send/receive the refresh cookie
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await res.json(); } catch { /* empty body */ }
    if (!res.ok) {
      const err = new Error(data?.message || `Request failed (${res.status})`);
      err.status = res.status;
      err.code = data?.code;
      err.details = data?.details;
      throw err;
    }
    return data;
  }

  // Lets React (AuthContext) subscribe to login/logout changes.
  setOnAuthChange(fn) { this._onAuthChange = fn || (() => {}); }

  // Forget the session locally (used when a refresh fails).
  clear() { this._setSession(null); }

  _setSession(data) {
    this.accessToken = data?.accessToken || null;
    this.user = data?.user || null;
    this._onAuthChange(this.user);
  }

  register({ name, email, password }) { return this._call('/register', { body: { name, email, password } }); }

  async login(email, password, code) {
    const data = await this._call('/login', { body: { email, password, ...(code && { code }) } });
    if (data.twoFactorRequired) return data;
    this._setSession(data);
    return data;
  }

  async init() {
    try { await this.refresh(); } catch { this._setSession(null); }
    return this.user;
  }

  refresh() {
    if (!this._refreshing) {
      this._refreshing = this._call('/refresh')
        .then((d) => { this._setSession(d); return d; })
        .finally(() => { this._refreshing = null; });
    }
    return this._refreshing;
  }

  async logout() { try { await this._call('/logout'); } finally { this._setSession(null); } }
  async logoutAll() { try { await this._call('/logout-all', { token: this.accessToken }); } finally { this._setSession(null); } }

  me() { return this._call('/me', { method: 'GET', token: this.accessToken }); }
  resendVerification(email) { return this._call('/resend-verification', { body: { email } }); }
  verifyEmail(token) { return this._call('/verify-email', { body: { token } }); }
  forgotPassword(email) { return this._call('/forgot-password', { body: { email } }); }
  resetPassword(token, password) { return this._call('/reset-password', { body: { token, password } }); }
  changePassword(currentPassword, newPassword) {
    return this._call('/change-password', { body: { currentPassword, newPassword }, token: this.accessToken })
      .then((d) => { this._setSession(d); return d; });
  }
  setup2FA() { return this._call('/2fa/setup', { token: this.accessToken }); }
  enable2FA(code) { return this._call('/2fa/enable', { body: { code }, token: this.accessToken }); }
  disable2FA(password, code) { return this._call('/2fa/disable', { body: { password, code }, token: this.accessToken }); }

  // fetch() for protected endpoints: adds the token, refreshes once on 401 and retries.
  async authFetch(url, init = {}) {
    const send = () => fetch(url, {
      ...init,
      credentials: 'include',
      headers: { ...(init.headers || {}), Authorization: `Bearer ${this.accessToken}` },
    });
    let res = await send();
    if (res.status === 401) {
      try { await this.refresh(); } catch { return res; }
      res = await send();
    }
    return res;
  }
}
