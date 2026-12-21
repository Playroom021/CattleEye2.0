# Development Log

## State on 21 December 2026 (from the code)
- Done: prediction, Cloudinary storage, MongoDB history, search, date filter, pagination, camera input.
- In progress: authentication.
- Not started in code: history deletion, analytics, automated tests.

## Known issues
| Issue | Where |
|---|---|
| CORS blocks the local frontend | `backend/app.py` |
| Unused auth files import missing modules | `Login.jsx`, `Register.jsx`, `ProtectedRoute.jsx` |
| No upload validation or error handling; temp files can remain | `backend/app.py` |
| Date filter can be off by a day | `createdAt` handling |
| `/history` is public and unpaginated | `backend/app.py` |
| Model file is stored twice (about 29 MB each) | `model/`, `backend/models/` |

## Entries
| Date | Author | Change |
|---|---|---|
| 2026-12-21 | | Added `docs/` |
