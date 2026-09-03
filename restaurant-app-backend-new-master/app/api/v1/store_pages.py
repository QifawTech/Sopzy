from typing import Any

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import get_current_store_admin
from app.models.database import StorePage, User
from app.models.schemas import (
    PaginatedResponse,
    StorePageAdminResponse,
    StorePageCreate,
    StorePagePublicResponse,
    StorePageUpdate,
)
from app.services.store_page_service import (
    create_page,
    delete_page,
    get_public_page_by_slug,
    list_admin_pages,
    list_public_pages,
    patch_page,
)

router = APIRouter()


def _to_admin_response(page: StorePage) -> StorePageAdminResponse:
    return StorePageAdminResponse(
        id=str(page.id),
        store=str(page.store),
        title=page.title,
        slug=page.slug,
        content=page.content,
        status=page.status,
        created_at=page.created_at,
        updated_at=page.updated_at,
    )


def _to_public_response(page: StorePage) -> StorePagePublicResponse:
    return StorePagePublicResponse(
        id=str(page.id),
        title=page.title,
        slug=page.slug,
        content=page.content,
        updated_at=page.updated_at,
    )


@router.get("/store-pages/store/{store_id}/admin")
async def list_store_pages_admin(
    store_id: str,
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    status: bool | None = Query(None),
    current_user: User = Depends(get_current_store_admin),
) -> PaginatedResponse[StorePageAdminResponse]:
    skip = (page - 1) * limit
    items, total = await list_admin_pages(
        store_id, current_user, limit=limit, skip=skip, status=status
    )
    return PaginatedResponse(
        items=[_to_admin_response(p) for p in items],
        total=total,
        page=page,
        limit=limit,
    )


@router.get("/store-pages/store/{store_id}/public")
async def list_store_pages_public(store_id: str) -> list[StorePagePublicResponse]:
    pages = await list_public_pages(store_id)
    return [_to_public_response(p) for p in pages]


@router.get("/store-pages/store/{store_id}/page/{slug}")
async def get_store_page_public(store_id: str, slug: str) -> StorePagePublicResponse:
    page = await get_public_page_by_slug(store_id, slug)
    return _to_public_response(page)


@router.post("/store-pages/store/{store_id}")
async def create_store_page(
    store_id: str,
    data: StorePageCreate,
    current_user: User = Depends(get_current_store_admin),
) -> dict[str, str]:
    page = await create_page(store_id, data, current_user)
    return {"id": str(page.id), "message": "Page created successfully"}


@router.patch("/store-pages/{page_id}")
async def patch_store_page(
    page_id: str,
    updates: StorePageUpdate,
    current_user: User = Depends(get_current_store_admin),
) -> dict[str, Any]:
    page = await patch_page(page_id, updates, current_user)
    update_data = updates.model_dump(exclude_unset=True, exclude_none=True)
    return {
        "message": "Page updated successfully",
        "page_id": str(page.id),
        "updated_fields": list(update_data.keys()),
    }


@router.delete("/store-pages/{page_id}")
async def delete_store_page(
    page_id: str,
    current_user: User = Depends(get_current_store_admin),
) -> dict[str, str]:
    await delete_page(page_id, current_user)
    return {"message": "Page deleted successfully", "page_id": page_id}
