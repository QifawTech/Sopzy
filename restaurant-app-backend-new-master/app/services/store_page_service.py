from datetime import UTC, datetime

from beanie import PydanticObjectId
from fastapi import HTTPException
from pymongo.errors import DuplicateKeyError

from app.models.database import Store, StorePage, User
from app.models.schemas import StorePageCreate, StorePageUpdate
from app.utils.html_sanitize import sanitize_page_html
from app.utils.slug import is_reserved_slug, slugify


async def _resolve_store_oid(store_id: str) -> PydanticObjectId:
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
    return store.id  # type: ignore[return-value]


def _ensure_store_admin_owns(user: User, store_oid: PydanticObjectId) -> None:
    if user.is_super_admin:
        return
    if user.store != store_oid:
        raise HTTPException(
            status_code=403,
            detail="You do not have permission to manage pages for this store",
        )


def _build_slug(title: str, provided: str | None) -> str:
    candidate = provided.strip().lower() if provided else slugify(title)
    if not candidate:
        raise HTTPException(
            status_code=400,
            detail=(
                "Slug could not be generated from title;"
                " please provide one explicitly"
            ),
        )
    if is_reserved_slug(candidate):
        raise HTTPException(
            status_code=400,
            detail=f"Slug '{candidate}' is reserved and cannot be used",
        )
    return candidate


async def list_admin_pages(
    store_id: str,
    current_user: User,
    limit: int = 10,
    skip: int = 0,
    status: bool | None = None,
) -> tuple[list[StorePage], int]:
    store_oid = await _resolve_store_oid(store_id)
    _ensure_store_admin_owns(current_user, store_oid)

    filters: dict[str, object] = {"store": store_oid}
    if status is not None:
        filters["status"] = status

    query = StorePage.find(filters)
    total = await query.count()
    items = await query.sort("-updated_at").skip(skip).limit(limit).to_list()
    return items, total


async def list_public_pages(store_id: str) -> list[StorePage]:
    store_oid = await _resolve_store_oid(store_id)
    return (
        await StorePage.find(
            StorePage.store == store_oid,
            StorePage.status == True,  # noqa: E712
        )
        .sort("+title")
        .to_list()
    )


async def get_public_page_by_slug(store_id: str, slug: str) -> StorePage:
    store_oid = await _resolve_store_oid(store_id)
    page = await StorePage.find_one(
        StorePage.store == store_oid,
        StorePage.slug == slug.lower(),
        StorePage.status == True,  # noqa: E712
    )
    if not page:
        raise HTTPException(status_code=404, detail="Page not found")
    return page


async def create_page(
    store_id: str, data: StorePageCreate, current_user: User
) -> StorePage:
    store_oid = await _resolve_store_oid(store_id)
    _ensure_store_admin_owns(current_user, store_oid)

    slug = _build_slug(data.title, data.slug)
    now = datetime.now(UTC)
    page = StorePage(
        store=store_oid,
        title=data.title.strip(),
        slug=slug,
        content=sanitize_page_html(data.content),
        status=data.status,
        created_at=now,
        updated_at=now,
    )
    try:
        await page.insert()
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=400,
            detail=f"A page with slug '{slug}' already exists for this store",
        ) from exc
    return page


async def patch_page(
    page_id: str, updates: StorePageUpdate, current_user: User
) -> StorePage:
    existing = await StorePage.find_one(StorePage.id == PydanticObjectId(page_id))
    if not existing:
        raise HTTPException(status_code=404, detail="Page not found")
    _ensure_store_admin_owns(current_user, existing.store)

    update_data = updates.model_dump(exclude_unset=True, exclude_none=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No valid fields to update")

    if "title" in update_data:
        update_data["title"] = update_data["title"].strip()
    if "slug" in update_data:
        update_data["slug"] = _build_slug(
            update_data.get("title", existing.title), update_data["slug"]
        )
    if "content" in update_data:
        update_data["content"] = sanitize_page_html(update_data["content"])

    for key, value in update_data.items():
        setattr(existing, key, value)
    existing.updated_at = datetime.now(UTC)
    try:
        await existing.save()
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=400,
            detail=f"A page with slug '{existing.slug}' already exists for this store",
        ) from exc
    return existing


async def delete_page(page_id: str, current_user: User) -> None:
    existing = await StorePage.find_one(StorePage.id == PydanticObjectId(page_id))
    if not existing:
        raise HTTPException(status_code=404, detail="Page not found")
    _ensure_store_admin_owns(current_user, existing.store)
    await existing.delete()
