# API Documentation

Source: `backend/app.py`. Local base URL `http://localhost:8000`, interactive reference at `/docs`.

No endpoint requires authentication. CORS allows only `https://cattle-eye2-0.vercel.app`.

## GET /
```json
{ "message": "CattleEye API Running" }
```

## GET /health
```json
{ "status": "healthy", "model": "loaded" }
```
The values are fixed. It does not check MongoDB or Cloudinary.

## POST /predict
`multipart/form-data` with one field, `file` (required).
```bash
curl -X POST http://localhost:8000/predict -F "file=@buffalo.jpg"
```
Response:
```json
{ "imageUrl": "https://res.cloudinary.com/...", "breed": "murrah", "confidence": 94.5 }
```
`confidence` is a percentage from 0 to 100.

| Status | Cause |
|---|---|
| 422 | `file` missing |
| 500 | Unreadable image, or a Cloudinary, model or database failure |

The backend checks neither file type nor size. A file is uploaded to Cloudinary before it is decoded, and the temporary file is left behind if a step fails.

## GET /history
No parameters. Returns every record, newest first. Search, date filtering and pagination happen in the browser.
```json
[{ "_id": "...", "imageUrl": "...", "breed": "murrah", "confidence": 94.5, "createdAt": "2026-12-21T07:30:00" }]
```
`createdAt` is UTC but has no timezone suffix, so the browser reads it as local time. The date filter can then be off by a day.
