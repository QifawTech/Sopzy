from collections.abc import AsyncIterator

import motor.motor_asyncio
import pytest_asyncio
from beanie import init_beanie
from httpx import ASGITransport, AsyncClient

from app.core.config import get_settings
from app.core.security import create_access_token, get_password_hash
from app.main import app
from app.models.database import (
    MenuCategory,
    MenuItem,
    Order,
    PaymentConfig,
    Quote,
    Store,
    StorePage,
    StoreSubscription,
    SubscriptionPlan,
    TheatreScreen,
    User,
)

TEST_DB_NAME = "restaurant_app_test"


@pytest_asyncio.fixture
async def db() -> AsyncIterator[motor.motor_asyncio.AsyncIOMotorDatabase]:
    settings = get_settings()
    client = motor.motor_asyncio.AsyncIOMotorClient(
        settings.mongodb_string, uuidRepresentation="standard"
    )
    test_db = client[TEST_DB_NAME]

    await init_beanie(
        database=test_db,
        document_models=[
            User,
            Store,
            MenuItem,
            MenuCategory,
            Quote,
            Order,
            SubscriptionPlan,
            PaymentConfig,
            StoreSubscription,
            StorePage,
            TheatreScreen,
        ],
    )

    yield test_db

    await client.drop_database(TEST_DB_NAME)
    client.close()


@pytest_asyncio.fixture
async def client(
    db: motor.motor_asyncio.AsyncIOMotorDatabase,
) -> AsyncIterator[AsyncClient]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


@pytest_asyncio.fixture
async def super_admin_token(client: AsyncClient) -> str:
    settings = get_settings()
    user = User(
        email="superadmin@test.com",
        username="superadmin",
        password_hash=get_password_hash("testpass12345"),
        is_active=True,
        is_super_admin=True,
    )
    await user.insert()
    token = create_access_token(
        subject=str(user.id),
        secret=settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
        expires_minutes=settings.access_token_expire_minutes,
    )
    return token
