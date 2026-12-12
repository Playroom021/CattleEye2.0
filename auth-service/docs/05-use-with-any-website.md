# 5. Using it with any website (apply & reuse)

There are **three ways** to reuse this system. Pick one:

| Mode | When to use | Effort |
|---|---|---|
| **A. Central auth server** (recommended) | One login for several sites/apps, or a frontend-only site (HTML/React/Vue) | Deploy once, add each site's URL |
| **B. Embedded in your Express app** | One project, one server | Copy `src/`, mount the router |
| **C. Verify-only in other backends** | Your other APIs must trust users logged in via A | 20 lines of code |

---

## Mode A – Central auth server

### Step 1 – Deploy it
Follow `docs/06-deployment.md` (or run locally with `npm run dev`). Example public URL: `https://api.example.com`.

### Step 2 – Allow your website
Add each website's **exact origin** (scheme + host + port, no path, no trailing slash) to `.env`:

```env
ALLOWED_ORIGINS=https://www.mysite.com,https://shop.mysite.com,http://localhost:3000
CLIENT_URL=https://www.mysite.com
```
Restart the service. Adding a new website later = add its origin and restart. Nothing else changes.

### Step 3 – Choose the cookie mode (important!)

The refresh cookie belongs to the **API's domain**. Browsers only send it when the request is *same-site* or you explicitly allow cross-site.

| Your setup | Example | Set |
|---|---|---|
| Same site, different port (dev) | `localhost:3000` → `localhost:5000` | `COOKIE_SAMESITE=lax` (default) |
| Same registrable domain | `app.example.com` → `api.example.com` | `COOKIE_SAMESITE=lax`, optional `COOKIE_DOMAIN=.example.com` |
| Totally different sites | `mysite.com` → `auth-api.com` | `COOKIE_SAMESITE=none` + HTTPS. ⚠️ Safari/Firefox/Chrome may block third-party cookies |

**Best practice for several different sites:** give each site its own API path/sub-domain that proxies to the auth service, so the cookie is *first-party*:

* `https://api.mysite.com` → CNAME / reverse-proxy to the auth service, or
* Nginx on `mysite.com`: `location /api/auth/ { proxy_pass https://auth-service.internal; }`

### Step 4 – Add the client to the website

**Plain HTML / any framework:** copy `examples/frontend/auth-client.js` into your project.

```html
<script type="module">
  import { AuthClient } from './auth-client.js';

  const auth = new AuthClient({
    baseUrl: 'https://api.example.com/api/auth',
    onAuthChange: (user) => { document.body.dataset.loggedIn = user ? 'yes' : 'no'; },
  });

  await auth.init();                       // 1) on every page load: restores login from cookie

  // 2) register
  await auth.register({ name: 'Gy', email: 'gy@example.com', password: 'CorrectHorse42Battery' });

  // 3) login (handle 2FA)
  const r = await auth.login(email, password);
  if (r.twoFactorRequired) { /* ask for code */ await auth.login(email, password, code); }

  // 4) call your protected API – refresh + retry is automatic
  const res = await auth.authFetch('https://api.example.com/api/example/protected');

  // 5) logout
  await auth.logout();
</script>
```

**Build the pages your site needs** (the backend sends links to them):

| Page on YOUR site | Purpose | Calls |
|---|---|---|
| `/register` | sign-up form | `auth.register()` |
| `/verify-email?token=...` | e-mail link target | read `token` from URL → `auth.verifyEmail(token)` |
| `/login` | login form (+ 2FA code field) | `auth.login()` |
| `/forgot-password` | ask e-mail | `auth.forgotPassword(email)` |
| `/reset-password?token=...` | e-mail link target | `auth.resetPassword(token, newPassword)` |
| `/account/security` | change password, 2FA, logout-all | `changePassword`, `setup2FA`, `enable2FA`, `logoutAll` |

Example for the verify page:
```js
const token = new URLSearchParams(location.search).get('token');
await auth.verifyEmail(token);   // then redirect to /login
```

**React:** use `examples/frontend/react-example.jsx` (`AuthProvider`, `useAuth`, `ProtectedRoute`).

**Next.js / SSR note:** use the client in client components. The refresh cookie is scoped to `/api/auth`, so server components don't see it – protect pages client-side, or call your own API with the access token.

### Step 5 – Protect your own API routes

*If your API is this same server* (add routes in `src/routes/`):
```js
const { authenticate, requireRole } = require('../middleware/auth');
router.get('/orders', authenticate, listOrders);                       // any logged-in user
router.delete('/users/:id', authenticate, requireRole('admin'), del);  // admins only
// inside handlers: req.user.id, req.user.email, req.user.role
```

*If your API is another server* → Mode C below.

### Step 6 – Test in the browser
Open DevTools → Application → Cookies: you should see `refresh_token` (HttpOnly ✔). Network tab: login returns `accessToken`; later calls send `Authorization: Bearer ...`.

---

## Mode B – Embed in an existing Express project

See `examples/embed-in-existing-express-app.js`. Summary:

1. Copy `src/` to e.g. `yourproject/auth/src/` and install the dependencies from `package.json`.
2. Add the variables from `.env.example` to your `.env`.
3. `app.use(env.AUTH_BASE_PATH, require('./auth/src/routes/auth.routes'))` after `express.json()` and `cookieParser()`.
4. Add `cors` (credentials + allow-list), `helmet`, and the error handlers (copy from `src/app.js`).
5. Use `authenticate` / `requireRole` on your routes.

Your site and API now live on one origin, so cookies are always first-party (simplest and most robust).

---

## Mode C – Trust the login in other backends

Other services (shop API, blog API, Python/Java servers...) can verify the **access token** themselves – no call to the auth server needed.

Node/Express: copy `examples/verify-in-another-backend.js`. Requirements:
* same `JWT_ACCESS_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE` values,
* HS256 algorithm.

Token payload: `sub` (user id), `role`, `tv`, `sid`, `iss`, `aud`, `iat`, `exp`.

Limitations: the other service can't see instant revocation (tokenVersion) – tokens live ≤ 15 min. For sensitive actions, call `GET /api/auth/me` with the token, which does the full check.

**Java / Spring (your stack):** verify HS256 JWT with the shared secret using `jjwt` or `spring-security-oauth2-resource-server` (`NimbusJwtDecoder.withSecretKey(...).macAlgorithm(MacAlgorithm.HS256)`), and check `iss`/`aud`.

For many services, switch to RS256 so only the auth server holds the private key (docs/07).

---

## Using it from a mobile app or non-browser client
The cookie flow is designed for browsers. For native apps: send `Cookie: refresh_token=...` manually and store it in the OS secure storage (Keychain/Keystore), plus the header `X-Requested-With: XMLHttpRequest` on `/refresh` and `/logout`. If you want body-based refresh tokens instead, adapt `controllers/auth.controller.js` (return `refreshToken` in JSON and read it from the body).

## Checklist for adding a NEW website
- [ ] Add its origin to `ALLOWED_ORIGINS`, restart
- [ ] Decide cookie mode (same-site vs cross-site)
- [ ] Copy `auth-client.js`; set `baseUrl`
- [ ] Create register / login / verify-email / reset-password pages
- [ ] Call `auth.init()` on app start
- [ ] Use `auth.authFetch` for protected calls
- [ ] Test: login → reload page (still logged in) → logout → reload (logged out)
