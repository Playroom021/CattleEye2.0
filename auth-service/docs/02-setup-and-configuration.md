# 2. Setup and configuration

## 2.1 Requirements

* **Node.js 18 or newer** (`node -v`)
* **MongoDB** – either local (MongoDB Community) or a free cloud database on **MongoDB Atlas**
* (Production) An SMTP provider for e-mail: Brevo, SendGrid, Mailgun, Amazon SES, Gmail app-password ...

## 2.2 Install and run

```bash
cd secure-auth-service
npm install
cp .env.example .env        # Windows CMD: copy .env.example .env
npm run secrets             # prints JWT_ACCESS_SECRET and TOTP_ENC_KEY – paste both into .env
npm run dev                 # auto-restart while developing   (npm start for production)
```

You should see:

```
✔ MongoDB connected
✔ Auth service running on port 5000 (development)
```

> If the server exits with "Invalid environment configuration", read the list it prints – it tells you exactly which variable is wrong.

### MongoDB Atlas (cloud) in short
1. Create a free cluster → *Database Access*: create a user/password.
2. *Network Access*: allow your server's IP (for testing `0.0.0.0/0`, then tighten).
3. *Connect → Drivers*: copy the URL into `MONGODB_URI`, e.g. `mongodb+srv://USER:PASS@cluster0.xxxxx.mongodb.net/secure_auth`.

## 2.3 Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `NODE_ENV` | development | `production` turns on Secure cookies and requires SMTP |
| `PORT` | 5000 | HTTP port |
| `MONGODB_URI` | – | Mongo connection string (**required**) |
| `AUTH_BASE_PATH` | `/api/auth` | Where routes are mounted; also the cookie path |
| `JWT_ACCESS_SECRET` | – | ≥ 32 random chars signing the access tokens (**required**) |
| `TOTP_ENC_KEY` | – | 64 hex chars; encrypts 2FA secrets in the DB (**required**). *Changing it later breaks existing 2FA setups* |
| `JWT_ISSUER` / `JWT_AUDIENCE` | defaults | Tokens are only accepted when these match. Use different values per project if you run several |
| `ACCESS_TOKEN_TTL` | 15m | Access token lifetime (`10m`, `1h` ...) |
| `REFRESH_TOKEN_TTL_DAYS` | 7 | Idle lifetime of a refresh token (each refresh extends it) |
| `SESSION_MAX_DAYS` | 30 | Absolute lifetime – user must log in again after this |
| `ALLOWED_ORIGINS` | – | Comma-separated exact origins allowed to call the API (**required**) |
| `CLIENT_URL` | – | Default website URL used for links in e-mails |
| `COOKIE_SAMESITE` | lax | `lax` same-site setups, `none` cross-site (HTTPS only), `strict` maximum |
| `COOKIE_DOMAIN` | (empty) | Set `.example.com` to share the cookie between sub-domains |
| `TRUST_PROXY` | 0 | Number of proxies in front (Render/Railway/Nginx = 1). Needed for correct IPs in rate limiting |
| `MAX_LOGIN_ATTEMPTS` | 5 | Failed attempts before the account locks |
| `LOCK_MINUTES` | 15 | Lock duration |
| `REQUIRE_EMAIL_VERIFICATION` | true | If true, users must verify e-mail before login |
| `APP_NAME`, `MAIL_FROM` | – | Used in e-mails and in the authenticator app label |
| `SMTP_HOST/PORT/SECURE/USER/PASS` | – | Mail server. Empty in dev = e-mails printed to console |

## 2.4 Try every feature with curl

Use `-c jar.txt -b jar.txt` so curl stores the refresh cookie like a browser. The header `X-Requested-With` is required on `/refresh` and `/logout`.

```bash
BASE=http://localhost:5000/api/auth

# 1. Register  (check the server console for the verification link/token)
curl -X POST $BASE/register -H "Content-Type: application/json" \
  -d '{"name":"Gy","email":"gy@example.com","password":"CorrectHorse42Battery"}'

# 2. Verify e-mail (paste the token from the console)
curl -X POST $BASE/verify-email -H "Content-Type: application/json" -d '{"token":"PASTE_TOKEN"}'

# 3. Login (stores refresh cookie in jar.txt)
curl -c jar.txt -X POST $BASE/login -H "Content-Type: application/json" \
  -d '{"email":"gy@example.com","password":"CorrectHorse42Battery"}'

# 4. Call a protected route with the accessToken from step 3
curl http://localhost:5000/api/example/protected -H "Authorization: Bearer PASTE_ACCESS_TOKEN"

# 5. Refresh (rotates the cookie, returns a new access token)
curl -b jar.txt -c jar.txt -X POST $BASE/refresh -H "X-Requested-With: XMLHttpRequest"

# 6. Logout
curl -b jar.txt -c jar.txt -X POST $BASE/logout -H "X-Requested-With: XMLHttpRequest"
```

To test **lockout**: log in with a wrong password 5 times – the 6th attempt is refused even with the right password for 15 minutes.

## 2.5 Create an admin

Register and verify a normal account first, then:

```bash
npm run create-admin -- gy@example.com
```

The user must log in again to receive the new role. There is intentionally **no API** to become admin.

## 2.6 Enable two-factor authentication

1. `POST /2fa/setup` (logged in) → returns `qrCodeDataUrl` – show it as an `<img src>`; the user scans it with Google Authenticator/Authy.
2. `POST /2fa/enable {"code":"123456"}` → returns 8 **recovery codes** (shown once – tell the user to save them).
3. From now on `/login` answers `{"twoFactorRequired": true}` until the request also contains `"code"` (6-digit app code **or** a recovery code).
