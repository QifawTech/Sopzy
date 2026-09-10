import asyncio
import sys
sys.path.insert(0, ".")
from motor.motor_asyncio import AsyncIOMotorClient
from app.core.config import get_settings

async def main():
    settings = get_settings()
    client = AsyncIOMotorClient(settings.mongodb_string)
    db = client[settings.database_name]

    print("--- REMAINING USERS ---")
    users = await db.users.find().to_list(None)
    for u in users:
        print(f'  {u.get("email")} | {u.get("username")} | role={u.get("role")} | super={u.get("is_super_admin")} | store_admin={u.get("is_store_admin")}')

    print()
    print("--- REMAINING DELIVERY PARTNERS ---")
    partners = await db.delivery_partners.find().to_list(None)
    for p in partners:
        print(f'  {p.get("name")} | {p.get("email")}')

    client.close()

asyncio.run(main())