from fastapi import APIRouter, Query

from app.models.database import MenuCategory, MenuItem, Store

router = APIRouter()


@router.get("/search/stores")
async def search_stores(
    q: str = Query(default="", description="Search query (empty returns all)"),
    limit: int = Query(20, ge=1, le=50),
) -> list[dict]:
    query = Store.find(Store.status == True)

    if q:
        q_lower = q.lower()
        stores = await query.to_list()
        results = [
            {
                "_id": str(s.id),
                "name": s.name,
                "store_id": s.store_id,
                "logo": s.logo,
                "type": s.type,
                "address": s.address,
                "phone": s.phone,
            }
            for s in stores
            if q_lower in s.name.lower() or q_lower in s.store_id.lower()
        ]
        return results[:limit]

    stores = await query.to_list()
    return [
        {
            "_id": str(s.id),
            "name": s.name,
            "store_id": s.store_id,
            "logo": s.logo,
            "type": s.type,
            "address": s.address,
            "phone": s.phone,
        }
        for s in stores
    ][:limit]


@router.get("/search/items")
async def search_items(
    q: str = Query(..., min_length=1, description="Search query"),
    store_id: str | None = None,
    limit: int = Query(20, ge=1, le=50),
) -> list[dict]:
    q_lower = q.lower()

    query = MenuItem.find(MenuItem.status == True)
    if store_id:
        from beanie import PydanticObjectId

        query = query.find(MenuItem.store == PydanticObjectId(store_id))

    items = await query.to_list()

    results = [
        {
            "_id": str(i.id),
            "name": i.name,
            "description": i.description,
            "price": i.price,
            "image": i.image,
            "category": i.category,
            "store": str(i.store),
            "is_available": i.is_available,
        }
        for i in items
        if q_lower in i.name.lower() or (i.description and q_lower in i.description.lower())
    ]
    return results[:limit]


@router.get("/search/categories")
async def search_categories(
    q: str = Query(..., min_length=1, description="Search query"),
    store_id: str | None = None,
    limit: int = Query(20, ge=1, le=50),
) -> list[dict]:
    q_lower = q.lower()

    query = MenuCategory.find(MenuCategory.status == True)
    if store_id:
        from beanie import PydanticObjectId

        query = query.find(MenuCategory.store == PydanticObjectId(store_id))

    categories = await query.to_list()

    results = [
        {
            "_id": str(c.id),
            "name": c.name,
            "description": c.description,
            "store": str(c.store),
            "image": c.image,
        }
        for c in categories
        if q_lower in c.name.lower()
    ]
    return results[:limit]


@router.get("/search/all")
async def search_all(
    q: str = Query(..., min_length=1, description="Search query"),
    limit: int = Query(10, ge=1, le=20),
) -> dict:
    stores = await search_stores(q, limit)
    items = await search_items(q, limit=limit)
    categories = await search_categories(q, limit=limit)
    return {
        "stores": stores,
        "items": items,
        "categories": categories,
    }
