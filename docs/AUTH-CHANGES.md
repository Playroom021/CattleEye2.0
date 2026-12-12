# Authentication – list of changes

Everything below was added or changed when login was integrated. Files not listed are untouched.

## New files

- `frontend/src/auth/client.js`
- `frontend/src/components/AuthButtons.jsx`
- `frontend/src/components/AuthShell.jsx`
- `frontend/src/components/authUi.js`
- `frontend/src/pages/Account.jsx`
- `frontend/src/pages/ForgotPassword.jsx`
- `frontend/src/pages/ResetPassword.jsx`
- `frontend/src/pages/VerifyEmail.jsx`
- `frontend/src/utils.js`
- `auth-service/` – the complete Node.js auth service (see its own README)
- `docs/AUTH-IMPLEMENTATION-GUIDE.md` – full guide
- `docs/AUTH-CHANGES.md` – this file

## Modified files

- `backend/.env.example`
- `backend/app.py`
- `backend/auth.py`
- `backend/database/db.py`
- `backend/requirements.txt`
- `frontend/.env.example`
- `frontend/src/App.jsx`
- `frontend/src/api/AuthClient.js`
- `frontend/src/api/config.js`
- `frontend/src/auth/AuthContext.jsx`
- `frontend/src/components/NavBar.jsx`
- `frontend/src/components/ProtectedRoute.jsx`
- `frontend/src/pages/Home.jsx`
- `frontend/src/pages/Login.jsx`
- `frontend/src/pages/Register.jsx`
- `frontend/src/services/api.js`
- `frontend/vite.config.js`
- `README.md` – Authentication section + structure
- `SETUP.md` – new section 23 (authentication setup)

## Not changed on purpose

- `frontend/vercel.json` – already contains the `/api/auth` rewrite (check it points to YOUR auth service)
- `frontend/src/pages/History.jsx`, `Store.jsx`, `TeamPage.jsx` and all other components
- `backend/predict.py`, `backend/cloudinary_config.py`, the model files
