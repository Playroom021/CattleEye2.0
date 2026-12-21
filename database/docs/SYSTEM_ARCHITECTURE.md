# System Architecture

```mermaid
flowchart LR
  U[User] --> F[React + Vite on Vercel]
  F -->|VITE_API_URL| B[FastAPI]
  B --> M[Keras model, in process]
  B --> C[Cloudinary]
  B --> D[(MongoDB)]
  F -->|/api/auth, Vercel rewrite| A[secure-auth-service on Render]
```

## Prediction flow (`POST /predict`)
1. The upload is written to a temporary `.jpg` file.
2. The file is uploaded to the Cloudinary folder `CattleEye`.
3. It is opened as RGB, resized to 224×224 and passed to the model (the model has its own rescaling and normalisation layers).
4. The temporary file is deleted.
5. The result is inserted into `predictions` and returned.

## Frontend routes
| Path | Page |
|---|---|
| `/` | Home |
| `/history` | History |
| `/store` | Store |
| `/TeamPage` | TeamPage |

## Authentication status
- `main.jsx` wraps the app in `AuthProvider`, which calls `/api/auth/refresh` on each page load.
- The auth service is a separate deployment; its code is not in this repository. `backend/auth.py` is empty.
- `Login`, `Register` and `ProtectedRoute` are unused. They import `context/AuthContext` and `utils`, which do not exist (the context is in `auth/`), so routing them as they are would break the build.
- The FastAPI endpoints require no login.

## Repository notes
- The backend loads `backend/models/`. The root `model/` folder holds an identical copy of the model.
- GridFS is initialised in `database/db.py` but never used.
