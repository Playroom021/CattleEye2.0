# 3. API reference

Base URL: `{host}{AUTH_BASE_PATH}` → default `http://localhost:5000/api/auth`
All bodies are JSON. All responses look like:

```json
{ "status": "success", ... }                         // OK
{ "status": "error", "code": "SOME_CODE", "message": "Human readable", "details": [...] }
```

Unknown fields in a request body are **rejected** (HTTP 400). Don't send extras such as `confirmPassword`.

**Password rules:** 12–128 characters, must contain letters and numbers, not a very common password.

## Endpoint overview

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/register` | – | Create account |
| POST | `/verify-email` | – | Confirm e-mail with token |
| POST | `/resend-verification` | – | Send a new verification mail |
| POST | `/login` | – | Log in → access token + refresh cookie |
| POST | `/refresh` | cookie + header | New access token, rotates cookie |
| POST | `/logout` | cookie + header | End this session |
| POST | `/logout-all` | Bearer | End all sessions on all devices |
| POST | `/forgot-password` | – | Send reset link |
| POST | `/reset-password` | – | Set new password with token |
| POST | `/change-password` | Bearer | Change password (keeps this device logged in) |
| GET | `/me` | Bearer | Current user |
| POST | `/2fa/setup` | Bearer | Start 2FA (QR code) |
| POST | `/2fa/enable` | Bearer | Confirm code, get recovery codes |
| POST | `/2fa/disable` | Bearer | Turn 2FA off |
| GET | `/health` (server root) | – | Liveness check |

"Bearer" = header `Authorization: Bearer <accessToken>`.
"cookie + header" = browser sends the `refresh_token` cookie **and** the header `X-Requested-With: XMLHttpRequest` (CSRF guard).

---

### POST `/register`
```json
{ "name": "Gy", "email": "gy@example.com", "password": "CorrectHorse42Battery" }
```
→ `202` always (even if the e-mail already exists – prevents enumeration):
```json
{ "status": "success", "message": "If the email can be registered, a verification message has been sent." }
```

### POST `/verify-email`
`{ "token": "<from e-mail link>" }` → `200` or `400 INVALID_TOKEN` (valid 24 h).

### POST `/login`
```json
{ "email": "gy@example.com", "password": "...", "code": "123456" }   // code only if 2FA is on
```
→ `200`
```json
{ "status": "success", "accessToken": "eyJ...", "accessTokenExpiresAt": 1767500000000,
  "user": { "id": "...", "name": "Gy", "email": "gy@example.com", "role": "user",
            "isEmailVerified": true, "twoFactorEnabled": false } }
```
plus `Set-Cookie: refresh_token=...; HttpOnly; Path=/api/auth; SameSite=Lax`.

If 2FA is enabled and `code` is missing → `200 { "status":"success", "twoFactorRequired": true }`.

Errors: `401 INVALID_CREDENTIALS` (wrong password, unknown e-mail, locked account – deliberately identical), `403 EMAIL_NOT_VERIFIED`, `429 RATE_LIMITED`.

### POST `/refresh`
No body. Needs the cookie and `X-Requested-With: XMLHttpRequest`. → same response shape as login + a **new** cookie.
Errors: `401 NO_SESSION | INVALID_SESSION | SESSION_EXPIRED`, `403 CSRF_HEADER_MISSING | ORIGIN_NOT_ALLOWED`.

### POST `/logout`
No body. → `200`, cookie cleared, session revoked. Always succeeds.

### POST `/logout-all`  (Bearer)
Invalidates all access tokens (instantly) and all refresh tokens of the user.

### POST `/forgot-password`
`{ "email": "..." }` → always `200`. The e-mail contains `{origin}/reset-password?token=...` (valid 30 min).

### POST `/reset-password`
`{ "token": "...", "password": "NewStrongPassword123" }` → `200`. All sessions are revoked, lock is cleared; the user logs in again.

### POST `/change-password`  (Bearer)
`{ "currentPassword": "...", "newPassword": "..." }` → login-style response: all *other* sessions are logged out, this device receives fresh tokens.
Errors: `401 INVALID_CREDENTIALS`, `400 PASSWORD_REUSE`.

### GET `/me`  (Bearer)
`{ "status":"success", "user": { ... } }`

### POST `/2fa/setup`  (Bearer)
→ `{ "secret": "BASE32", "otpauthUrl": "otpauth://...", "qrCodeDataUrl": "data:image/png;base64,..." }`

### POST `/2fa/enable`  (Bearer)
`{ "code": "123456" }` → `{ "recoveryCodes": ["a1b2c3-d4e5f6", ... 8 codes] }` (displayed once).

### POST `/2fa/disable`  (Bearer)
`{ "password": "...", "code": "123456 or recovery code" }` → `200`.

---

## Error code cheat-sheet

| HTTP | `code` | Meaning |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Body failed validation – see `details[]` (`field`, `message`) |
| 400 | `MALFORMED_JSON` | Body is not valid JSON |
| 400 | `INVALID_TOKEN` | E-mail/reset token wrong or expired |
| 401 | `TOKEN_MISSING` / `TOKEN_INVALID` | No/expired/revoked access token → call `/refresh` |
| 401 | `INVALID_CREDENTIALS` | Login failed |
| 401 | `NO_SESSION` / `INVALID_SESSION` / `SESSION_EXPIRED` | Refresh failed → show login page |
| 403 | `EMAIL_NOT_VERIFIED` | Verify e-mail first |
| 403 | `FORBIDDEN` | Role not allowed |
| 403 | `CSRF_HEADER_MISSING` / `ORIGIN_NOT_ALLOWED` | Cookie route called incorrectly / from unknown site |
| 429 | `RATE_LIMITED` | Too many requests |
| 500 | `INTERNAL_ERROR` | Bug on the server (details only in server logs) |

## Handling tokens on the client (summary)
1. After login keep `accessToken` **in a JS variable** (not `localStorage`).
2. Send it as `Authorization: Bearer` on every API call.
3. On `401 TOKEN_INVALID` call `/refresh` once and retry. If refresh fails → show login.
4. On page load call `/refresh` to restore the session.
`examples/frontend/auth-client.js` does all four for you.
