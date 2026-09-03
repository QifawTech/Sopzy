from datetime import UTC, datetime

from beanie import PydanticObjectId
from fastapi import HTTPException
from pymongo.errors import DuplicateKeyError

from app.models.database import Store, TheatreScreen, User
from app.models.schemas import TheatreScreenCreate, TheatreScreenUpdate

THEATRE_STORE_TYPE = "theatre"


async def _resolve_store(store_id: str) -> Store:
    store: Store | None = None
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


def _ensure_store_admin_owns(user: User, store_oid: PydanticObjectId) -> None:
    if user.is_super_admin:
        return
    if user.store != store_oid:
        raise HTTPException(
            status_code=403,
            detail="You do not have permission to manage screens for this store",
        )


def _ensure_theatre_store(store: Store) -> None:
    if store.type != THEATRE_STORE_TYPE:
        raise HTTPException(
            status_code=400,
            detail="Screens can only be configured for theatre stores",
        )


async def list_admin_screens(
    store_id: str,
    current_user: User,
    limit: int = 10,
    skip: int = 0,
    status: bool | None = None,
) -> tuple[list[TheatreScreen], int]:
    store = await _resolve_store(store_id)
    _ensure_store_admin_owns(current_user, store.id)  # type: ignore[arg-type]

    filters: dict[str, object] = {"store": store.id}
    if status is not None:
        filters["status"] = status

    query = TheatreScreen.find(filters)
    total = await query.count()
    items = await query.sort("+name").skip(skip).limit(limit).to_list()
    return items, total


async def list_public_screens(store_id: str) -> list[TheatreScreen]:
    store = await _resolve_store(store_id)
    return (
        await TheatreScreen.find(
            TheatreScreen.store == store.id,
            TheatreScreen.status == True,  # noqa: E712
        )
        .sort("+name")
        .to_list()
    )


async def create_screen(
    store_id: str, data: TheatreScreenCreate, current_user: User
) -> TheatreScreen:
    store = await _resolve_store(store_id)
    _ensure_store_admin_owns(current_user, store.id)  # type: ignore[arg-type]
    _ensure_theatre_store(store)

    now = datetime.now(UTC)
    screen = TheatreScreen(
        store=store.id,
        name=data.name.strip(),
        status=data.status,
        created_at=now,
        updated_at=now,
    )
    try:
        await screen.insert()
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=400,
            detail=f"A screen named '{screen.name}' already exists for this store",
        ) from exc
    return screen


async def patch_screen(
    screen_id: str, updates: TheatreScreenUpdate, current_user: User
) -> TheatreScreen:
    existing = await TheatreScreen.find_one(
        TheatreScreen.id == PydanticObjectId(screen_id)
    )
    if not existing:
        raise HTTPException(status_code=404, detail="Screen not found")
    _ensure_store_admin_owns(current_user, existing.store)

    update_data = updates.model_dump(exclude_unset=True, exclude_none=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No valid fields to update")

    if "name" in update_data:
        update_data["name"] = update_data["name"].strip()

    for key, value in update_data.items():
        setattr(existing, key, value)
    existing.updated_at = datetime.now(UTC)
    try:
        await existing.save()
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=400,
            detail=f"A screen named '{existing.name}' already exists for this store",
        ) from exc
    return existing


async def delete_screen(screen_id: str, current_user: User) -> None:
    existing = await TheatreScreen.find_one(
        TheatreScreen.id == PydanticObjectId(screen_id)
    )
    if not existing:
        raise HTTPException(status_code=404, detail="Screen not found")
    _ensure_store_admin_owns(current_user, existing.store)
    await existing.delete()
