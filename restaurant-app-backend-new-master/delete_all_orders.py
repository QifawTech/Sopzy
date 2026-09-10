import asyncio
import sys
sys.path.insert(0, ".")

from motor.motor_asyncio import AsyncIOMotorClient
from app.core.config import get_settings

async def main():
    settings = get_settings()
    client = AsyncIOMotorClient(settings.mongodb_string)
    db = client[settings.database_name]

    print('--- BEFORE ---')
    orders_count = await db.orders.count_documents({})
    print(f'Orders total: {orders_count}')

    print()
    print('Deleting ALL orders...')

    result = await db.orders.delete_many({})
    print(f'Deleted {result.deleted_count} order(s)')

    print()
    print('--- AFTER ---')
    orders_count = await db.orders.count_documents({})
    print(f'Orders total: {orders_count}')

    client.close()

asyncio.run(main())
