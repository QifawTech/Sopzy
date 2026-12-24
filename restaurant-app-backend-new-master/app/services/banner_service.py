from datetime import UTC, datetime

from beanie import PydanticObjectId
from fastapi import HTTPException

from app.models.database import Banner, MenuItem, Store, User
from app.models.schemas import BannerCreate, BannerUpdate
from app.services.media_service import cleanup_media_url
from app.utils.images import reject_inline_image


def _is_super(user: User) -> bool:
    return bool(user.is_super_admin)


async def _resolve_store_oid(store_id: str) -> PydanticObjectId:
    store: Store | None = None
    try:
        store = await Store.find_one(Store.id == PydanticObjectId(store_id))
    except Exception:
        store = None
    if not store:
        store = await Store.find_one(Store.store_id == store_id)
    if not store:
        raise HTTPException(status_code=404, detail="Invalid Store")
    return store.id  # type: ignore[return-value]


async def _check_item(item_id: str | None, store_oid: PydanticObjectId | None) -> PydanticObjectId | None:
    if not item_id:
        return None
    try:
        item = await MenuItem.get(PydanticObjectId(item_id))
    except Exception:
        item = None
    if item is None:
        raise HTTPException(status_code=404, detail="Menu item not found")
    if store_oid is not None and item.store != store_oid:
        raise HTTPException(
            status_code=400, detail="Item does not belong to this store",
        )
    return item.id  # type: ignore[return-value]


async def create_banner(data: BannerCreate, user: User) -> Banner:
    now = datetime.now(UTC)
    scope = data.scope or "store"
    if scope not in ("global", "store"):
        raise HTTPException(status_code=400, detail="Invalid scope")

    store_oid: PydanticObjectId | None = None
    if _is_super(user):
        if data.store:
            store_oid = await _resolve_store_oid(data.store)
    else:
        if not user.is_store_admin or not user.store:
            raise HTTPException(status_code=403, detail="Store admin access required")
        store_oid = user.store
        # Payment for store-owned global banners comes later. Allowed now.

    item_oid = await _check_item(data.menu_item, store_oid)
    reject_inline_image(data.image)
    banner = Banner(
        scope=scope,  # type: ignore[arg-type]
        store=store_oid,
        title=data.title.strip(),
        subtitle=data.subtitle.strip() if data.subtitle else None,
        image=data.image,
        menu_item=item_oid,
        active=data.active,
        created_at=now,
        updated_at=now,
    )
    await banner.insert()
    return banner


async def list_admin_banners(
    scope: str | None,
    store_id: str | None,
    user: User,
    limit: int = 100,
    skip: int = 0,
) -> tuple[list[Banner], int]:
    filters: dict[str, object] = {}
    if scope in ("global", "store"):
        filters["scope"] = scope
    if _is_super(user):
        if store_id:
            filters["store"] = await _resolve_store_oid(store_id)
    else:
        if not user.is_store_admin or not user.store:
            raise HTTPException(status_code=403, detail="Store admin access required")
        filters["store"] = user.store
    query = Banner.find(filters)
    total = await query.count()
    items = await query.sort("-updated_at").skip(skip).limit(limit).to_list()
    return items, total


async def public_global_banners(limit: int = 20) -> list[Banner]:
    return (
        await Banner.find(Banner.scope == "global", Banner.active == True)  # noqa: E712
        .sort("-updated_at")
        .limit(limit)
        .to_list()
    )


async def public_store_banners(store_id: str, limit: int = 20) -> list[Banner]:
    store_oid = await _resolve_store_oid(store_id)
    return (
        await Banner.find(
            Banner.scope == "store",
            Banner.store == store_oid,
            Banner.active == True,  # noqa: E712
        )
        .sort("-updated_at")
        .limit(limit)
        .to_list()
    )


async def public_store_gallery(store_id: str, limit: int = 5) -> list[Banner]:
    # Gallery retired. Home cards show top dishes now. Kept for old apps.
    return []


async def patch_banner(banner_id: str, updates: BannerUpdate, user: User) -> Banner:
    try:
        banner = await Banner.get(PydanticObjectId(banner_id))
    except Exception:
        banner = None
    if banner is None:
        raise HTTPException(status_code=404, detail="Banner not found")
    if not _is_super(user):
        if not user.is_store_admin or not user.store or banner.store != user.store:
            raise HTTPException(status_code=403, detail="Not authorized for this banner")

    old_image = banner.image
    update_data = updates.model_dump(exclude_unset=True, exclude_none=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No valid fields to update")
    if "menu_item" in update_data:
        item_oid = await _check_item(update_data["menu_item"], banner.store)
        update_data["menu_item"] = item_oid
    if "image" in update_data:
        reject_inline_image(update_data["image"])
    if "title" in update_data:
        update_data["title"] = update_data["title"].strip()
    for key, value in update_data.items():
        setattr(banner, key, value)
    banner.updated_at = datetime.now(UTC)
    await banner.save()
    if old_image != banner.image:
        await cleanup_media_url(old_image)
    return banner


async def delete_banner(banner_id: str, user: User) -> None:
    try:
        banner = await Banner.get(PydanticObjectId(banner_id))
    except Exception:
        banner = None
    if banner is None:
        raise HTTPException(status_code=404, detail="Banner not found")
    if not _is_super(user):
        if not user.is_store_admin or not user.store or banner.store != user.store:
            raise HTTPException(status_code=403, detail="Not authorized for this banner")
    image = banner.image
    await banner.delete()
    await cleanup_media_url(image)


async def to_public_dict(banner: Banner) -> dict[str, object]:
    store_name: str | None = None
    store_logo: str | None = None
    if banner.store is not None:
        store = await Store.find_one(Store.id == banner.store)
        if store is not None:
            store_name = store.name
            store_logo = store.logo
    return {
        "id": str(banner.id),
        "scope": banner.scope,
        "title": banner.title,
        "subtitle": banner.subtitle,
        "image": banner.image,
        "store": str(banner.store) if banner.store is not None else None,
        "store_name": store_name,
        "store_logo": store_logo,
        "menu_item": str(banner.menu_item) if banner.menu_item is not None else None,
    }
