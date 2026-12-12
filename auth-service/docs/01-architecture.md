# 1. Architecture – how the system works

## 1.1 The big picture

```
 ┌────────────────────┐        HTTPS (JSON)         ┌──────────────────────────────┐
 │  Any website / app │ ──────────────────────────► │      Auth Service (Node)     │
 │  (HTML, React ...) │ ◄────────────────────────── │  Express + security layers   │
 │                    │   access token (JSON)       │                              │
 │  AuthClient keeps  │   refresh token (cookie)    │  routes → validators →       │
 │  access token in   │                             │  middleware → controllers →  │
 │  MEMORY            │                             │  services → models           │
 └────────────────────┘                             └──────────────┬───────────────┘
                                                                   │ Mongoose
                                                           ┌───────▼────────┐
                                                           │    MongoDB     │
                                                           │ users          │
                                                           │ refreshtokens  │
                                                           └────────────────┘
```

Layers inside `src/` (a request flows top → bottom):

| Layer | Folder | Job |
|---|---|---|
| App setup | `app.js` | Helmet, CORS, rate limit, body limit, sanitising |
| Routes | `routes/` | Maps URL → middleware chain → controller |
| Middleware | `middleware/` | Rate limits, validation, authentication, CSRF guard, errors |
| Controllers | `controllers/` | HTTP details only: read request, set cookies, send JSON |
| Services | `services/auth.service.js` | **All business logic** (hashing, lockout, tokens, 2FA ...) |
| Models | `models/` | MongoDB schemas |
| Utils | `utils/` | Crypto helpers, JWT helpers, mailer, error class |

Keeping logic in the service layer means you can change the HTTP framework or database without rewriting the security rules.

## 1.2 Two kinds of tokens

| | Access token | Refresh token |
|---|---|---|
| Format | JWT (signed, HS256) | Random 64-byte string (opaque) |
| Lifetime | 15 minutes (`ACCESS_TOKEN_TTL`) | 7 days (`REFRESH_TOKEN_TTL_DAYS`), max 30 days per session |
| Stored in browser | JavaScript memory only | `httpOnly` cookie (JS cannot read it) |
| Sent how | `Authorization: Bearer ...` header | Automatically by browser to `/refresh` and `/logout` only |
| Stored on server | Nothing (stateless) – but user's `tokenVersion` is checked | Only the **SHA-256 hash** |
| If stolen | Useful for ≤ 15 min | Detected on reuse; whole session killed |

**Why this split?** If the long-lived token lived in `localStorage`, any XSS bug on your site would leak it. A short-lived token in memory + a long-lived token the page cannot read gives you the best of both.

## 1.3 Login flow

```
Browser                          Auth Service                         MongoDB
  │ POST /login {email,password}     │                                    │
  ├─────────────────────────────────►│ rate-limit → validate (zod)        │
  │                                  │ find user ────────────────────────►│
  │                                  │ Argon2 verify (real OR dummy hash) │
  │                                  │ locked? unverified? wrong? → 401   │
  │                                  │ 2FA on? need code → verify         │
  │                                  │ create refresh token (hash only) ─►│
  │ ◄────────────────────────────────┤ Set-Cookie: refresh_token (httpOnly)
  │   { accessToken, user }          │                                    │
```

## 1.4 Staying logged in – refresh rotation

```
access token expires (15 min)
   │
   ▼ POST /refresh   (browser attaches refresh cookie automatically)
Auth Service:
   1. hash cookie value, look it up
   2. not found / expired            → 401
   3. already revoked (used before)  → REUSE DETECTED → revoke the whole family → 401
   4. otherwise: mark it "rotated", issue a NEW refresh token (same family) + new access token
```

Every refresh token works **once**. If an attacker steals a cookie and uses it, either the attacker or the real user will present an already-used token next – the server then revokes every token in that session (`family`) and both must log in again.

A 10-second grace window avoids false alarms when two browser tabs refresh simultaneously.

## 1.5 Instant revocation

Access tokens are stateless, but each carries `tv` (the user's `tokenVersion`). The `authenticate` middleware loads the user and compares. When the user changes/reset their password or calls *logout-all*, `tokenVersion` is incremented and **every existing access token becomes invalid immediately** – no waiting for the 15 minutes. The trade-off is one small DB lookup per protected request.

The user's **role is read from the database**, not from the token, so demoting an admin takes effect at once.

## 1.6 Database models

**users**

| Field | Purpose |
|---|---|
| `email` (unique), `name`, `role`, `isActive` | Identity & authorisation |
| `passwordHash` (select:false) | Argon2id hash |
| `isEmailVerified`, `emailVerifyTokenHash/Expires` | E-mail verification (only hash of token stored) |
| `passwordResetTokenHash/Expires`, `passwordChangedAt` | Password reset |
| `tokenVersion` | Instant access-token revocation |
| `failedLoginAttempts`, `lockUntil` | Brute-force lockout |
| `twoFactorEnabled`, `twoFactorSecretEnc`, `twoFactorLastStep`, `recoveryCodeHashes` | 2FA (secret encrypted AES-256-GCM, codes hashed) |

**refreshtokens**

| Field | Purpose |
|---|---|
| `user`, `family` | Which user / which login session |
| `tokenHash` (unique) | SHA-256 of the cookie value |
| `expiresAt`, `familyExpiresAt` | Sliding and absolute expiry |
| `revokedAt`, `revokedReason` | rotated, logout, logout_all, password_change, reuse_detected |
| `ip`, `userAgent` | Useful for "active sessions" screens/audits |

A MongoDB TTL index deletes expired token documents automatically.

## 1.7 Why these choices

* **Argon2id** – current OWASP-recommended password hash (memory-hard, resists GPU cracking).
* **zod `.strict()` schemas** – unknown fields rejected (mass-assignment protection) and values must be strings (blocks `{"$ne": null}` style NoSQL injection).
* **Fail-fast config** – the server refuses to start with weak/missing secrets.
* **Generic responses** – login/register/forgot-password never reveal whether an e-mail exists.
