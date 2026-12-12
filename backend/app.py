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
