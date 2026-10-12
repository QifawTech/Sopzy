from typing import Any

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import require_roles
from app.models.database import Banner, User
from app.models.schemas import (
    BannerAdminResponse,
    BannerCreate,
    BannerPublicResponse,
    BannerUpdate,
    PaginatedResponse,
)
from app.services.banner_service import (
    create_banner,
    delete_banner,
    list_admin_banners,
    patch_banner,
    public_global_banners,
    public_store_banners,
    public_store_gallery,
    to_public_dict,
)

router = APIRouter()


def _to_admin(b: Banner) -> BannerAdminResponse:
    return BannerAdminResponse(
        id=str(b.id),
        scope=b.scope,
        store=str(b.store) if b.store is not None else None,
        title=b.title,
        subtitle=b.subtitle,
        image=b.image,
        menu_item=str(b.menu_item) if b.menu_item is not None else None,
        active=b.active,
        created_at=b.created_at,
        updated_at=b.updated_at,
    )


@router.post("/banners")
async def create_banner_endpoint(
    data: BannerCreate,
    current_user: User = Depends(require_roles("store_admin", "super_admin")),
) -> dict[str, str]:
    banner = await create_banner(data, current_user)
    return {"id": str(banner.id), "message": "Banner created successfully"}


@router.get("/banners/admin")
async def list_banners_admin(
    scope: str | None = Query(None, pattern=r"^(global|store)$"),
    store_id: str | None = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(100, ge=1, le=100),
    current_user: User = Depends(require_roles("store_admin", "super_admin")),
) -> PaginatedResponse[BannerAdminResponse]:
    skip = (page - 1) * limit
    items, total = await list_admin_banners(scope, store_id, current_user, limit=limit, skip=skip)
    return PaginatedResponse(
        items=[_to_admin(b) for b in items], total=total, page=page, limit=limit
    )


@router.patch("/banners/{banner_id}")
async def patch_banner_endpoint(
    banner_id: str,
    updates: BannerUpdate,
    current_user: User = Depends(require_roles("store_admin", "super_admin")),
) -> dict[str, Any]:
    banner = await patch_banner(banner_id, updates, current_user)
    return {"message": "Banner updated successfully", "banner_id": str(banner.id)}


@router.delete("/banners/{banner_id}")
async def delete_banner_endpoint(
    banner_id: str,
    current_user: User = Depends(require_roles("store_admin", "super_admin")),
) -> dict[str, str]:
    await delete_banner(banner_id, current_user)
    return {"message": "Banner deleted successfully", "banner_id": banner_id}


@router.get("/banners/global")
async def list_global_banners() -> list[BannerPublicResponse]:
    items = await public_global_banners()
    return [BannerPublicResponse(**await to_public_dict(b)) for b in items]


@router.get("/banners/store/{store_id}")
async def list_store_banners(store_id: str) -> list[BannerPublicResponse]:
    items = await public_store_banners(store_id)
    return [BannerPublicResponse(**await to_public_dict(b)) for b in items]


@router.get("/banners/store/{store_id}/gallery")
async def list_store_gallery(store_id: str) -> list[BannerPublicResponse]:
    items = await public_store_gallery(store_id)
    return [BannerPublicResponse(**await to_public_dict(b)) for b in items]
