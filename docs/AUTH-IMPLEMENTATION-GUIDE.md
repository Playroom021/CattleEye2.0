# CattleEye – Authentication Implementation Guide

**Stack:** React (Vite) on **Vercel** · FastAPI + TensorFlow on **Render** · Auth service (Node.js) on **Render** · **MongoDB** Atlas

This guide adds secure login to your existing *CattleEye2.0* repository: register, e-mail verification, login, "stay logged in", logout, forgot/reset password, optional 2FA — and it makes **`/predict` and `/history` private**, so every user sees only their own predictions.

Everything below is based on the code in your uploaded `CattleEye2_0-main.zip`. The ready-to-copy files are in the `patch/` folder next to this guide.

**Contents**
0. [What I found in your repo](#0-what-i-found-in-your-repo)
1. [The target architecture](#1-the-target-architecture)
2. [What you need before you start](#2-what-you-need-before-you-start)
3. [Phase 1 – MongoDB](#3-phase-1--mongodb)
4. [Phase 2 – Auth service on Render](#4-phase-2--auth-service-on-render)
5. [Phase 3 – FastAPI backend changes](#5-phase-3--fastapi-backend-changes)
6. [Phase 4 – React frontend changes](#6-phase-4--react-frontend-changes)
7. [Phase 5 – Run everything locally](#7-phase-5--run-everything-locally)
8. [Phase 6 – Deploy (Render + Vercel)](#8-phase-6--deploy-render--vercel)
9. [Phase 7 – Verify production](#9-phase-7--verify-production)
10. [Phase 8 – Old prediction data](#10-phase-8--old-prediction-data)
11. [How the security works](#11-how-the-security-works)
12. [Customising it for CattleEye](#12-customising-it-for-cattleeye)
13. [Troubleshooting](#13-troubleshooting)
14. [Maintenance](#14-maintenance)


> **Note for this updated project:** the code changes described in Phases 3 and 4 are **already applied** in this repository
> (`backend/`, `frontend/`). The Node auth service is included as `auth-service/` (called `secure-auth-service` in this guide).
> You only need to configure the environment variables, run it locally (Phase 5) and deploy (Phase 6). The folder `patch/` mentioned below is not needed.


---

## 0. What I found in your repo

| # | Finding | Where | Effect |
|---|---|---|---|
| 1 | `backend/auth.py` is **empty** | `backend/auth.py` | No authentication exists in FastAPI |
| 2 | `/predict` and `/history` are **public**; `/history` returns **everyone's** predictions | `backend/app.py` | Anyone can use the model and read all history |
| 3 | Predictions are saved **without an owner** | `app.py` → `predictions.insert_one` | Can't show "my history" |
| 4 | CORS allows only `https://cattle-eye2-0.vercel.app` (hard-coded) | `app.py` | Local development at `localhost:5173` is blocked |
| 5 | `vercel.json` already forwards `/api/auth/*` to `https://secure-auth-service-fcy9.onrender.com` | `frontend/vercel.json` | The Node auth service appears to be deployed on Render already — **this guide reuses it** (confirm in Phase 2) |
| 6 | Auth files from the starter are half-integrated: `AuthClient.js`, `AuthContext.jsx`, `Login.jsx`, `Register.jsx`, `ProtectedRoute.jsx` exist but are **not routed** | `frontend/src` | Login/Register pages are unreachable |
| 7 | `ProtectedRoute.jsx`, `Login.jsx`, `Register.jsx` import `../context/AuthContext` and `../utils` — **those paths don't exist** (the file is in `../auth/`, `utils.js` is missing) | `frontend/src` | Build would break the moment they're used |
| 8 | Login/Register use CSS classes `card`, `msg-error`… from the starter, but CattleEye uses **Tailwind** | `Login.jsx`, `Register.jsx` | Pages would look unstyled |
| 9 | Two environment names: `VITE_API_BASE` (auth) and `VITE_API_URL` (FastAPI) | `config.js`, `api.js` | Confusing; `.env.example` only lists one |
| 10 | The axios instance sends **no token** | `services/api.js` | Protected routes would always answer 401 |
| 11 | The last prediction is stored in `localStorage` | `Home.jsx` | A second user on the same browser would see the previous user's result |

**All of these are fixed by the patch.** You do not need to rewrite your pages (`Home`, `History`, …) — only small edits to `NavBar.jsx`, `Home.jsx` and `App.jsx`.

---

## 1. The target architecture

```
                         ┌──────────────────────────────────────────────┐
                         │                  Browser                     │
                         │  React app (access token kept in MEMORY)     │
                         └───────┬───────────────────────┬──────────────┘
                                 │                       │
        /api/auth/*  (same domain, cookie is first-party)│  /predict, /history  (+ Authorization: Bearer <token>)
                                 ▼                       ▼
               ┌───────────────────────────┐   ┌─────────────────────────────┐
               │  Vercel                   │   │  Render: FastAPI (CattleEye)│
               │  cattle-eye2-0.vercel.app │   │  verifies the JWT, then runs│
               │  rewrites /api/auth/* ───┐│   │  TensorFlow + Cloudinary    │
               └──────────────────────────┼┘   └──────────────┬──────────────┘
                                          ▼                   │
                         ┌─────────────────────────────┐      │
                         │ Render: Auth service (Node) │      │
                         │ register / login / refresh  │      │
                         │ verify e-mail / 2FA ...     │      │
                         └──────────────┬──────────────┘      │
                                        ▼                     ▼
                         ┌──────────────────────────────────────────────┐
                         │ MongoDB Atlas   users · refreshtokens (auth) │
                         │                 predictions (FastAPI)        │
                         └──────────────────────────────────────────────┘
```

| Part | Responsibility |
|---|---|
| **Auth service (Node)** | The only place that handles passwords. Creates users, checks passwords (Argon2id), issues a 15-minute **access token** (JWT) and a rotating **refresh token** (httpOnly cookie), sends e-mails, 2FA, lockout, rate limits |
| **FastAPI** | Never sees passwords. It only **verifies** the access token (signature, expiry, issuer, audience) and checks in MongoDB that the user is still valid. Then it runs the model and stores/reads predictions **per user** |
| **Vercel** | Hosts React and forwards `/api/auth/*` to the auth service, so the login cookie belongs to *your* domain (browsers don't block it) |
| **MongoDB** | `users` + `refreshtokens` (auth service), `predictions` (FastAPI). One cluster |

**What the two backends share:** `JWT_ACCESS_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE` (must be identical) and access to the same MongoDB cluster.

### Life of a request

1. **Page load:** React calls `POST /api/auth/refresh`. If the cookie is valid → new access token + user. Otherwise the visitor is a guest.
2. **Login:** `POST /api/auth/login` → access token in React memory, refresh cookie in the browser.
3. **Predict:** React → FastAPI `POST /predict` with `Authorization: Bearer …`. FastAPI verifies the token, runs the model, saves the prediction with `userId`.
4. **Token expires (15 min):** FastAPI answers 401 → the axios interceptor calls `/api/auth/refresh` once and repeats the request automatically.
5. **Logout:** `POST /api/auth/logout` revokes the session.

---

## 2. What you need before you start

| Item | Value in your project |
|---|---|
| Frontend URL (Vercel) | `https://cattle-eye2-0.vercel.app` |
| Auth service URL (Render) | `https://secure-auth-service-fcy9.onrender.com` *(from your `vercel.json` – confirm it's yours and live)* |
| FastAPI URL (Render) | `https://YOUR-FASTAPI.onrender.com` *(you know this one – it's your current `VITE_API_URL`)* |
| MongoDB Atlas cluster | your existing cluster (`MONGO_URL`) |
| SMTP account (for verification / reset e-mails) | **required in production** – Brevo, Resend, Mailgun, SendGrid, Amazon SES… |
| Auth service source code | the `secure-auth-service` folder from the earlier zip (already deployed) |
| Two secrets | run `npm run secrets` in `secure-auth-service` → `JWT_ACCESS_SECRET` and `TOTP_ENC_KEY` |

> **Tip:** use a separate database for local development (`cattleeye_dev`) so tests never touch real users.

---

## 3. Phase 1 – MongoDB

1. **Decide the database name.** Recommended: **`cattleeye`** for both the auth data and predictions.
2. **Check what the auth service uses today.** Open its Render environment → `MONGODB_URI` → the text after the last `/` and before `?` is the database name (if there is none, MongoDB uses `test`).
   * If it is already `cattleeye` → nothing to do.
   * If it is something else (e.g. `secure_auth`) → you have two choices: **(a)** change `MONGODB_URI` to end with `/cattleeye` *(existing test users will not move)* or **(b)** keep it and set `AUTH_DB_NAME=<that name>` in FastAPI (Phase 3). Both work.
3. **Network Access:** Atlas → *Network Access* → allow `0.0.0.0/0` (Render has no fixed IP on the free plan). Protect the cluster with a strong database password.
4. **Collections** (created automatically):

| Collection | Owner | Contents |
|---|---|---|
| `users` | auth service | name, e-mail, password **hash**, role, `tokenVersion`, lockout, 2FA data |
| `refreshtokens` | auth service | hashed refresh tokens (TTL index removes old ones) |
| `predictions` | FastAPI | `userId`, `imageUrl`, `breed`, `confidence`, `createdAt` — FastAPI creates the index `(userId, createdAt)` on start |

*Optional hardening:* create two Atlas database users — one for the auth service (read/write `users`, `refreshtokens`) and one for FastAPI (read/write `predictions`, **read-only** `users`).

---

## 4. Phase 2 – Auth service on Render

Your `vercel.json` suggests it is already deployed. Re-check it carefully — the values below are what CattleEye needs.

### 4.1 Verify it is alive
Open `https://secure-auth-service-fcy9.onrender.com/health` → `{"status":"ok"}`. (Free instances sleep; the first request can take ~30–60 s.)

### 4.2 Environment variables (Render → your auth service → *Environment*)

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `MONGODB_URI` | `mongodb+srv://USER:PASS@CLUSTER.mongodb.net/cattleeye?retryWrites=true&w=majority` |
| `JWT_ACCESS_SECRET` | **your secret** (≥ 32 chars) — you'll paste the same value into FastAPI |
| `TOTP_ENC_KEY` | 64 hex chars (`npm run secrets`) |
| `JWT_ISSUER` | `secure-auth-service` *(default – keep)* |
| `JWT_AUDIENCE` | `secure-auth-clients` *(default – keep)* |
| `ALLOWED_ORIGINS` | `https://cattle-eye2-0.vercel.app` |
| `CLIENT_URL` | `https://cattle-eye2-0.vercel.app` |
| `COOKIE_SAMESITE` | `lax` |
| `COOKIE_DOMAIN` | *(empty)* |
| `TRUST_PROXY` | `1` |
| `REQUIRE_EMAIL_VERIFICATION` | `true` |
| `APP_NAME` | `CattleEye` |
| `MAIL_FROM` | `CattleEye <no-reply@your-verified-domain.com>` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | from your mail provider |

`PORT` is injected by Render — don't set it. For local development also list `http://localhost:5173` in `ALLOWED_ORIGINS` (comma separated).

### 4.3 If it is **not** deployed yet
1. Push the `secure-auth-service` folder to a private GitHub repo.
2. Render → *New → Web Service* → pick the repo → **Runtime:** Node · **Build:** `npm install` · **Start:** `npm start` · **Health check path:** `/health`.
3. Add the variables above, deploy, then put the service URL into `frontend/vercel.json` (`destination`).

---

## 5. Phase 3 – FastAPI backend changes

Copy the files from `patch/backend/` into your repo's `backend/` folder (overwrite when asked):

| File | Change |
|---|---|
| `backend/auth.py` | **New content** (was empty): verifies the JWT, loads the user, `get_current_user`, `get_optional_user`, `require_role` |
| `backend/app.py` | `/predict` + `/history` protected, predictions saved with `userId`, env-based CORS, upload validation, `/me`, `/admin/history` |
| `backend/database/db.py` | `AUTH_DB_NAME`, index on `predictions(userId, createdAt)`, removed the commented-out duplicate |
| `backend/requirements.txt` | adds `PyJWT` |
| `backend/.env.example` | new variables |

### 5.1 `backend/auth.py`
```python
"""
CattleEye – authentication for the FastAPI backend.

The login system itself (register, login, refresh, e-mail verification, 2FA ...) is the separate
"secure-auth-service" (Node.js). It signs a short-lived JWT (HS256). THIS file only VERIFIES that
token, so FastAPI knows who is calling and can protect /predict and /history.

Both services must share:  JWT_ACCESS_SECRET, JWT_ISSUER, JWT_AUDIENCE  and the same MongoDB database.
"""
import os
from typing import Optional

import jwt  # PyJWT
from bson import ObjectId
from bson.errors import InvalidId
from dotenv import load_dotenv
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from database.db import users

load_dotenv()

JWT_SECRET = os.getenv("JWT_ACCESS_SECRET", "")
JWT_ISSUER = os.getenv("JWT_ISSUER", "secure-auth-service")
JWT_AUDIENCE = os.getenv("JWT_AUDIENCE", "secure-auth-clients")

# Fail fast: a missing/short secret must never silently disable security.
if len(JWT_SECRET) < 32:
    raise RuntimeError(
        "JWT_ACCESS_SECRET is missing or shorter than 32 characters. "
        "It must be set and identical to the auth service's JWT_ACCESS_SECRET."
    )

bearer = HTTPBearer(auto_error=False)


def _unauthorized(code: str, message: str) -> HTTPException:
    return HTTPException(
        status_code=401,
        detail={"code": code, "message": message},
        headers={"WWW-Authenticate": "Bearer"},
    )


def _verify_token(token: str) -> dict:
    """Checks signature, expiry, issuer and audience. The algorithm is PINNED to HS256."""
    try:
        return jwt.decode(
            token,
            JWT_SECRET,
            algorithms=["HS256"],
            issuer=JWT_ISSUER,
            audience=JWT_AUDIENCE,
            options={"require": ["exp", "sub", "iss", "aud"]},
        )
    except jwt.PyJWTError:
        raise _unauthorized("TOKEN_INVALID", "Invalid or expired access token")


def _load_user(payload: dict) -> dict:
    """
    Looks the user up in MongoDB. This gives INSTANT revocation: after a password change,
    "log out everywhere" or an account ban the old token stops working immediately.
    The role is read from the database, never trusted from the token.
    """
    try:
        oid = ObjectId(payload["sub"])
    except (InvalidId, TypeError, KeyError):
        raise _unauthorized("TOKEN_INVALID", "Invalid access token")

    doc = users.find_one(
        {"_id": oid},
        {"email": 1, "name": 1, "role": 1, "isActive": 1, "tokenVersion": 1},
    )
    if (
        not doc
        or not doc.get("isActive", False)
        or doc.get("tokenVersion", 0) != payload.get("tv")
    ):
        raise _unauthorized("TOKEN_INVALID", "Session is no longer valid")

    return {
        "id": str(doc["_id"]),
        "email": doc.get("email"),
        "name": doc.get("name"),
        "role": doc.get("role", "user"),
    }


def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
) -> dict:
    """Use on routes that REQUIRE login:  user: dict = Depends(get_current_user)"""
    if creds is None:
        raise _unauthorized("TOKEN_MISSING", "Missing access token")
    return _load_user(_verify_token(creds.credentials))


def get_optional_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
) -> Optional[dict]:
    """Login is optional: returns None for guests, but a PRESENT bad token is still rejected."""
    if creds is None:
        return None
    return _load_user(_verify_token(creds.credentials))


def require_role(*roles: str):
    """Use on admin routes:  Depends(require_role("admin"))"""

    def checker(user: dict = Depends(get_current_user)) -> dict:
        if user["role"] not in roles:
            raise HTTPException(
                status_code=403,
                detail={"code": "FORBIDDEN", "message": "You do not have permission"},
            )
        return user

    return checker
```

How it protects you, in one paragraph: `jwt.decode` checks the **signature** (only someone with `JWT_ACCESS_SECRET` can create a valid token), **expiry**, **issuer** and **audience**, and the algorithm is *pinned* to HS256 (so "alg: none" tricks fail). Then the user is loaded from MongoDB: if the account is disabled or `tokenVersion` no longer matches (password changed / "log out everywhere"), the token is rejected immediately — you don't wait 15 minutes. The **role** always comes from the database.

### 5.2 `backend/app.py`
```python
import os
import tempfile
from datetime import datetime
from typing import Optional

import cloudinary.uploader
import numpy as np
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image

import cloudinary_config  # noqa: F401  (configures Cloudinary on import)
from auth import get_current_user, get_optional_user, require_role
from database.db import predictions
from predict import predict_image

app = FastAPI()

# ---------------------------------------------------------------- CORS
# Websites allowed to call this API. Set ALLOWED_ORIGINS on Render (comma separated, exact origins).
ALLOWED_ORIGINS = [
    o.strip().rstrip("/")
    for o in os.getenv(
        "ALLOWED_ORIGINS",
        "https://cattle-eye2-0.vercel.app,http://localhost:5173",
    ).split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,  # the API uses the Authorization header, not cookies
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

# ---------------------------------------------------------------- settings
# true  -> only logged-in users can predict (every prediction belongs to a user)
# false -> guests may predict too (their predictions are not saved to any history)
PREDICT_REQUIRES_LOGIN = os.getenv("PREDICT_REQUIRES_LOGIN", "true").lower() == "true"
predict_user = get_current_user if PREDICT_REQUIRES_LOGIN else get_optional_user

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB


# ---------------------------------------------------------------- public routes
@app.get("/")
def home():
    return {"message": "CattleEye API Running"}


@app.get("/health")
def health():
    return {"status": "healthy", "model": "loaded"}


# ---------------------------------------------------------------- protected routes
@app.get("/me")
def me(user: dict = Depends(get_current_user)):
    """Handy for testing that the token reaches FastAPI correctly."""
    return user


@app.post("/predict")
async def predict(
    file: UploadFile = File(...),
    user: Optional[dict] = Depends(predict_user),
):
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_FILE", "message": "Upload a JPG, PNG or WEBP image"},
        )

    data = await file.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail={"code": "FILE_TOO_LARGE", "message": "Image must be smaller than 5 MB"},
        )

    temp_path = None
    try:
        # Save uploaded image temporarily
        with tempfile.NamedTemporaryFile(delete=False, suffix=".jpg") as temp:
            temp.write(data)
            temp_path = temp.name

        # Upload to Cloudinary
        upload_result = cloudinary.uploader.upload(temp_path, folder="CattleEye")
        image_url = upload_result["secure_url"]

        # Read image for TensorFlow prediction
        image = np.array(Image.open(temp_path).convert("RGB"))
        result = predict_image(image)
    finally:
        # Always delete the temp file, even when something fails
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)

    # Save prediction in MongoDB (owned by the logged-in user)
    predictions.insert_one(
        {
            "userId": user["id"] if user else None,
            "imageUrl": image_url,
            "breed": result["breed"],
            "confidence": result["confidence"],
            "createdAt": datetime.utcnow(),
        }
    )

    return {
        "imageUrl": image_url,
        "breed": result["breed"],
        "confidence": result["confidence"],
    }


@app.get("/history")
def history(user: dict = Depends(get_current_user)):
    """Only the CURRENT user's predictions (data isolation between users)."""
    data = []
    cursor = predictions.find({"userId": user["id"]}).sort("createdAt", -1).limit(500)
    for item in cursor:
        item["_id"] = str(item["_id"])
        data.append(item)
    return data


@app.get("/admin/history")
def admin_history(_admin: dict = Depends(require_role("admin"))):
    """Example admin-only route: latest predictions of ALL users."""
    data = []
    for item in predictions.find().sort("createdAt", -1).limit(200):
        item["_id"] = str(item["_id"])
        data.append(item)
    return data
```

What changed compared with your original:
* `/predict` → `Depends(predict_user)` (login required by default) and the prediction document now has `userId`.
* `/history` → `Depends(get_current_user)` and filters `{"userId": user["id"]}` — nobody can read another user's data.
* CORS comes from the `ALLOWED_ORIGINS` variable (local + Vercel), `Authorization` header allowed.
* Upload checks: only JPG/PNG/WEBP, max 5 MB; the temp file is always deleted (`finally`).
* `/me` (debug) and `/admin/history` (admin only) added. `/health` and `/` stay public.

### 5.3 `backend/database/db.py`
```python
import os

import gridfs
from dotenv import load_dotenv
from pymongo import ASCENDING, DESCENDING, MongoClient

load_dotenv()

url = os.getenv("MONGO_URL")

# Database for CattleEye data (predictions).
DB_NAME = os.getenv("MONGO_DB_NAME", "cattleeye")
# Database where the AUTH SERVICE stores its "users" collection = the database name at the end
# of the auth service's MONGODB_URI. Same as DB_NAME unless you set it differently.
AUTH_DB_NAME = os.getenv("AUTH_DB_NAME", DB_NAME)

print("Mongo Loaded:", bool(url))

client = MongoClient(url)

try:
    client.admin.command("ping")
    print("✅ MongoDB Connected Successfully")
except Exception as e:
    print("❌ MongoDB Connection Failed")
    print(e)

db = client[DB_NAME]

fs = gridfs.GridFS(db)

predictions = db["predictions"]
users = client[AUTH_DB_NAME]["users"]  # created and managed by the auth service; FastAPI only READS it

# Fast "my history" queries
try:
    predictions.create_index([("userId", ASCENDING), ("createdAt", DESCENDING)])
except Exception as e:
    print("⚠️ Could not create predictions index:", e)
```

### 5.4 `backend/requirements.txt` and `.env.example`
```text
fastapi
uvicorn
tensorflow
pillow
python-multipart
pymongo
python-dotenv
cloudinary
PyJWT>=2.8,<3
```
```env
# ---------------- MongoDB ----------------
MONGO_URL=mongodb+srv://USERNAME:PASSWORD@CLUSTER.mongodb.net/
# Database for CattleEye predictions
MONGO_DB_NAME=cattleeye
# Database name at the END of the auth service's MONGODB_URI (where its "users" live).
# Simplest: use the same name as MONGO_DB_NAME.
AUTH_DB_NAME=cattleeye

# ---------------- Cloudinary ----------------
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# ---------------- Authentication (must match the auth service EXACTLY) ----------------
JWT_ACCESS_SECRET=paste-the-same-value-as-the-auth-service-min-32-chars
JWT_ISSUER=secure-auth-service
JWT_AUDIENCE=secure-auth-clients

# ---------------- CORS / behaviour ----------------
# Exact website origins, comma separated, no trailing slash
ALLOWED_ORIGINS=http://localhost:5173,https://cattle-eye2-0.vercel.app
# true = login required to predict | false = guests can predict (not saved to history)
PREDICT_REQUIRES_LOGIN=true
```

### 5.5 Render environment variables for FastAPI
Add these to your FastAPI service on Render (keep your existing `MONGO_URL` and `CLOUDINARY_*`):

| Variable | Value |
|---|---|
| `MONGO_DB_NAME` | `cattleeye` |
| `AUTH_DB_NAME` | `cattleeye` *(or the name you found in Phase 1)* |
| `JWT_ACCESS_SECRET` | **exactly the same** as the auth service |
| `JWT_ISSUER` | `secure-auth-service` |
| `JWT_AUDIENCE` | `secure-auth-clients` |
| `ALLOWED_ORIGINS` | `https://cattle-eye2-0.vercel.app` |
| `PREDICT_REQUIRES_LOGIN` | `true` |

Render service settings (verify): Root directory `backend` · Build `pip install -r requirements.txt` · Start `uvicorn app:app --host 0.0.0.0 --port $PORT`.

> If `JWT_ACCESS_SECRET` is missing, FastAPI **refuses to start** with a clear message — by design, so security can't be silently off.

---

## 6. Phase 4 – React frontend changes

Copy the contents of `patch/frontend/` into your repo's `frontend/` folder (overwrite when asked).

### 6.1 File map

| File | Status | Purpose |
|---|---|---|
| `src/auth/client.js` | **new** | One shared `AuthClient` used by React *and* axios |
| `src/auth/AuthContext.jsx` | replaced | Provides `user`, `loading`, `auth`, `refreshUser`; restores the session on page load |
| `src/api/AuthClient.js` | replaced | Your file + two small methods (`setOnAuthChange`, `clear`) |
| `src/api/config.js` | replaced | Removes the unused `EXAMPLE_URL`; auth URL is `/api/auth` |
| `src/services/api.js` | replaced | axios sends the token; on 401 refreshes once and retries |
| `src/utils.js` | **new** | `errorMessage()` used by the pages |
| `src/components/ProtectedRoute.jsx` | replaced | Fixed import path, CattleEye styling |
| `src/components/AuthShell.jsx`, `authUi.js` | **new** | Page frame + Tailwind classes in the CattleEye green theme |
| `src/components/AuthButtons.jsx` | **new** | Login / Sign up / name / Logout in the NavBar |
| `src/components/NavBar.jsx` | patched | Adds `<AuthButtons />` (2 lines) |
| `src/pages/Login.jsx`, `Register.jsx` | replaced | Tailwind versions with 2FA + "resend verification" |
| `src/pages/VerifyEmail.jsx`, `ForgotPassword.jsx`, `ResetPassword.jsx` | **new** | Targets of the e-mail links |
| `src/pages/Account.jsx` | **new** | Change password, 2FA setup, "log out everywhere" |
| `src/pages/Home.jsx` | patched | On 401 shows "Please log in…" and opens `/login` |
| `src/App.jsx` | replaced | Adds the auth routes; `/history` and `/account` are protected |
| `vite.config.js` | replaced | Dev proxy `/api/auth → localhost:5000` |
| `.env.example` | replaced | Documents `VITE_API_URL` |
| `vercel.json` | **unchanged** | Already has the `/api/auth` rewrite (check the URL) |

`History.jsx`, `Store.jsx`, `TeamPage.jsx` and all other components are untouched.

### 6.2 The key files

**`src/auth/client.js`**
```js
// ONE shared AuthClient for the whole app (React components AND the axios interceptors use it).
import { AuthClient } from "../api/AuthClient.js";
import { AUTH_URL } from "../api/config.js";

export const auth = new AuthClient({ baseUrl: AUTH_URL });
```

**`src/auth/AuthContext.jsx`**
```jsx
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { auth } from "./client.js";

const Ctx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // On every page load: try to restore the session from the refresh cookie.
  useEffect(() => {
    auth.setOnAuthChange(setUser);
    auth.init().finally(() => setLoading(false));
    return () => auth.setOnAuthChange(null);
  }, []);

  // Re-read the user from the server (e.g. after enabling 2FA)
  const refreshUser = useCallback(async () => {
    const data = await auth.me();
    setUser(data.user);
  }, []);

  return <Ctx.Provider value={{ user, loading, auth, refreshUser }}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(Ctx);
```

**`src/services/api.js`**
```js
import axios from "axios";
import { auth } from "../auth/client.js";

// Axios instance for the FastAPI backend (/predict, /history ...).
const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL,
});

// 1) Attach the access token to every request
api.interceptors.request.use((config) => {
    if (auth.accessToken) {
        config.headers.Authorization = `Bearer ${auth.accessToken}`;
    }
    return config;
});

// 2) If the token expired (401): refresh once, then retry the same request
api.interceptors.response.use(
    (res) => res,
    async (error) => {
        const original = error.config;

        if (error.response?.status === 401 && original && !original._retried) {
            original._retried = true;
            try {
                await auth.refresh();
                original.headers.Authorization = `Bearer ${auth.accessToken}`;
                return api(original);
            } catch (e) {
                // Refresh refused -> the session is really over
                if (e.status === 401 || e.status === 403) auth.clear();
            }
        }
        return Promise.reject(error);
    }
);

export default api;
```

**`src/api/config.js`**
```js
// Where the AUTH service is.
// Leave VITE_API_BASE unset: requests go to "/api/auth/..." on the SAME domain and are forwarded
// by the Vite dev proxy (local) or the Vercel rewrite (production, see vercel.json).
export const API_BASE = (import.meta.env.VITE_API_BASE ?? "").replace(/\/$/, "");
export const AUTH_URL = `${API_BASE}/api/auth`;
```

**`src/components/ProtectedRoute.jsx`**
```jsx
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

// <ProtectedRoute><History /></ProtectedRoute>          -> any logged-in user
// <ProtectedRoute role="admin"><Admin /></ProtectedRoute> -> admins only
export default function ProtectedRoute({ children, role }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="page-bg flex min-h-screen items-center justify-center">
        <p className="text-gray-500">Loading…</p>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (role && user.role !== role) return <Navigate to="/" replace />;
  return children;
}
```

**`src/App.jsx`**
```jsx
import { BrowserRouter, Routes, Route } from "react-router-dom";

import ProtectedRoute from "./components/ProtectedRoute";

import Home from "./pages/Home";
import History from "./pages/History";
import Store from "./pages/Store";
import TeamPage from "./pages/TeamPage";

import Login from "./pages/Login";
import Register from "./pages/Register";
import VerifyEmail from "./pages/VerifyEmail";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Account from "./pages/Account";

export default function App() {

    return (

        <BrowserRouter>

            <Routes>

                {/* ---------- Public ---------- */}
                <Route path="/" element={<Home />} />
                <Route path="/store" element={<Store />} />
                <Route path="/TeamPage" element={<TeamPage />} />

                {/* ---------- Authentication pages ---------- */}
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/verify-email" element={<VerifyEmail />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />

                {/* ---------- Logged-in only ---------- */}
                <Route
                    path="/history"
                    element={<ProtectedRoute><History /></ProtectedRoute>}
                />
                <Route
                    path="/account"
                    element={<ProtectedRoute><Account /></ProtectedRoute>}
                />

                {/* <Route path="/analytics" element={<Analytics />} /> */}

            </Routes>

        </BrowserRouter>

    );

}
```

**`vite.config.js`**
```js
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    port: 5173,
    // Local development: forward /api/auth/* to the auth service, exactly like the
    // Vercel rewrite does in production. Keeps the refresh cookie first-party.
    proxy: {
      "/api/auth": {
        target: "http://localhost:5000",
      },
    },
  },
});
```

**`.env.example`**
```env
# FastAPI backend (predict + history)
#   local:       http://localhost:8000
#   production:  https://YOUR-FASTAPI-SERVICE.onrender.com
VITE_API_URL=http://localhost:8000

# Do NOT set VITE_API_BASE.
# The login API is reached through the SAME domain ("/api/auth/...") – Vite proxy locally,
# Vercel rewrite in production (see vercel.json) – so the login cookie is first-party.
```

### 6.3 `vercel.json` (keep, but check the URL)
```json
{
  "rewrites": [
    { "source": "/api/auth/:path*", "destination": "https://secure-auth-service-fcy9.onrender.com/api/auth/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```
`destination` must be **your** auth service. Never set `VITE_API_BASE` — the auth calls must stay relative (`/api/auth/...`) so the cookie stays first-party.

### 6.4 Why the proxy matters
`cattle-eye2-0.vercel.app` and `*.onrender.com` are different sites. If React called the auth service directly, the browser would treat its cookie as a *third-party* cookie and Safari/Firefox/Chrome would block it → users logged out on every reload. With the rewrite, the browser only talks to `cattle-eye2-0.vercel.app`, so the cookie is first-party.
(FastAPI is called directly because it uses the `Authorization` header, not cookies — no cookie problem there.)

---

## 7. Phase 5 – Run everything locally

You need **three terminals** plus a MongoDB (Atlas or local). Use a **dev database** (`cattleeye_dev`).

**Terminal 1 – auth service** (`secure-auth-service/`)
```bash
npm install
cp .env.example .env         # Windows PowerShell: Copy-Item .env.example .env
npm run secrets              # paste both values into .env
```
`.env` (local):
```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb+srv://USER:PASS@CLUSTER.mongodb.net/cattleeye_dev
JWT_ACCESS_SECRET=<generated>
TOTP_ENC_KEY=<generated>
ALLOWED_ORIGINS=http://localhost:5173
CLIENT_URL=http://localhost:5173
COOKIE_SAMESITE=lax
TRUST_PROXY=0
REQUIRE_EMAIL_VERIFICATION=true
APP_NAME=CattleEye
SMTP_HOST=
```
```bash
npm run dev      # "✔ Auth service running on port 5000"
```
(Empty `SMTP_HOST` in development = e-mails are **printed in this terminal** — copy the verification link from there.)

**Terminal 2 – FastAPI** (`CattleEye2.0/backend/`)
```bash
python -m venv venv && source venv/bin/activate     # Windows: venv\Scripts\Activate.ps1
pip install -r requirements.txt
```
Add to `backend/.env` (same `JWT_ACCESS_SECRET` as terminal 1!):
```env
MONGO_URL=<your Atlas URL>
MONGO_DB_NAME=cattleeye_dev
AUTH_DB_NAME=cattleeye_dev
JWT_ACCESS_SECRET=<same as the auth service>
ALLOWED_ORIGINS=http://localhost:5173
PREDICT_REQUIRES_LOGIN=true
# + your CLOUDINARY_* values
```
```bash
python -m uvicorn app:app --host 0.0.0.0 --port 8000 --reload
```

**Terminal 3 – React** (`CattleEye2.0/frontend/`)
```bash
npm install
cp .env.example .env      # VITE_API_URL=http://localhost:8000
npm run dev               # http://localhost:5173
```

### Test checklist

| # | Action | Expected |
|---|---|---|
| 1 | Open `http://localhost:5173/history` (logged out) | Redirected to `/login` |
| 2 | Register (password ≥ 12 chars, letters + digits) | "Check your inbox" |
| 3 | Terminal 1 prints a `[DEV EMAIL]` with `…/verify-email?token=…` → open it | "Email verified" |
| 4 | Log in | Redirected to Home; NavBar shows your name + Logout |
| 5 | **Reload (F5)** | Still logged in |
| 6 | Upload a cattle image → Predict | Result appears (Terminal 2 shows `POST /predict 200`) |
| 7 | Open History | Only your prediction |
| 8 | Log out → open History | Redirected to `/login` |
| 9 | Register a second user, predict, open History | Only the second user's items |
| 10 | Wrong password 5× | Account locked (generic message) |
| 11 | Forgot password → link in Terminal 1 → new password | Works; old sessions ended |
| 12 | `/account` → enable 2FA → log out/in | Asks for the 6-digit code |
| 13 | `curl http://localhost:8000/history` | `401 TOKEN_MISSING` |

Browser DevTools → *Application → Cookies → localhost:5173*: `refresh_token` with **HttpOnly ✔**. A single red 401 on `/api/auth/refresh` for logged-out visitors is normal.

---

## 8. Phase 6 – Deploy (Render + Vercel)

**Order matters:** database → auth service → FastAPI → frontend.

1. **Auth service (Render):** set/verify the variables in §4.2 → *Manual Deploy → Deploy latest commit* → `/health` OK.
2. **FastAPI (Render):** add the variables in §5.5 → push the backend changes to GitHub (Render auto-deploys) → open `https://YOUR-FASTAPI.onrender.com/health`.
   Quick check: `https://YOUR-FASTAPI.onrender.com/history` must now answer **401** (it used to return data).
3. **Frontend (Vercel):**
   * Project → *Settings → Environment Variables*: `VITE_API_URL = https://YOUR-FASTAPI.onrender.com` (Production).
   * Make sure **no** `VITE_API_BASE` exists.
   * Push the frontend changes → Vercel builds automatically (Vite bakes env vars at build time, so redeploy after any change).
4. **Make sure both Render services have the same `JWT_ACCESS_SECRET`.**
5. **Vercel preview deployments** get random URLs — they will be rejected by CORS/`ALLOWED_ORIGINS`. Test on the production URL, or add the preview origin to **both** services' `ALLOWED_ORIGINS` temporarily.

Git commands (from the repo root):
```bash
git checkout -b feature/auth
git add -A && git status        # review: no .env files!
git commit -m "Add authentication: protected predict/history, login pages"
git push -u origin feature/auth # open a PR, or merge into main to deploy
```

---

## 9. Phase 7 – Verify production

Replace the placeholders. In PowerShell use `curl.exe` instead of `curl`.

```bash
# 1. FastAPI alive, history locked
curl https://YOUR-FASTAPI.onrender.com/health
curl -i https://YOUR-FASTAPI.onrender.com/history          # expect 401 {"detail":{"code":"TOKEN_MISSING",...}}

# 2. Auth service reachable THROUGH Vercel (proves the rewrite)
curl -i https://cattle-eye2-0.vercel.app/api/auth/me       # expect 401 JSON (not HTML, not 404)

# 3. Log in through Vercel, copy "accessToken" from the answer
curl -X POST https://cattle-eye2-0.vercel.app/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"you@example.com","password":"YourPassword123"}'

# 4. The token works on FastAPI
curl -H "Authorization: Bearer PASTE_TOKEN" https://YOUR-FASTAPI.onrender.com/me
```

Browser checks on the live site:

| Check | Expected |
|---|---|
| Register with a real e-mail | Verification mail arrives; link opens **cattle-eye2-0.vercel.app**/verify-email |
| Log in, reload | Still logged in |
| DevTools → Cookies (vercel.app) | `refresh_token`: **HttpOnly ✔, Secure ✔, SameSite Lax**, Path `/api/auth` |
| DevTools → Local/Session storage | No token (only `cattleeye_last_prediction`) |
| Predict | Works; row appears in History |
| Safari / private window | Login survives a reload (proves the cookie is first-party) |
| Log out, press browser Back to History | Redirected to login |

---

## 10. Phase 8 – Old prediction data

Predictions saved **before** authentication have no `userId`, so nobody will see them in History. Pick one (MongoDB Atlas → *Browse Collections → mongosh*, or `mongosh "<URI>"`):

```js
use cattleeye
db.predictions.countDocuments({ userId: { $exists: false } })     // how many old records

// A) give them all to your own account
const u = db.users.findOne({ email: "you@example.com" })
db.predictions.updateMany({ userId: { $exists: false } }, { $set: { userId: u._id.toHexString() } })

// B) or delete them
db.predictions.deleteMany({ userId: { $exists: false } })
```
Back up first (Atlas → *Backup* / `mongodump`) if the data matters. If you use `AUTH_DB_NAME` different from `cattleeye`, run the `users` lookup in that database.

---

## 11. How the security works

| Threat | Defence | Where |
|---|---|---|
| Stolen database → passwords | Argon2id hashes (auth service) | auth service |
| Password guessing | Rate limit + lockout after 5 fails/15 min + generic messages | auth service |
| Stolen/forged token | HS256 signature, `exp` (15 min), `iss`, `aud`, pinned algorithm | `backend/auth.py` |
| Old token after password change / logout-all / ban | `tokenVersion` + `isActive` checked in MongoDB on every protected call | `backend/auth.py` |
| XSS stealing a long-lived token | Access token only in memory; refresh token httpOnly | frontend + auth service |
| CSRF | SameSite cookie + origin allow-list + custom header on cookie routes; FastAPI uses a header token (not auto-sent) | auth service |
| Reading other users' history | Query always filtered by `userId` from the verified token | `backend/app.py` |
| Role tampering | Role is read from MongoDB, never from the token or the request | `backend/auth.py` |
| Unknown websites calling the API | CORS allow-list on both backends | both |
| Bad uploads | Type + 5 MB limit; temp file always removed | `backend/app.py` |
| Weak production config | Auth service and FastAPI **refuse to start** without strong secrets | both |

**Limits you should know (honest list):**
* Both services hold the same **shared secret**. Anyone who obtains it from either host can forge tokens. Keep it only in Render's environment settings. (For more services later, switch to RS256 — see the auth service's `docs/07`.)
* Images are stored on Cloudinary with **public URLs**. History is private, but anyone who knows an image URL can open it. For stricter privacy use Cloudinary *authenticated* delivery.
* `/predict` has no per-user rate limit yet (TensorFlow is heavy) — see §12.
* The auth service's in-memory rate limiter is per instance, and via the Vercel rewrite it may see Vercel's IP; the **account lockout** (stored in MongoDB) is unaffected.
* Render free instances **sleep**: after inactivity the first page load can take up to a minute while the services wake up (the app shows "Loading…" while it restores the session).

---

## 12. Customising it for CattleEye

### 12.1 Let guests try the model
Set `PREDICT_REQUIRES_LOGIN=false` on FastAPI. Guests can predict, but those predictions are **not saved** (`userId: null`) and don't appear in History. Remove the 401 handling in `Home.jsx` if you don't want the redirect.

### 12.2 Make an admin
In `secure-auth-service` with the production `MONGODB_URI` in a temporary `.env`:
```bash
npm run create-admin -- you@example.com
```
The user logs in again. They can then call `GET /admin/history` and you can protect pages with `<ProtectedRoute role="admin">…</ProtectedRoute>`.

### 12.3 Add more roles (e.g. `vet`, `farmer`)
Add the value to the `role` enum in the auth service's `src/models/User.js`, then in FastAPI use `Depends(require_role("vet", "admin"))`. After changing a role bump `tokenVersion` (what `create-admin` does) so the user signs in again.

### 12.4 Let users delete their own predictions (example)
```python
from bson import ObjectId
from bson.errors import InvalidId

@app.delete("/history/{item_id}")
def delete_prediction(item_id: str, user: dict = Depends(get_current_user)):
    try:
        oid = ObjectId(item_id)
    except InvalidId:
        raise HTTPException(status_code=400, detail={"code": "INVALID_ID", "message": "Invalid id"})
    res = predictions.delete_one({"_id": oid, "userId": user["id"]})   # owner check is part of the query
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Not found"})
    return {"deleted": True}
```
Frontend: `await api.delete(`/history/${item._id}`)`.

### 12.5 Rate-limit `/predict` per user
Install `slowapi` and limit by user id (or IP) — e.g. 20 predictions per hour — to protect your TensorFlow instance and Cloudinary quota. (Not included in the patch; add it when traffic grows.)

### 12.6 Public / private pages
In `App.jsx`, wrap any route in `<ProtectedRoute>` to make it private, or remove the wrapper to make it public. Market/Store and Team pages are public by default.

### 12.7 Branding of e-mails and pages
* E-mail name/sender: `APP_NAME` and `MAIL_FROM` on the auth service. Texts live in `secure-auth-service/src/utils/mailer.js`.
* Page look: the auth pages use the shared classes in `src/components/authUi.js` — change colours/spacing there once.
* Translate messages (e.g. Hindi): map the error `code` to text in `src/utils.js`.

### 12.8 More ideas
Google login, CAPTCHA on login, "active devices" screen, per-user storage quotas, e-mail alerts for new logins. The auth service's `docs/07-customize-and-extend.md` explains how.

---

## 13. Troubleshooting

| Symptom | Likely cause → fix |
|---|---|
| FastAPI won't start: *"JWT_ACCESS_SECRET is missing…"* | Add the variable on Render/`.env` (≥ 32 chars, same as auth service) |
| `/predict` or `/history` → **401 TOKEN_INVALID** right after login | `JWT_ACCESS_SECRET`, `JWT_ISSUER` or `JWT_AUDIENCE` differ between the two services, **or** FastAPI reads a different database than the auth service → fix `AUTH_DB_NAME`. Redeploy both |
| 401 **TOKEN_MISSING** in the app | Frontend not sending the token: make sure `src/services/api.js` is the patched version and `Home`/`History` import it |
| History empty after adding auth | Old predictions have no `userId` → Phase 8. New predictions appear normally |
| CORS error calling FastAPI | `ALLOWED_ORIGINS` on FastAPI doesn't exactly match the browser origin (`https`, no trailing `/`). Redeploy |
| CORS error / HTML instead of JSON on `/api/auth/...` | `vercel.json` rewrite missing or wrong URL; frontend not redeployed; `VITE_API_BASE` accidentally set |
| Login works but you're logged out after reload | Cookie blocked/not set: calling the auth service **directly** instead of via `/api/auth`; or `COOKIE_SAMESITE`/`ALLOWED_ORIGINS` wrong on the auth service |
| `403 ORIGIN_NOT_ALLOWED` / `CSRF_HEADER_MISSING` on refresh/logout | Auth service `ALLOWED_ORIGINS` missing the exact Vercel origin, or you're testing with curl without `X-Requested-With: XMLHttpRequest` |
| Verification e-mail never arrives | SMTP settings/sender not verified at the provider; check the auth service logs (Render → *Logs*); check spam |
| E-mail link points to the wrong site | `CLIENT_URL` wrong on the auth service |
| Everyone gets `429` | `TRUST_PROXY=1` missing on the auth service, or many users share one IP |
| First load takes ~1 minute (or you look logged out once) | Render free instance waking up. If the wake-up is longer than Vercel's proxy allows, `/api/auth/refresh` fails with a 504 and you appear logged out — wait until `/health` answers, then reload (the cookie is still valid). Use a paid instance, or an uptime pinger on `/health`, to avoid it |
| Build error "Could not resolve ../context/AuthContext" | An old file remained — make sure all patched files overwrote the originals |
| Unauthorised even though logged in, after ~15 min | Refresh failed: auth service asleep/unreachable, or cookie missing. Log in again; check `/api/auth/refresh` in the Network tab |

---

## 14. Maintenance

* **Rotate the JWT secret** (if leaked, or yearly): generate a new value → update **both** Render services → redeploy both. Users get new tokens silently via refresh; nobody loses their account.
* **Don't change `TOTP_ENC_KEY`** unless you reset all users' 2FA.
* **Update dependencies:** `npm audit` (auth service/frontend), `pip list --outdated` (backend). Redeploy after updates.
* **Back up MongoDB** (Atlas backups). Test restoring once.
* **Watch the logs** on both Render services for repeated 401/429 spikes.
* **Privacy:** you store names, e-mails, IP/device strings and images. Add a privacy policy and a way for users to delete their data if you serve users in regions with data-protection laws (e.g. GDPR / India's DPDP Act).
* **Keep this guide with the repo** — it documents which variables must match between services.

---

### What was tested (and what wasn't)
**Checked here:** Python files compile; the JWT verification settings accept a Node-style token and reject wrong secret/audience/issuer, expired, `alg: none` and missing-`sub` tokens; all JSX files parse and every relative import in the patched frontend resolves.
**Not possible here:** running the full app against your MongoDB, Render/Vercel deployment, SMTP delivery, or `vite build`. Run the Phase 5 checklist locally before you deploy.
