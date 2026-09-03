from datetime import UTC, datetime

from beanie import PydanticObjectId
from fastapi import HTTPException

from app.models.database import MenuCategory, MenuItem, Store
from app.models.schemas import (
    MenuCategoryCreate,
    MenuCategoryUpdate,
    MenuItemCreate,
    MenuItemUpdate,
)


async def _resolve_store_oid(store_id: str) -> PydanticObjectId:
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


async def get_public_menu_items(store_id: str) -> list[MenuItem]:
    store_oid = await _resolve_store_oid(store_id)
    active_categories = await MenuCategory.find(
        MenuCategory.store == store_oid,
        MenuCategory.status == True,  # noqa: E712
    ).to_list()
    active_category_ids = [cat.id for cat in active_categories]
    return await MenuItem.find(
        MenuItem.store == store_oid,
        MenuItem.status == True,  # noqa: E712
        {
            "$or": [
                {"category": {"$in": active_category_ids}},
                {"category": None},
            ]
        },
    ).to_list()


async def get_public_menu_categories(store_id: str) -> list[MenuCategory]:
    store_oid = await _resolve_store_oid(store_id)
    return await MenuCategory.find(
        MenuCategory.store == store_oid,
        MenuCategory.status == True,  # noqa: E712
    ).to_list()


async def get_public_items_by_category(category_id: str) -> list[MenuItem]:
    category_oid = PydanticObjectId(category_id)
    return await MenuItem.find(MenuItem.category == category_oid).to_list()


async def get_menu_items(
    store_id: str,
    status: bool | None = None,
    limit: int = 100,
    skip: int = 0,
) -> tuple[list[MenuItem], int]:
    store_oid = PydanticObjectId(store_id)
    filters: dict[str, object] = {"store": store_oid}
    if status is not None:
        filters["status"] = status
    query = MenuItem.find(filters)
    total = await query.count()
    items = await query.skip(skip).limit(limit).to_list()
    return items, total


async def get_menu_categories(
    store_id: str,
    status: bool | None = None,
    limit: int = 100,
    skip: int = 0,
) -> tuple[list[MenuCategory], int]:
    store_oid = PydanticObjectId(store_id)
    filters: dict[str, object] = {"store": store_oid}
    if status is not None:
        filters["status"] = status
    query = MenuCategory.find(filters)
    total = await query.count()
    items = await query.skip(skip).limit(limit).to_list()
    return items, total


async def get_items_by_category(
    category_id: str, limit: int = 100, skip: int = 0
) -> list[MenuItem]:
    category_oid = PydanticObjectId(category_id)
    return (
        await MenuItem.find(MenuItem.category == category_oid)
        .skip(skip)
        .limit(limit)
        .to_list()
    )


async def create_menu_item(store_id: str, item_data: MenuItemCreate) -> MenuItem:
    store_oid = PydanticObjectId(store_id)
    now = datetime.now(UTC)
    item = MenuItem(
        name=item_data.name,
        price=item_data.price,
        category=item_data.category,
        description=item_data.description,
        status=item_data.status,
        store=store_oid,
        image=item_data.image,
        created_at=now,
        updated_at=now,
    )
    await item.insert()
    return item


async def update_menu_item(item_id: str, item_data: MenuItem) -> MenuItem:
    existing_item = await MenuItem.find_one(MenuItem.id == PydanticObjectId(item_id))
    if not existing_item:
        raise HTTPException(status_code=404, detail="Menu item not found")

    update_data = item_data.model_dump(exclude_unset=True, exclude={"id"})
    for key, value in update_data.items():
        setattr(existing_item, key, value)
    existing_item.updated_at = datetime.now(UTC)
    await existing_item.save()

    return existing_item


async def patch_menu_item(item_id: str, updates: MenuItemUpdate) -> MenuItem:
    existing_item = await MenuItem.find_one(MenuItem.id == PydanticObjectId(item_id))
    if not existing_item:
        raise HTTPException(status_code=404, detail="Menu item not found")

    update_data = updates.model_dump(exclude_unset=True, exclude_none=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No valid fields to update")

    for key, value in update_data.items():
        setattr(existing_item, key, value)
    existing_item.updated_at = datetime.now(UTC)
    await existing_item.save()

    return existing_item


async def delete_menu_item(item_id: str) -> None:
    item = await MenuItem.find_one(MenuItem.id == PydanticObjectId(item_id))
    if not item:
        raise HTTPException(status_code=404, detail="Menu item not found")
    await item.delete()


async def delete_menu_category(category_id: str) -> None:
    category_oid = PydanticObjectId(category_id)
    category = await MenuCategory.find_one(MenuCategory.id == category_oid)
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")

    linked_count = await MenuItem.find(MenuItem.category == category_oid).count()
    if linked_count > 0:
        raise HTTPException(
            status_code=400,
            detail=(
                "Category is linked with menu items. Please remove or"
                " reassign the linked menu items before deleting this category."
            ),
        )
    await category.delete()


async def patch_menu_category(
    category_id: str, updates: MenuCategoryUpdate
) -> MenuCategory:
    category = await MenuCategory.find_one(
        MenuCategory.id == PydanticObjectId(category_id)
    )
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")

    update_data = updates.model_dump(exclude_unset=True, exclude_none=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No valid fields to update")

    for key, value in update_data.items():
        setattr(category, key, value)
    category.updated_at = datetime.now(UTC)
    await category.save()
    return category


async def create_menu_category(
    store_id: str, category_data: MenuCategoryCreate
) -> MenuCategory:
    store_oid = PydanticObjectId(store_id)
    now = datetime.now(UTC)
    category = MenuCategory(
        category_name=category_data.category_name,
        status=category_data.status,
        store=store_oid,
        created_at=now,
        updated_at=now,
    )
    await category.insert()
    return category
