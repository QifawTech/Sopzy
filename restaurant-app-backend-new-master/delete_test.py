import asyncio
import sys
import os
sys.path.insert(0, ".")

from motor.motor_asyncio import AsyncIOMotorClient
from app.core.config import get_settings

async def main():
    settings = get_settings()
    
    # Connect to MongoDB
    client = AsyncIOMotorClient(settings.mongodb_string)
    db = client[settings.database_name]
    
    print('--- BEFORE ---')
    users_count = await db.users.count_documents({})
    partners_count = await db.delivery_partners.count_documents({})
    print(f'Users total: {users_count}')
    print(f'Delivery Partners total: {partners_count}')
    
    print()
    print('Deleting test users and delivery partners...')
    
    # Test emails to delete
    test_emails = ['testcust@sopzy.com', 'testdriver@sopzy.com', 'testdriver2@sopzy.com',
                   'test@driver.com', 'ramesh@driver.com',
                   'superadmin@sopzy.com', 'super@sopzy.com']
    
    # Delete users
    for email in test_emails:
        result = await db.users.delete_many({"email": email})
        if result.deleted_count > 0:
            print(f'Deleted {result.deleted_count} user(s) with email: {email}')
            
    # Delete delivery partners (by email or by associated user emails)
    for email in test_emails:
        result = await db.delivery_partners.delete_many({"email": email})
        if result.deleted_count > 0:
            print(f'Deleted {result.deleted_count} delivery partner(s) with email: {email}')
    
    print()
    print('--- AFTER ---')
    users_count = await db.users.count_documents({})
    partners_count = await db.delivery_partners.count_documents({})
    print(f'Users total: {users_count}')
    print(f'Delivery Partners total: {partners_count}')
    
    client.close()

asyncio.run(main())