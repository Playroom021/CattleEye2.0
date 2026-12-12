# 6. Deployment (step by step)

## 6.0 Before you deploy – prepare production values

```bash
npm run secrets            # generate NEW production secrets (never reuse dev ones)
```

Production `.env` / dashboard variables:

```env
NODE_ENV=production
PORT=5000
MONGODB_URI=mongodb+srv://USER:PASS@cluster0.xxxxx.mongodb.net/secure_auth
JWT_ACCESS_SECRET=<generated>
TOTP_ENC_KEY=<generated>
ALLOWED_ORIGINS=https://www.mysite.com
CLIENT_URL=https://www.mysite.com
COOKIE_SAMESITE=lax            # none only for cross-site setups
COOKIE_DOMAIN=                 # .mysite.com if sharing between sub-domains
TRUST_PROXY=1
REQUIRE_EMAIL_VERIFICATION=true
APP_NAME=MySite
MAIL_FROM="MySite <no-reply@mysite.com>"
SMTP_HOST=smtp.yourprovider.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=...
SMTP_PASS=...
```

---

## Option 1 – Render / Railway / similar PaaS (easiest)

1. Push the project to a **private** GitHub repo (`.env` is git-ignored).
2. Create a **MongoDB Atlas** cluster; in *Network Access* allow the platform's outbound IPs (or `0.0.0.0/0` while testing) and copy the connection string.
3. On **Render**: *New → Web Service* → pick the repo.
   * Build command: `npm install`
   * Start command: `npm start`
   * Add all environment variables from 6.0 (use `TRUST_PROXY=1`).
4. Deploy. Open `https://<your-service>.onrender.com/health` → `{"status":"ok"}`.
5. Add a custom domain such as `api.mysite.com` (CNAME) – HTTPS certificate is automatic. Using a sub-domain of your website keeps the cookie first-party.
6. Put the final website origin(s) in `ALLOWED_ORIGINS`, redeploy.
7. Point your frontend's `baseUrl` to `https://api.mysite.com/api/auth`.

Railway is the same: *New Project → Deploy from GitHub*, add variables, generate a domain.

> Free tiers may sleep when idle – the first request after a pause is slow.

---

## Option 2 – VPS (Ubuntu) with PM2 + Nginx + HTTPS

```bash
# 1. Server setup
sudo apt update && sudo apt install -y nginx git
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt install -y nodejs
sudo npm i -g pm2

# 2. Get the code
git clone <your-repo> /var/www/auth && cd /var/www/auth
npm install --omit=dev
nano .env                      # paste production values (6.0)
chmod 600 .env

# 3. Run with PM2 (auto-restart + start on boot)
pm2 start server.js --name auth-service
pm2 save && pm2 startup        # run the command it prints
```

**Nginx** (`/etc/nginx/sites-available/auth`):

```nginx
server {
  server_name api.mysite.com;
  location / {
    proxy_pass http://127.0.0.1:5000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```
```bash
sudo ln -s /etc/nginx/sites-available/auth /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d api.mysite.com      # free HTTPS, auto-renews
sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable
```
Keep port 5000 closed to the internet (only Nginx talks to it). Set `TRUST_PROXY=1`.

Updating: `git pull && npm install --omit=dev && pm2 restart auth-service`.

---

## Option 3 – Docker

```bash
docker build -t secure-auth-service .
docker run -d --name auth -p 5000:5000 --env-file .env --restart unless-stopped secure-auth-service
```
Put a reverse proxy (Nginx/Caddy/Traefik) with HTTPS in front.

`docker-compose.yml` example with local MongoDB:
```yaml
services:
  mongo:
    image: mongo:7
    volumes: [mongo-data:/data/db]
  auth:
    build: .
    env_file: .env          # set MONGODB_URI=mongodb://mongo:27017/secure_auth
    ports: ["5000:5000"]
    depends_on: [mongo]
volumes:
  mongo-data:
```

---

## 6.4 Production checklist

- [ ] HTTPS on the API domain; website also HTTPS
- [ ] `NODE_ENV=production`
- [ ] New random `JWT_ACCESS_SECRET` and `TOTP_ENC_KEY`, stored only in the host's secret store
- [ ] `ALLOWED_ORIGINS` lists only real production websites (no `localhost`)
- [ ] `TRUST_PROXY` matches the number of proxies (otherwise all users share one IP in rate limits)
- [ ] SMTP works – register a test user end-to-end and reset a password
- [ ] MongoDB: strong password, IP allow-list, backups on
- [ ] `/health` monitored (UptimeRobot etc.)
- [ ] `npm audit` clean or reviewed
- [ ] Admin created with `npm run create-admin`
- [ ] Cookie check in browser: `HttpOnly`, `Secure`, correct `SameSite`

## 6.5 Scaling to several instances

* **Rate limits:** the default memory store is per process. Install a shared store:
  ```bash
  npm i rate-limit-redis redis
  ```
  ```js
  // src/middleware/rateLimiters.js – add to each limiter
  const { RedisStore } = require('rate-limit-redis');
  const { createClient } = require('redis');
  const redis = createClient({ url: process.env.REDIS_URL }); redis.connect();
  // make(...) -> rateLimit({ ..., store: new RedisStore({ sendCommand: (...a) => redis.sendCommand(a) }) })
  ```
* Everything else is stateless or in MongoDB, so you can simply run more instances behind a load balancer.
* Create MongoDB indexes once in production (Mongoose does it on start by default).
