from typing import Any

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import get_current_store_admin
from app.models.database import TheatreScreen, User
from app.models.schemas import (
    PaginatedResponse,
    TheatreScreenAdminResponse,
    TheatreScreenCreate,
    TheatreScreenPublicResponse,
    TheatreScreenUpdate,
)
from app.services.theatre_screen_service import (
    create_screen,
    delete_screen,
    list_admin_screens,
    list_public_screens,
    patch_screen,
)

router = APIRouter()


def _to_admin_response(screen: TheatreScreen) -> TheatreScreenAdminResponse:
    return TheatreScreenAdminResponse(
        id=str(screen.id),
        store=str(screen.store),
        name=screen.name,
        status=screen.status,
        created_at=screen.created_at,
        updated_at=screen.updated_at,
    )


def _to_public_response(screen: TheatreScreen) -> TheatreScreenPublicResponse:
    return TheatreScreenPublicResponse(id=str(screen.id), name=screen.name)


@router.get("/theatre-screens/store/{store_id}/admin")
async def list_theatre_screens_admin(
    store_id: str,
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    status: bool | None = Query(None),
    current_user: User = Depends(get_current_store_admin),
) -> PaginatedResponse[TheatreScreenAdminResponse]:
    skip = (page - 1) * limit
    items, total = await list_admin_screens(
        store_id, current_user, limit=limit, skip=skip, status=status
    )
    return PaginatedResponse(
        items=[_to_admin_response(s) for s in items],
        total=total,
        page=page,
        limit=limit,
    )


@router.get("/theatre-screens/store/{store_id}/public")
async def list_theatre_screens_public(
    store_id: str,
) -> list[TheatreScreenPublicResponse]:
    screens = await list_public_screens(store_id)
    return [_to_public_response(s) for s in screens]


@router.post("/theatre-screens/store/{store_id}")
async def create_theatre_screen(
    store_id: str,
    data: TheatreScreenCreate,
    current_user: User = Depends(get_current_store_admin),
) -> dict[str, str]:
    screen = await create_screen(store_id, data, current_user)
    return {"id": str(screen.id), "message": "Screen created successfully"}


@router.patch("/theatre-screens/{screen_id}")
async def patch_theatre_screen(
    screen_id: str,
    updates: TheatreScreenUpdate,
    current_user: User = Depends(get_current_store_admin),
) -> dict[str, Any]:
    screen = await patch_screen(screen_id, updates, current_user)
    update_data = updates.model_dump(exclude_unset=True, exclude_none=True)
    return {
        "message": "Screen updated successfully",
        "screen_id": str(screen.id),
        "updated_fields": list(update_data.keys()),
    }


@router.delete("/theatre-screens/{screen_id}")
async def delete_theatre_screen(
    screen_id: str,
    current_user: User = Depends(get_current_store_admin),
) -> dict[str, str]:
    await delete_screen(screen_id, current_user)
    return {"message": "Screen deleted successfully", "screen_id": screen_id}
