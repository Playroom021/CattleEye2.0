# 7. Customise and extend

## 7.1 Quick changes (no code)
| Want | Change in `.env` |
|---|---|
| Shorter/longer access token | `ACCESS_TOKEN_TTL=5m` / `30m` |
| "Remember me" length | `REFRESH_TOKEN_TTL_DAYS`, `SESSION_MAX_DAYS` |
| Stricter lockout | `MAX_LOGIN_ATTEMPTS=3`, `LOCK_MINUTES=30` |
| Allow login without e-mail verification | `REQUIRE_EMAIL_VERIFICATION=false` |
| New website | add to `ALLOWED_ORIGINS` |

## 7.2 Change the password policy
Edit `src/validators/auth.schemas.js`:
```js
const password = z.string().min(14).max(128)
  .refine(p => /[A-Z]/.test(p), 'Needs an uppercase letter')
  .refine(p => /[^A-Za-z0-9]/.test(p), 'Needs a symbol');
```
(NIST advises length over complexity – long passphrases are better than forced symbols.)

**Check against leaked passwords (HaveIBeenPwned, k-anonymity):** hash the password with SHA-1, send only the first 5 hex chars to `https://api.pwnedpasswords.com/range/XXXXX`, and reject when the returned suffix list contains the rest. Add this as an async check in `auth.service.js` (`register`, `resetPassword`, `changePassword`).

## 7.3 Add a field to users (e.g. phone, avatar)
1. `models/User.js`: add the field.
2. `validators/auth.schemas.js`: add it to `registerSchema` (schemas are `.strict()`, so unknown fields are refused until you list them).
3. `auth.service.js`: pass it in `User.create({...})` and add it to `publicUser()` if the client should see it.

## 7.4 Add roles / permissions
* Add the role to the `enum` in `models/User.js` (`'editor'`, `'moderator'` ...).
* Protect routes: `requireRole('admin', 'editor')`.
* For fine-grained permissions add `permissions: [String]` to the user and a middleware `requirePermission('post:delete')` that checks `req.user` (load it in `authenticate`).
* Change a user's role: update the DB and increment `tokenVersion` (like `scripts/create-admin.js`).

## 7.5 Add an "Active devices" screen
The `refreshtokens` collection already stores `family`, `ip`, `userAgent`, `createdAt`.
```js
// service
async function listSessions(userId) {
  return RefreshToken.aggregate([
    { $match: { user: new mongoose.Types.ObjectId(userId), revokedAt: null, familyExpiresAt: { $gt: new Date() } } },
    { $group: { _id: '$family', ip: { $last: '$ip' }, userAgent: { $last: '$userAgent' }, lastUsed: { $max: '$createdAt' } } },
  ]);
}
async function revokeSession(userId, family) {
  await RefreshToken.updateMany({ user: userId, family, revokedAt: null }, { revokedAt: new Date(), revokedReason: 'logout' });
}
```
Expose as `GET /sessions` and `DELETE /sessions/:family` behind `authenticate` (`req.user.sessionId` marks the current device).

## 7.6 Customise e-mails
Edit `src/utils/mailer.js`. Keep links pointing to `${clientUrl}/verify-email?token=` and `/reset-password?token=` (or change the paths and the pages on your sites).

## 7.7 Add CAPTCHA to login
Use Cloudflare Turnstile or hCaptcha: the frontend sends `captchaToken` in the login body; add a middleware before `c.login` that verifies it with the provider's API (server-side secret) and add the field to `loginSchema`.

## 7.8 Social login (Google/GitHub)
Add `passport` (`passport-google-oauth20`) routes under `/auth/google`; on callback find-or-create the user by e-mail (mark `isEmailVerified: true`) and then call `issueSession(user, ctx)` + `setRefreshCookie` exactly like `login` does. Add `provider` and `providerId` fields to the User model.

## 7.9 Switch to RS256 (many services verifying tokens)
1. Generate keys: `openssl genrsa -out private.pem 2048 && openssl rsa -in private.pem -pubout -out public.pem`.
2. `utils/tokens.js`: sign with the private key and `algorithm: 'RS256'`; verify with the public key and `algorithms: ['RS256']`.
3. Other services get only `public.pem` – they can verify but never create tokens.
4. Load the keys from env/secret store (not from Git).

## 7.10 Use a SQL database (MySQL/PostgreSQL) instead of MongoDB
All database access is in `services/auth.service.js` and `middleware/auth.js` through the two models. Re-implement `User` and `RefreshToken` with Prisma/Sequelize/TypeORM, keeping the same fields, and replace the Mongo-specific calls (`findOne`, `updateMany`, `$inc`) with their equivalents. Remember: `UNIQUE(email)`, `UNIQUE(tokenHash)`, and a scheduled job to delete expired refresh tokens.

## 7.11 Logging and auditing
Add an `AuditLog` model and write entries (`login_success`, `login_failed`, `password_changed`, `2fa_enabled`, `reuse_detected`) from `auth.service.js`. Alert on repeated `reuse_detected`.

## 7.12 Testing ideas
* Use `jest` + `supertest` + `mongodb-memory-server`; call `createApp()` from `src/app.js` directly.
* Must-have tests: register → verify → login; wrong password ×5 locks; refresh rotation; reusing an old refresh token revokes the family; `requireRole` blocks normal users; password change invalidates old access token.
