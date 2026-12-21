# Setup Guide

Needs Python 3 (a version TensorFlow supports), Node.js 20.19+ or 22.12+, MongoDB and a Cloudinary account.

## 1. Backend
```bash
cd backend
python -m venv venv
source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env          # Windows: copy .env.example .env
```
Fill in `MONGO_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET`, then run **from `backend/`** (model paths are relative):
```bash
python -m uvicorn app:app --port 8000 --reload
```

## 2. Allow the local frontend (required)
In `backend/app.py`, change the CORS origins to:
```python
allow_origins=["https://cattle-eye2-0.vercel.app", "http://localhost:5173"],
```

## 3. Frontend
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```
Open http://localhost:5173.

Local development has no `/api/auth` proxy, so the session check fails silently. The pages listed in the app still work.

## 4. Deployment
**Frontend (Vercel)**
1. Import the repository with root directory `frontend`.
2. Set `VITE_API_URL` to the public backend URL.
3. Deploy. `vercel.json` handles page routing and the auth proxy.

Leave `VITE_API_BASE` unset so auth calls go through that proxy.

**Backend (any Python host with enough memory for TensorFlow)**
1. Root directory `backend`.
2. Build: `pip install -r requirements.txt`
3. Start: `uvicorn app:app --host 0.0.0.0 --port $PORT`
4. Set the four variables and include the frontend URL in CORS.

The current backend host is not recorded in the repository.
