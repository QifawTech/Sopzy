"""One-off move: base64 dish/banner photos -> S3 short links.

Reads menu_items + banners with data:image photos, shrinks to max 1024px
JPEG, uploads to menu/migrated/, writes back the public URL.
Safe to re-run: skips docs already on http.

Run: restaurant-app-backend-new-master/.venv/bin/python migrate_images_to_s3.py
"""

import asyncio
import base64
import io
import sys

import boto3
import motor.motor_asyncio
from PIL import Image

MONGO = "mongodb://localhost:27017"
DB = "stores_saas_app_v1"
BUCKET = "restaurant-app-menu-files"
REGION = "ap-south-2"
MAX_SIDE = 1024


def shrink_jpeg(raw: bytes) -> bytes:
    img = Image.open(io.BytesIO(raw)).convert("RGB")
    img.thumbnail((MAX_SIDE, MAX_SIDE))
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=82)
    return buf.getvalue()


async def migrate(db, s3, coll_name: str) -> tuple[int, int]:
    coll = db[coll_name]
    moved, skipped = 0, 0
    cursor = coll.find({"image": {"$regex": "^data:image"}})
    async for doc in cursor:
        name = doc.get("name") or doc.get("title") or str(doc["_id"])
        try:
            b64 = (doc["image"].split(",", 1)[-1])
            data = shrink_jpeg(base64.b64decode(b64))
            key = f"menu/migrated/{doc['_id']}.jpg"
            s3.put_object(
                Bucket=BUCKET,
                Key=key,
                Body=data,
                ContentType="image/jpeg",
            )
            url = f"https://{BUCKET}.s3.{REGION}.amazonaws.com/{key}"
            await coll.update_one(
                {"_id": doc["_id"]}, {"$set": {"image": url}}
            )
            print(f"moved [{coll_name}] {name} -> {len(data)//1024}KB")
            moved += 1
        except Exception as exc:  # noqa: BLE001 - keep going
            print(f"SKIP [{coll_name}] {name}: {exc}")
            skipped += 1
    return moved, skipped


async def main() -> int:
    client = motor.motor_asyncio.AsyncIOMotorClient(MONGO)
    db = client[DB]
    s3 = boto3.client("s3", region_name=REGION)
    total_moved, total_skipped = 0, 0
    for coll in ("menu_items", "banners"):
        moved, skipped = await migrate(db, s3, coll)
        total_moved += moved
        total_skipped += skipped
    print(f"done: moved={total_moved} skipped={total_skipped}")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
