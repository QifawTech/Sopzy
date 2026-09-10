import asyncio
import sys
sys.path.insert(0, ".")
from datetime import UTC, datetime
from beanie import init_beanie
from motor.motor_asyncio import AsyncIOMotorClient
from app.core.config import get_settings
from app.core.security import get_password_hash
from app.models.database import User, Store, DeliveryPartner

async def main():
    settings = get_settings()
    client = AsyncIOMotorClient(settings.mongodb_string)
    db = client[settings.database_name]

    # Initialize Beanie
    await init_beanie(database=db, document_models=[User, Store, DeliveryPartner])

    print(f"Connecting to {settings.mongodb_string} / db: {settings.database_name}")
    print()

    pwd = get_password_hash("Sopzy@123")

    # 1. Super Admin
    super_admin = User(
        email="admin@sopzy.in",
        username="admin",
        password_hash=pwd,
        is_active=True,
        is_super_admin=True,
        role="super_admin",
        created_at=datetime.now(UTC),
    )
    await super_admin.insert()
    print(f"Created super admin: {super_admin.email} / {super_admin.username}")

    # 2. Store + Store Admin
    store = Store(
        name="My Test Store",
        store_id="my-test-store",
        email="test@store.com",
        address="123 Main Street, Test City",
        phone="9876543210",
        gstin="22AAAAA0000A1Z5",
        type="restaurant",
        admin_username="storeadmin",
        admin_password=pwd,
        status=True,
        created_at=datetime.now(UTC),
        updated_at=datetime.now(UTC),
    )
    await store.insert()
    print(f"Created store: {store.name} (id: {store.id})")

    store_admin = User(
        email="test@store.com",
        username="storeadmin",
        password_hash=pwd,
        is_active=True,
        is_store_admin=True,
        role="store_admin",
        store=store.id,
        created_at=datetime.now(UTC),
    )
    await store_admin.insert()
    print(f"Created store admin: {store_admin.email} / {store_admin.username}")

    # 3. Customer
    customer = User(
        email="john@test.com",
        username="johncustomer",
        password_hash=pwd,
        is_active=True,
        role="customer",
        created_at=datetime.now(UTC),
    )
    await customer.insert()
    print(f"Created customer: {customer.email} / {customer.username}")

    print()
    print("=" * 50)
    print("All accounts created! Use these credentials:")
    print("=" * 50)
    print(f"  Super Admin:  username=admin          password=Sopzy@123")
    print(f"  Store Admin:  username=storeadmin     password=Sopzy@123")
    print(f"  Customer:     username=johncustomer   password=Sopzy@123")

    client.close()

asyncio.run(main())