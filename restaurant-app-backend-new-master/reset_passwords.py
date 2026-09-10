import asyncio
import sys
sys.path.insert(0, ".")

from motor.motor_asyncio import AsyncIOMotorClient
from app.core.config import get_settings
from app.core.security import get_password_hash

async def main():
    settings = get_settings()
    client = AsyncIOMotorClient(settings.mongodb_string)
    db = client[settings.database_name]

    new_password = "Sopzy@123"
    hashed = get_password_hash(new_password)

    print(f"Resetting all user passwords to: {new_password}")

    users = await db.users.find().to_list(None)

    for u in users:
        await db.users.update_one(
            {"_id": u["_id"]},
            {"$set": {"password_hash": hashed}}
        )
        print(f'  Reset: {u.get("email")} ({u.get("role")})')

    print(f"\nDone! {len(users)} users updated.")
    print(f"Use password: {new_password} to login.")

    client.close()

asyncio.run(main())