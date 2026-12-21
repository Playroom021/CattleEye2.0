# Function Registry

## Backend
| Function | File | Purpose |
|---|---|---|
| `home()` | `app.py` | `GET /` status message |
| `predict(file)` | `app.py` | Upload, classify, save, return result |
| `health()` | `app.py` | `GET /health` |
| `history()` | `app.py` | All predictions, newest first |
| `predict_image(img)` | `predict.py` | RGB array to `{breed, confidence}` |

## Auth client (`frontend/src/api/AuthClient.js`)
| Method | Purpose |
|---|---|
| `constructor({baseUrl, onAuthChange})` | Set up client; access token held in memory |
| `_call(path, options)` | Shared request and error handling |
| `_setSession(data)` | Store token and user, notify listener |
| `register`, `login`, `logout`, `logoutAll` | Account and session actions |
| `init`, `refresh` | Restore or renew session from the cookie |
| `me` | Current user |
| `resendVerification`, `verifyEmail` | Email verification |
| `forgotPassword`, `resetPassword`, `changePassword` | Password actions |
| `setup2FA`, `enable2FA`, `disable2FA` | Two-factor authentication |
| `authFetch(url, init)` | Authorised fetch, retries once after a 401 |

## Context and pages
| Function | File | Purpose |
|---|---|---|
| `AuthProvider`, `useAuth`, `refreshUser` | `auth/AuthContext.jsx` | Share auth state |
| `App` | `App.jsx` | Routes |
| `Home` | `pages/Home.jsx` | Upload and result screen |
| `predict`, `resetPrediction`, `showToast` | `pages/Home.jsx` | Call API, clear result, notify |
| `History`, `loadHistory` | `pages/History.jsx` | Fetch, filter, paginate |
| `Store`, `TeamPage` | `pages/` | Informational pages |
| `Login`, `submit`, `resend` | `pages/Login.jsx` | Unused (not routed) |
| `Register`, `submit` | `pages/Register.jsx` | Unused (not routed) |

## Components (`frontend/src/components/`)
| Component | Purpose / helpers |
|---|---|
| `UploadCard` | File input; `handleFile`, `openFilePicker`, `openCamera` |
| `ImagePreview` | Preview; `removeImage` |
| `HistoryCard` | One record; `formatDate`; optional `onDelete` |
| `SearchBar`, `FilterBar`, `Pagination` | History controls (`previousPage`, `nextPage`) |
| `StatsCards`, `ProgressBar` | History summary and confidence bar |
| `EmptyState`, `LoadingSkeleton`, `Spinner`, `Toast` | UI states |
| `NavBar`, `Hero`, `Footer` | Layout |
| `FeatureCards`, `DailyTip`, `StatCard` | Upcoming features and tip |
| `ProjectInfo`, `PredictionAd` | Project details and promo block |
| `ProtectedRoute` | Route guard, unused |
