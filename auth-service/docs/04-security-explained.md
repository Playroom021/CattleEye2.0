# 4. Security explained

For each protection: **what attack it stops → where it is implemented**.

## 4.1 Protection map

| Threat | Defence | File |
|---|---|---|
| Stolen database → passwords cracked | Argon2id with per-password salt (OWASP parameters) | `services/auth.service.js` (`HASH_OPTS`) |
| Password guessing / credential stuffing | IP rate limit (failed logins), per-account lockout after 5 fails for 15 min, 12+ char policy | `middleware/rateLimiters.js`, `auth.service.js` (`registerFailure`), `validators/auth.schemas.js` |
| Learning which e-mails are registered (enumeration) | Identical responses for register / forgot-password / failed login; one Argon2 run even for unknown users (equal timing); e-mails sent asynchronously | `auth.service.js` (`login`, `register`, `forgotPassword`) |
| XSS stealing the long-lived token | Refresh token is `httpOnly`; access token only in memory and lives 15 min | `controllers/auth.controller.js`, `examples/frontend/auth-client.js` |
| CSRF (another site making the browser call your API) | `SameSite` cookie + origin allow-list + required custom header on cookie routes; access-token routes use `Authorization` header (not auto-sent) | `middleware/cookieRouteGuard.js` |
| Stolen refresh token | Single-use rotation + family revocation on reuse + absolute session limit; stored only as SHA-256 hash | `auth.service.js` (`refresh`, `issueSession`) |
| Forged / altered JWT | Algorithm pinned to HS256, `iss`/`aud` checked, ≥32-char secret enforced | `utils/tokens.js`, `config/env.js` |
| Old tokens still working after password change | `tokenVersion` check on each request + all refresh tokens revoked | `middleware/auth.js`, `auth.service.js` |
| NoSQL injection (`{"email":{"$ne":null}}`) | Zod requires strings; `express-mongo-sanitize` strips `$`/`.` keys | `validators/`, `app.js` |
| Mass assignment (`{"role":"admin"}` at register) | `.strict()` schemas reject unknown fields; role can only be changed via script | `validators/auth.schemas.js`, `scripts/create-admin.js` |
| Malicious/unknown website calling the API | CORS allow-list from `ALLOWED_ORIGINS` | `app.js` |
| Clickjacking, sniffing, etc. | Helmet security headers, `x-powered-by` removed, `Cache-Control: no-store` on auth routes | `app.js`, `routes/auth.routes.js` |
| Huge payload DoS | 10 kB JSON body limit, global rate limit | `app.js` |
| Stolen password but no phone | TOTP 2FA, codes can't be replayed, secrets encrypted AES-256-GCM, recovery codes hashed | `auth.service.js`, `utils/crypto.js` |
| Leaking internals in errors | Central handler returns generic message for unexpected errors | `middleware/errorHandler.js` |
| Weak production config | Server refuses to start: short secrets, missing SMTP in production, bad origins | `config/env.js` |
| One-time tokens (verify/reset) leaked from DB | Only hashes stored, short expiry, single use | `auth.service.js` |

## 4.2 Why account lockout is generic
When an account is locked the API answers with the same `INVALID_CREDENTIALS` message as for a wrong password. A different message would let an attacker confirm that an account exists. The trade-off: a legitimate user may be confused – show a hint such as "Wrong details, or too many attempts – try again in 15 minutes or reset your password" in your UI.

## 4.3 Cookie security attributes

| Attribute | Value | Why |
|---|---|---|
| `HttpOnly` | on | JavaScript cannot read it |
| `Secure` | on in production | Only sent over HTTPS |
| `SameSite` | `Lax` (default) | Not sent on cross-site requests; `None` only for cross-site deployments |
| `Path` | `/api/auth` | Browser sends it only to auth routes |

## 4.4 What YOU must still do (not covered by code)

1. **HTTPS everywhere** in production (terminate TLS at your host/Nginx).
2. Keep `.env` out of Git; rotate `JWT_ACCESS_SECRET` if it ever leaks (all users must log in again).
3. Use a **real SMTP** provider with SPF/DKIM so reset e-mails arrive.
4. Sanitise/escape user content on **your** pages (XSS prevention in your front-end).
5. Run `npm audit` regularly and update dependencies.
6. Use a **shared rate-limit store (Redis)** when you run more than one server instance.
7. Restrict MongoDB network access and enable backups.
8. Monitor logs for spikes in `429` / `INVALID_CREDENTIALS`.

## 4.5 Known limitations (be honest about these)

* **Login-lockout DoS:** an attacker who knows an e-mail can keep it locked. IP rate limits and the 15-minute window reduce the damage; add CAPTCHA (e.g. Cloudflare Turnstile) on `/login` for stronger protection.
* **Access tokens are valid up to 15 min** if copied – but they're revoked immediately on password change/logout-all because of `tokenVersion`.
* **In-memory rate limiter** is per process. Use Redis in multi-instance deployments.
* **No device/session list UI** yet (data exists in `refreshtokens`; see docs/07 to add it).
* **HS256 shared secret:** every service verifying tokens must hold the secret. For many independent services switch to RS256 (docs/07).
* Compromised user device or malware can still act as that user. 2FA lowers but does not eliminate risk.

## 4.6 OWASP ASVS / Top-10 alignment
A01 Broken access control → `authenticate`, `requireRole`, DB-based roles ·
A02 Cryptographic failures → Argon2id, AES-GCM, hashed tokens ·
A03 Injection → zod + sanitise ·
A04 Insecure design → rotation, lockout, generic errors ·
A05 Misconfiguration → Helmet, env validation ·
A07 Auth failures → 2FA, policy, rate limits ·
A09 Logging → morgan request logs (add alerting for production).
