# 8. Troubleshooting and FAQ

## Start-up problems
| Symptom | Cause / fix |
|---|---|
| `Invalid environment configuration` | A variable is missing/weak – the list printed beneath tells you which. `JWT_ACCESS_SECRET` ≥ 32 chars, `TOTP_ENC_KEY` exactly 64 hex chars |
| `SMTP_HOST is required in production` | Set SMTP variables (or run with `NODE_ENV=development`) |
| `MongooseServerSelectionError` | MongoDB not running / wrong `MONGODB_URI` / Atlas IP not allowed / password with special characters not URL-encoded |
| `npm install` fails on `argon2` | Needs Node 18+; on Windows install "Desktop development with C++" build tools or use the latest Node LTS (pre-built binaries are normally downloaded) |

## Browser problems
| Symptom | Cause / fix |
|---|---|
| CORS error in console | Website origin not in `ALLOWED_ORIGINS` (check `http` vs `https`, `www`, port, trailing slash) – restart after editing |
| Login works but you are logged out after reload | Refresh cookie not saved/sent. Check: `fetch(..., { credentials: 'include' })` (AuthClient does it); cross-site? set `COOKIE_SAMESITE=none` + HTTPS, or better use a sub-domain of your site; cookie `Path` equals `AUTH_BASE_PATH` |
| Cookie visible but `/refresh` returns `403 CSRF_HEADER_MISSING` | Request lacks `X-Requested-With: XMLHttpRequest` (use `AuthClient`) |
| `403 ORIGIN_NOT_ALLOWED` | Browser's Origin not in `ALLOWED_ORIGINS` |
| Cookie rejected with `SameSite=None` | Needs HTTPS (`Secure`). Localhost over http works only with `lax` |
| Works in Chrome, not Safari | Safari blocks third-party cookies – use same-site setup (sub-domain/proxy) |

## API problems
| Symptom | Fix |
|---|---|
| `400 VALIDATION_ERROR` with unknown field | Remove extra properties (e.g. `confirmPassword`) – schemas are strict |
| `401 TOKEN_INVALID` right after password change | Expected: old tokens are revoked. Use the new tokens returned by `/change-password`, or log in again |
| `429` everywhere behind a proxy | Set `TRUST_PROXY=1` so each visitor has their own IP |
| Login says invalid credentials but password is right | Account is locked (wait `LOCK_MINUTES`) or e-mail typed differently; reset password clears the lock |
| `403 EMAIL_NOT_VERIFIED` | Click the link in the e-mail or call `/resend-verification`. In dev the e-mail is printed in the server console |
| 2FA code always wrong | Phone clock off (enable automatic time); a code can only be used once; use a recovery code |
| Lost 2FA device and recovery codes | An admin must reset in DB: set `twoFactorEnabled:false` and unset `twoFactorSecretEnc` for that user (verify identity first) |

## FAQ

**Why not store the JWT in localStorage?** Any XSS bug would let an attacker read it. Memory + httpOnly cookie is safer.

**Can I use it without e-mail?** Yes: `REQUIRE_EMAIL_VERIFICATION=false`. Password reset still needs e-mail, so keep SMTP for that.

**Do I need a different database per website?** No. All sites share the user table (single sign-up for all). If you want separate user bases per site, run a separate instance per site with different `JWT_AUDIENCE` and `MONGODB_URI`.

**Is single sign-on between my sites automatic?** Sites on the same registrable domain (`a.example.com`, `b.example.com`) with `COOKIE_DOMAIN=.example.com` share the refresh cookie, so `auth.init()` logs the user in on both. Totally different domains need a redirect-based SSO flow (OAuth/OIDC) – out of scope here.

**How do I log a user out everywhere?** `POST /logout-all`, or set `tokenVersion += 1` and revoke refresh tokens in the DB.

**How do I ban a user?** Set `isActive: false` – the next request is refused and refresh stops working.

**What happens if the JWT secret leaks?** Anyone could forge access tokens. Replace `JWT_ACCESS_SECRET` and restart: all access tokens die; users silently get new ones through `/refresh`.

**Can I run it serverless (Vercel/Lambda)?** Possible but the in-memory rate limiter and MongoDB connection reuse need adapting. A small always-on server is simpler.
