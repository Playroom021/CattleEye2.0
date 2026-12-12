# 🔐 Secure Auth Service

A **reusable, high-security login backend** for Node.js (Express + MongoDB).
Deploy it once and use it from **any website or app** – or copy it into an existing project.

## What you get

| Area | Features |
|---|---|
| Accounts | Register, e-mail verification, login, logout, logout from all devices |
| Sessions | 15-min access token (JWT) + rotating refresh token in an `httpOnly` cookie, reuse (theft) detection, absolute session limit |
| Passwords | Argon2id hashing, 12+ char policy, forgot/reset password, change password |
| Attack defence | Rate limiting, account lockout, timing-safe login, no account enumeration, NoSQL-injection and CSRF protection, strict input validation, Helmet headers, CORS allow-list |
| Extra security | Two-factor authentication (TOTP apps like Google Authenticator) with recovery codes, encrypted secrets at rest |
| Authorisation | Roles (`user`, `admin`) + `authenticate` / `requireRole` middleware |
| Reusability | Multi-website CORS allow-list, drop-in frontend client, token verification for other backends, embed mode |

## Quick start (5 minutes)

```bash
npm install
cp .env.example .env          # Windows: copy .env.example .env
npm run secrets               # paste the two printed values into .env
# make sure MongoDB is running (local) or put your Atlas URL into MONGODB_URI
npm run dev
```

Test it:

```bash
curl http://localhost:5000/health
curl -X POST http://localhost:5000/api/auth/register -H "Content-Type: application/json" \
  -d '{"name":"Test","email":"test@example.com","password":"CorrectHorse42Battery"}'
# In development the verification e-mail is PRINTED IN THE SERVER CONSOLE – copy the token from the link.
```

Full walkthrough: [`docs/02-setup-and-configuration.md`](docs/02-setup-and-configuration.md)

## 📚 Documentation (read in this order)

| # | File | What you learn |
|---|---|---|
| 1 | [`docs/01-architecture.md`](docs/01-architecture.md) | How the whole system works, token design, flows, database models |
| 2 | [`docs/02-setup-and-configuration.md`](docs/02-setup-and-configuration.md) | Install, every `.env` variable, testing with curl, creating an admin |
| 3 | [`docs/03-api-reference.md`](docs/03-api-reference.md) | Every endpoint with request/response examples and error codes |
| 4 | [`docs/04-security-explained.md`](docs/04-security-explained.md) | Each protection, the attack it stops, and where it lives in the code |
| 5 | [`docs/05-use-with-any-website.md`](docs/05-use-with-any-website.md) | **How to apply and reuse it** on any site (HTML, React, other backends) |
| 6 | [`docs/06-deployment.md`](docs/06-deployment.md) | Step-by-step deployment (Render, VPS + Nginx, Docker) and production checklist |
| 7 | [`docs/07-customize-and-extend.md`](docs/07-customize-and-extend.md) | Change rules, add fields/roles, social login, switch database |
| 8 | [`docs/08-troubleshooting-faq.md`](docs/08-troubleshooting-faq.md) | Common errors and fixes |

## Project structure

```
secure-auth-service/
├── server.js                  # starts DB + HTTP server
├── .env.example               # all configuration (copy to .env)
├── Dockerfile
├── scripts/
│   ├── generate-secrets.js    # npm run secrets
│   └── create-admin.js        # npm run create-admin -- you@mail.com
├── src/
│   ├── app.js                 # Express setup + security middleware
│   ├── config/                # env validation, database connection
│   ├── models/                # User, RefreshToken
│   ├── routes/                # auth.routes.js (+ example protected routes)
│   ├── controllers/           # HTTP layer (cookies, status codes)
│   ├── services/              # ALL auth business logic (auth.service.js)
│   ├── middleware/            # authenticate, requireRole, validate, rate limits, CSRF guard, errors
│   ├── validators/            # zod schemas (input rules, password policy)
│   └── utils/                 # crypto, tokens, mailer, AppError
├── examples/
│   ├── frontend/              # auth-client.js, plain HTML demo, React example
│   ├── verify-in-another-backend.js
│   └── embed-in-existing-express-app.js
└── docs/                      # this documentation
```

## Use it on your website in 60 seconds

1. Deploy this service (or run it locally) and add your website to `ALLOWED_ORIGINS`.
2. Copy `examples/frontend/auth-client.js` into your website.
3. Use it:

```js
import { AuthClient } from './auth-client.js';
const auth = new AuthClient({ baseUrl: 'https://api.yoursite.com/api/auth' });

await auth.init();                                   // restore session on page load
await auth.login('user@mail.com', 'MyPassword123!'); // log in
const res = await auth.authFetch('https://api.yoursite.com/api/example/protected');
await auth.logout();
```

More: [`docs/05-use-with-any-website.md`](docs/05-use-with-any-website.md)
