from typing import Any

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import get_current_store_admin
from app.models.database import MenuCategory, MenuItem, User
from app.models.schemas import (
    MenuCategoryCreate,
    MenuCategoryUpdate,
    MenuItemCreate,
    MenuItemUpdate,
    PaginatedResponse,
)
from app.services.menu_service import (
    create_menu_category,
    create_menu_item,
    delete_menu_category,
    delete_menu_item,
    get_menu_categories,
    get_menu_items,
    get_public_items_by_category,
    get_public_menu_categories,
    get_public_menu_items,
    patch_menu_category,
    patch_menu_item,
    update_menu_item,
)

router = APIRouter()


@router.get("/menu/store/{store_id}", response_model=list[MenuItem])
async def get_menu(store_id: str) -> list[MenuItem]:
    return await get_public_menu_items(store_id)


@router.get("/menu/store/{store_id}/admin")
async def get_menu_admin(
    store_id: str,
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    status: bool | None = Query(None),
    _current_user: User = Depends(get_current_store_admin),
) -> PaginatedResponse[MenuItem]:
    skip = (page - 1) * limit
    items, total = await get_menu_items(store_id, status=status, limit=limit, skip=skip)
    return PaginatedResponse(items=items, total=total, page=page, limit=limit)


@router.get("/menu/category/{category_id}/items", response_model=list[MenuItem])
async def get_menu_by_category(category_id: str) -> list[MenuItem]:
    return await get_public_items_by_category(category_id)


@router.get(
    "/menu/store/{store_id}/categories/public", response_model=list[MenuCategory]
)
async def get_menu_categories_public(store_id: str) -> list[MenuCategory]:
    return await get_public_menu_categories(store_id)


@router.post("/menu/store/{store_id}")
async def add_menu_item(
    store_id: str,
    item: MenuItemCreate,
    _current_user: User = Depends(get_current_store_admin),
) -> dict[str, str]:
    result = await create_menu_item(store_id, item)
    return {"id": str(result.id)}


@router.put("/menu/{item_id}")
async def update_menu_item_endpoint(
    item_id: str,
    item: MenuItem,
    _current_user: User = Depends(get_current_store_admin),
) -> dict[str, str]:
    await update_menu_item(item_id, item)
    return {"message": "Menu item updated successfully", "item_id": item_id}


@router.patch("/menu/{item_id}")
async def patch_menu_item_endpoint(
    item_id: str,
    updates: MenuItemUpdate,
    _current_user: User = Depends(get_current_store_admin),
) -> dict[str, Any]:
    await patch_menu_item(item_id, updates)
    update_data = updates.model_dump(exclude_unset=True, exclude_none=True)
    return {
        "message": "Menu item updated successfully",
        "item_id": item_id,
        "updated_fields": list(update_data.keys()),
    }


@router.delete("/menu/{item_id}")
async def delete_menu_item_endpoint(
    item_id: str,
    _current_user: User = Depends(get_current_store_admin),
) -> dict[str, str]:
    await delete_menu_item(item_id)
    return {"message": "Menu item deleted successfully", "item_id": item_id}


@router.patch("/menu/category/{category_id}")
async def patch_menu_category_endpoint(
    category_id: str,
    updates: MenuCategoryUpdate,
    _current_user: User = Depends(get_current_store_admin),
) -> dict[str, Any]:
    await patch_menu_category(category_id, updates)
    update_data = updates.model_dump(exclude_unset=True, exclude_none=True)
    return {
        "message": "Category updated successfully",
        "category_id": category_id,
        "updated_fields": list(update_data.keys()),
    }


@router.delete("/menu/category/{category_id}")
async def delete_menu_category_endpoint(
    category_id: str,
    _current_user: User = Depends(get_current_store_admin),
) -> dict[str, str]:
    await delete_menu_category(category_id)
    return {"message": "Category deleted successfully", "category_id": category_id}


@router.post("/menu/store/{store_id}/categories")
async def add_menu_category(
    store_id: str,
    category_data: MenuCategoryCreate,
    _current_user: User = Depends(get_current_store_admin),
) -> dict[str, str]:
    result = await create_menu_category(store_id, category_data)
    return {"id": str(result.id)}


@router.get("/menu/store/{store_id}/categories")
async def list_menu_categories(
    store_id: str,
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    status: bool | None = Query(None),
    _current_user: User = Depends(get_current_store_admin),
) -> PaginatedResponse[MenuCategory]:
    skip = (page - 1) * limit
    items, total = await get_menu_categories(
        store_id, status=status, limit=limit, skip=skip
    )
    return PaginatedResponse(items=items, total=total, page=page, limit=limit)
