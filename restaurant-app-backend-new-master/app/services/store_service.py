from datetime import UTC, datetime
from typing import Any

from beanie import PydanticObjectId
from fastapi import HTTPException
from cryptography.fernet import Fernet

from app.core.config import Settings
from app.core.security import get_password_hash
from app.models.database import (
    Franchise,
    FranchiseCommissionSlab,
    PaymentConfig,
    Store,
    StoreSubscription,
    User,
)
from app.models.schemas import (
    PaymentConfigCreate,
    PaymentConfigUpdate,
    StoreCreate,
    StoreUpdate,
)
from app.services.franchise_service import validate_store_franchise_config
from app.services.media_service import cleanup_media_url
from app.services.subscription_service import create_subscription
from app.utils.qr_code import generate_qr_code, generate_store_id


async def validate_store_uniqueness(
    name: str,
    email: str | None,
    admin_username: str,
    store_id: str,
) -> None:
    if await Store.find_one(Store.name == name):
        raise HTTPException(
            status_code=400,
            detail="A store with the same name already exists.",
        )
    if email and await Store.find_one(Store.email == email):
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
    *,
    allow_franchise: bool = True,
) -> tuple[Store, User, StoreSubscription]:
    if not allow_franchise and (
        store_data.franchise_id
        or store_data.franchise_commission_type
        or store_data.franchise_commission_percent is not None
        or store_data.franchise_commission_slabs
    ):
        raise HTTPException(
            status_code=403,
            detail="Only super admin can assign a franchise or commission settings",
        )
    franchise_oid, commission_type, commission_percent, commission_slabs = (
        await validate_store_franchise_config(
            store_data.franchise_id if allow_franchise else None,
            store_data.franchise_commission_type if allow_franchise else None,
            store_data.franchise_commission_percent if allow_franchise else None,
            store_data.franchise_commission_slabs if allow_franchise else None,
        )
    )
    store_id = generate_store_id(store_data.name)
    store_data.email = (store_data.email or "").strip() or None
    store_data.gstin = (store_data.gstin or "").strip() or None
    store_data.fssai_number = (store_data.fssai_number or "").strip() or None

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
        store_data.email = (store_data.email or "").strip() or None
        store_data.gstin = (store_data.gstin or "").strip() or None
        store_data.fssai_number = (store_data.fssai_number or "").strip() or None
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
        franchise_id=franchise_oid,
        franchise_commission_type=commission_type,
        franchise_commission_percent=commission_percent,
        franchise_commission_slabs=commission_slabs,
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
        email=store_data.email or f"{store_id or 'store'}@store.internal",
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


async def get_stores(
    limit: int = 100, skip: int = 0, search: str | None = None
) -> tuple[list[Store], int]:
    wanted = (search or "").strip().lower()
    if not wanted:
        query = Store.find()
        total = await query.count()
        items = await query.skip(skip).limit(limit).to_list()
        return items, total

    stores = await Store.find_all().to_list()
    franchises = await Franchise.find_all().to_list()
    franchise_names = {franchise.id: (franchise.name or "").lower() for franchise in franchises}
    matched = [
        store
        for store in stores
        if wanted in (store.name or "").lower()
        or wanted in (store.store_id or "").lower()
        or wanted in (store.phone or "").lower()
        or wanted in franchise_names.get(store.franchise_id, "")
    ]
    return matched[skip : skip + limit], len(matched)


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


_SUPER_ADMIN_ONLY_FIELDS = (
    "gstin",
    "fssai_number",
    "gst_reports_enabled",
    "settlements_enabled",
    "sopzy_orders_enabled",
    "pages_enabled",
    "franchise_id",
    "franchise_commission_type",
    "franchise_commission_percent",
    "franchise_commission_slabs",
)


def _comparable(value: Any) -> Any:
    if hasattr(value, "model_dump"):
        return value.model_dump()
    if isinstance(value, list):
        return [_comparable(v) for v in value]
    return value


def _guard_tax_ids(
    existing_store: Store, update_data: dict[str, Any], allow_tax_ids: bool
) -> None:
    if allow_tax_ids:
        return
    for key in _SUPER_ADMIN_ONLY_FIELDS:
        if key not in update_data:
            continue
        new_value = update_data[key]
        old_value = getattr(existing_store, key)
        if key in ("gstin", "fssai_number"):
            new_value = new_value or None
            old_value = old_value or None
        if key == "franchise_id":
            new_value = str(new_value) if new_value else None
            old_value = str(old_value) if old_value else None
        if _comparable(new_value) != _comparable(old_value):
            raise HTTPException(
                status_code=403,
                detail="Only super admin can edit GSTIN, FSSAI number, sidebar visibility, or franchise settings.",
            )


async def update_store(
    store_id: str, item: Store, *, allow_tax_ids: bool = True
) -> Store:
    existing_store = await Store.find_one(Store.id == PydanticObjectId(store_id))
    if not existing_store:
        raise HTTPException(status_code=404, detail="Store not found")

    old_logo = existing_store.logo
    if item.admin_password:
        item.admin_password = get_password_hash(item.admin_password)

    update_data = item.model_dump(exclude_unset=True, exclude={"id"})
    _guard_tax_ids(existing_store, update_data, allow_tax_ids)
    for key, value in update_data.items():
        setattr(existing_store, key, value)
    await existing_store.save()
    if old_logo != existing_store.logo:
        await cleanup_media_url(old_logo)

    return existing_store


async def patch_store(
    store_id: str, updates: StoreUpdate, *, allow_tax_ids: bool = True
) -> Store:
    existing_store = await Store.find_one(Store.id == PydanticObjectId(store_id))
    if not existing_store:
        raise HTTPException(status_code=404, detail="Store not found")

    old_logo = existing_store.logo
    raw_updates = updates.model_dump(exclude_unset=True)
    update_data = updates.model_dump(exclude_unset=True, exclude_none=True)
    if "franchise_id" in raw_updates:
        update_data["franchise_id"] = raw_updates["franchise_id"]
    if not update_data:
        raise HTTPException(status_code=400, detail="No valid fields to update")

    _guard_tax_ids(existing_store, update_data, allow_tax_ids)

    franchise_keys = {
        "franchise_id",
        "franchise_commission_type",
        "franchise_commission_percent",
        "franchise_commission_slabs",
    }
    if franchise_keys & set(update_data.keys()):
        raw_franchise_id = update_data.get(
            "franchise_id", existing_store.franchise_id
        )
        if raw_franchise_id in (None, ""):
            update_data["franchise_id"] = None
            update_data["franchise_commission_type"] = None
            update_data["franchise_commission_percent"] = 0.0
            update_data["franchise_commission_slabs"] = []
        else:
            raw_type = update_data.get(
                "franchise_commission_type",
                existing_store.franchise_commission_type,
            )
            raw_percent = update_data.get(
                "franchise_commission_percent",
                existing_store.franchise_commission_percent,
            )
            raw_slabs = update_data.get(
                "franchise_commission_slabs",
                existing_store.franchise_commission_slabs or [],
            )
            normalized_slabs = [
                s
                if isinstance(s, FranchiseCommissionSlab)
                else FranchiseCommissionSlab(**s)
                for s in raw_slabs
            ]
            fid, ctype, pct, slabs = await validate_store_franchise_config(
                str(raw_franchise_id), raw_type, raw_percent, normalized_slabs
            )
            update_data["franchise_id"] = fid
            update_data["franchise_commission_type"] = ctype
            update_data["franchise_commission_percent"] = pct
            update_data["franchise_commission_slabs"] = slabs

    if update_data.get("admin_password"):
        update_data["admin_password"] = get_password_hash(update_data["admin_password"])

    for key, value in update_data.items():
        setattr(existing_store, key, value)
    await existing_store.save()
    if old_logo != existing_store.logo:
        await cleanup_media_url(old_logo)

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


async def reset_store_admin_password(store_id: str, new_password: str) -> dict[str, str]:
    store = await get_store(store_id)
    admin_users = await User.find(
        User.store == store.id, User.is_store_admin == True  # noqa: E712
    ).to_list()
    if not admin_users:
        raise HTTPException(status_code=404, detail="Store admin user not found")

    hashed = get_password_hash(new_password)
    now = datetime.now(UTC)
    for admin in admin_users:
        admin.password_hash = hashed
        admin.refresh_token_hash = None
        admin.refresh_token_expires = None
        admin.updated_at = now
        await admin.save()

    settings = Settings()
    fernet = Fernet(settings.fernet_key.encode())
    store.admin_password = fernet.encrypt(new_password.encode()).decode()
    store.updated_at = now
    await store.save()
    return {"message": "Store admin password reset successfully"}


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
    users_to_delete = await User.find(User.store == store_oid).to_list()
    media_urls = {user.profile_image for user in users_to_delete if user.profile_image}
    if store.logo:
        media_urls.add(store.logo)
    await store.delete()
    await User.find(User.store == store_oid).delete()
    for media_url in media_urls:
        await cleanup_media_url(media_url)
    return {"message": "Store and associated admin user deleted", "id": str(store_oid)}
