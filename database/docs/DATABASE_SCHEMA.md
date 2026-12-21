# Database Schema

Database `cattleeye`, set up in `backend/database/db.py` using `MONGO_URL`.

## predictions
| Field | Type | Notes |
|---|---|---|
| `_id` | ObjectId | Automatic; returned as a string |
| `imageUrl` | string | Cloudinary secure URL |
| `breed` | string | One of the labels in `models/labels.json` |
| `confidence` | double | 0 to 100 |
| `createdAt` | date | UTC |

No indexes or validation are defined in code. Records are not linked to a user.

## users
The handle is declared but never read or written by this backend.
