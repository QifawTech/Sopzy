from datetime import UTC, datetime

from beanie import PydanticObjectId
from fastapi import HTTPException
from cryptography.fernet import Fernet

from app.core.config import Settings
from app.core.security import get_password_hash
from app.models.database import PaymentConfig, Store, StoreSubscription, User
from app.models.schemas import (
    PaymentConfigCreate,
    PaymentConfigUpdate,
    StoreCreate,
    StoreUpdate,
)
from app.services.subscription_service import create_subscription
from app.utils.qr_code import generate_qr_code, generate_store_id


async def validate_store_uniqueness(
    name: str,
    email: str,
    admin_username: str,
    store_id: str,
) -> None:
    if await Store.find_one(Store.name == name):
        raise HTTPException(
            status_code=400,
            detail="A store with the same name already exists.",
        )
    if await Store.find_one(Store.email == email):
        raise HTTPException(
            status_code=400,
            detail="A store with the same email already exists.",
        )
    if await Store.find_one(Store.admin_username == admin_username):
        raise HTTPException(
            status_code=400,
            detail="A store with the same admin username already exists.",
        )
    if await Store.find_one(Store.store_id == store_id):
        raise HTTPException(
            status_code=400,
            detail=f"A store with the same store ID '{store_id}' already exists.",
        )


async def create_store(
    store_data: StoreCreate,
    frontend_url: str,
    plan_slug: str = "basic",
    billing_cycle: str = "monthly",
) -> tuple[Store, User, StoreSubscription]:
    store_id = generate_store_id(store_data.name)

    await validate_store_uniqueness(
        name=store_data.name,
        email=store_data.email,
        admin_username=store_data.admin_username,
        store_id=store_id,
    )

    join_code = (getattr(store_data, "court_code", None) or "").strip().upper()
    join_hall = None
    if join_code and store_data.type != "food_court":
        join_hall = await Store.find_one(
            Store.type == "food_court", Store.court_code == join_code
        )
        if join_hall is None:
            raise HTTPException(status_code=400, detail="Invalid food court code")
        # Counter join: short form. Hall details inherited.
        if not store_data.address:
            store_data.address = join_hall.address
        if not store_data.gstin:
            store_data.gstin = join_hall.gstin
        if not store_data.fssai_number:
            store_data.fssai_number = join_hall.fssai_number or ""
    hashed_password = get_password_hash(store_data.admin_password)
    now = datetime.now(UTC)

    settings = Settings()
    fernet = Fernet(settings.fernet_key.encode())
    encrypted_password = fernet.encrypt(store_data.admin_password.encode()).decode()

    store = Store(
        name=store_data.name,
        store_id=store_id,
        email=store_data.email,
        address=store_data.address,
        phone=store_data.phone,
        gstin=store_data.gstin,
        fssai_number=store_data.fssai_number,
        logo=store_data.logo,
        type=store_data.type,
        admin_username=store_data.admin_username,
        admin_password=encrypted_password,
        status=store_data.status,
        pos_enabled=store_data.pos_enabled,
        lat=store_data.lat,
        lng=store_data.lng,
        created_at=now,
        updated_at=now,
    )
    if store_data.type == "food_court":
        import secrets

        store.court_code = f"FC-{secrets.token_hex(2).upper()}"
    join_code = (getattr(store_data, "court_code", None) or "").strip().upper()
    if join_code and store_data.type != "food_court":
        hall = await Store.find_one(
            Store.type == "food_court", Store.court_code == join_code
        )
        if hall is None:
            raise HTTPException(status_code=400, detail="Invalid food court code")
        store.food_court_id = hall.id
        store.approval = "pending"
    await store.insert()

    store_url = f"{frontend_url}/shop/{store.store_id}"
    store.store_url = store_url
    store.qr_code = generate_qr_code(store_url)
    await store.save()

    admin_user = User(
        username=store_data.admin_username,
        email=store_data.email,
        password_hash=hashed_password,
        is_store_admin=True,
        is_super_admin=False,
        store=store.id,
        created_at=now,
    )
    await admin_user.insert()

    subscription = await create_subscription(
        store=store,
        plan_slug=plan_slug,
        billing_cycle=billing_cycle,
    )

    return store, admin_user, subscription


async def get_stores(limit: int = 100, skip: int = 0) -> tuple[list[Store], int]:
    query = Store.find()
    total = await query.count()
    items = await query.skip(skip).limit(limit).to_list()
    return items, total


async def get_store(store_id: str) -> Store:
    try:
        oid = PydanticObjectId(store_id)
        store = await Store.find_one(Store.id == oid)
    except Exception:
        store = None

    if not store:
        store = await Store.find_one(Store.store_id == store_id)

    if not store:
        raise HTTPException(status_code=404, detail="Invalid Store")
    return store


async def update_store(store_id: str, item: Store) -> Store:
    existing_store = await Store.find_one(Store.id == PydanticObjectId(store_id))
    if not existing_store:
        raise HTTPException(status_code=404, detail="Store not found")

    if item.admin_password:
        item.admin_password = get_password_hash(item.admin_password)

    update_data = item.model_dump(exclude_unset=True, exclude={"id"})
    for key, value in update_data.items():
        setattr(existing_store, key, value)
    await existing_store.save()

    return existing_store


async def patch_store(store_id: str, updates: StoreUpdate) -> Store:
    existing_store = await Store.find_one(Store.id == PydanticObjectId(store_id))
    if not existing_store:
        raise HTTPException(status_code=404, detail="Store not found")

    update_data = updates.model_dump(exclude_unset=True, exclude_none=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No valid fields to update")

    if update_data.get("admin_password"):
        update_data["admin_password"] = get_password_hash(update_data["admin_password"])

    for key, value in update_data.items():
        setattr(existing_store, key, value)
    await existing_store.save()

    return existing_store


async def get_payment_config(store_id: str) -> PaymentConfig | None:
    store = await Store.find_one(Store.id == PydanticObjectId(store_id))
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")
    return await PaymentConfig.find_one(PaymentConfig.store == store.id)


async def create_payment_config(
    store_id: str, config: PaymentConfigCreate
) -> PaymentConfig:
    store = await Store.find_one(Store.id == PydanticObjectId(store_id))
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")

    existing = await PaymentConfig.find_one(PaymentConfig.store == store.id)
    if existing:
        raise HTTPException(
            status_code=400,
            detail="Payment configuration already exists for this store",
        )

    payment_config = PaymentConfig(
        store=store.id,
        **config.model_dump(),
    )
    await payment_config.insert()
    return payment_config


async def update_payment_config(
    store_id: str, config: PaymentConfigUpdate
) -> PaymentConfig:
    store = await Store.find_one(Store.id == PydanticObjectId(store_id))
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")

    existing = await PaymentConfig.find_one(PaymentConfig.store == store.id)

    update_data = config.model_dump(exclude_unset=True, exclude_none=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No valid fields to update")

    if not existing:
        payment_config = PaymentConfig(store=store.id, **update_data)
        await payment_config.insert()
        return payment_config

    for key, value in update_data.items():
        setattr(existing, key, value)
    await existing.save()
    return existing


async def get_store_credentials(store_id: str) -> dict[str, str]:
    store = await get_store(store_id)
    settings = Settings()
    fernet = Fernet(settings.fernet_key.encode())
    try:
        decrypted_password = fernet.decrypt(store.admin_password.encode()).decode()
    except Exception:
        decrypted_password = store.admin_password
    return {
        "admin_username": store.admin_username,
        "admin_password": decrypted_password,
    }


async def delete_store(store_id: str) -> dict[str, str]:
    store = await get_store(store_id)
    store_oid = store.id
    await store.delete()
    await User.find(User.store == store_oid).delete()
    return {"message": "Store and associated admin user deleted", "id": str(store_oid)}
