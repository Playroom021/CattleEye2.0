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
