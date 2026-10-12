from fastapi import APIRouter, Query

from app.models.database import MenuCategory, MenuItem, Order, Store

router = APIRouter()


def _in_app(s: Store) -> bool:
    """Customer app visibility. None keeps today's rule (restaurant/cafe)."""
    if s.show_in_app is False:
        return False
    if s.show_in_app is True:
        return True
    return (s.type or "").lower() in ("restaurant", "cafe")


def _is_counter(s: Store) -> bool:
    return s.food_court_id is not None


@router.get("/search/stores")
async def search_stores(
    q: str = Query(default="", description="Search query (empty returns all)"),
    limit: int = Query(20, ge=1, le=50),
) -> list[dict]:
    # Mobile app shows toggled stores. Counters never list as places —
    # halls list once, counters live inside their hall.
    query = Store.find(Store.status == True)

    from app.services.order_service import get_delivery_pay

    pay = await get_delivery_pay()

    def _store_dict(s: Store) -> dict:
        return {
            "_id": str(s.id),
            "name": s.name,
            "store_id": s.store_id,
            "logo": s.logo,
            "type": s.type,
            "address": s.address,
            "phone": s.phone,
            "lat": s.lat,
            "lng": s.lng,
            "delivery_fee_enabled": s.delivery_fee_enabled,
            "delivery_fee": s.delivery_fee,
            "gst_enabled": s.gst_enabled,
            "gst_percent": s.gst_percent,
            "gst_inclusive": s.gst_inclusive,
            "cust_base": pay["cust_base"],
            "cust_per_km": pay["cust_per_km"],
            "cust_free_km": pay["cust_free_km"],
        }

    if q:
        q_lower = q.lower()
        stores = await query.to_list()
        results = [
            _store_dict(s)
            for s in stores
            if _in_app(s) and not _is_counter(s)
            and (q_lower in s.name.lower() or q_lower in s.store_id.lower())
        ]
        return results[:limit]

    stores = await query.to_list()
    return [_store_dict(s) for s in stores if _in_app(s) and not _is_counter(s)][:limit]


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

    store_ids = {i.store for i in items if i.store is not None}
    stores: dict = {}
    store_names: dict[str, str] = {}
    store_logos: dict[str, str] = {}
    if store_ids:
        fetched = await Store.find({"_id": {"$in": list(store_ids)}}).to_list()
        stores = {str(s.id): s for s in fetched}
        store_names = {str(s.id): s.name for s in fetched}
        store_logos = {str(s.id): s.logo for s in fetched if s.logo}

    results = [
        {
            "_id": str(i.id),
            "name": i.name,
            "description": i.description,
            "price": i.price,
            "image": i.image,
            "category": str(i.category) if i.category else None,
            "store": str(i.store),
            "store_name": store_names.get(str(i.store)),
            "store_logo": store_logos.get(str(i.store)),
            "is_available": i.status,
            "is_combo": bool(i.is_combo),
            "free_delivery": bool(i.free_delivery),
            "discount_percent": float(i.discount_percent or 0.0),
            "offer_type": i.offer_type or "none",
            "bogo_buy_x": int(i.bogo_buy_x or 0),
            "bogo_get_y": int(i.bogo_get_y or 0),
            "variants": [{"name": v.name, "price": v.price} for v in (i.variants or [])],
            "add_ons": [{"name": a.name, "price": a.price} for a in (i.add_ons or [])],
        }
        for i in items
        if (q_lower in i.name.lower() or (i.description and q_lower in i.description.lower()))
        and i.store is not None
        and stores.get(str(i.store)) is not None
        and _in_app(stores[str(i.store)])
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
            "name": c.category_name,
            "description": None,
            "store": str(c.store),
            "image": None,
        }
        for c in categories
        if q_lower in c.category_name.lower()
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


@router.get("/home/combos")
async def home_combos(
    limit: int = Query(12, ge=1, le=30),
) -> list[dict]:
    """Most-ordered dishes + combos across stores, by quantity sold.
    Cancelled/rejected orders never count. New dishes fill the rest."""
    sales_rows = await Order.aggregate(
        [
            {"$match": {"status": {"$nin": ["cancelled", "rejected"]}}},
            {"$unwind": "$items"},
            {
                "$group": {
                    "_id": "$items.item_id",
                    "qty": {"$sum": "$items.quantity"},
                }
            },
        ]
    ).to_list()
    sales = {r["_id"]: r["qty"] for r in sales_rows}
    combos = (
        await MenuItem.find(
            MenuItem.status == True,  # noqa: E712
            MenuItem.is_combo == True,  # noqa: E712
        )
        .sort("-created_at")
        .limit(limit * 3)
        .to_list()
    )
    dishes = (
        # $ne True also matches old dishes saved before is_combo existed.
        await MenuItem.find({"status": True, "is_combo": {"$ne": True}})
        .sort("-created_at")
        .limit(limit * 3)
        .to_list()
    )
    pool = combos + dishes
    pool.sort(
        key=lambda i: (
            sales.get(str(i.id), 0),
            i.created_at.timestamp() if i.created_at else 0,
        ),
        reverse=True,
    )
    # Toggled stores only. Counter dishes carry their own counter name/logo.
    pool_store_ids = {i.store for i in pool if i.store is not None}
    pool_stores: dict[str, Store] = {}
    if pool_store_ids:
        fetched_pool = await Store.find(
            {"_id": {"$in": list(pool_store_ids)}}
        ).to_list()
        pool_stores = {str(s.id): s for s in fetched_pool}
    pool = [
        i
        for i in pool
        if i.store is not None
        and pool_stores.get(str(i.store)) is not None
        and _in_app(pool_stores[str(i.store)])
    ]
    items = pool[:limit]
    store_ids = {i.store for i in items if i.store is not None}
    stores: dict[str, Store] = {}
    if store_ids:
        fetched = await Store.find({"_id": {"$in": list(store_ids)}}).to_list()
        stores = {str(s.id): s for s in fetched}
    cat_ids = {i.category for i in items if i.category is not None}
    cat_names: dict[str, str] = {}
    if cat_ids:
        cats = await MenuCategory.find({"_id": {"$in": list(cat_ids)}}).to_list()
        cat_names = {str(c.id): c.category_name for c in cats}
    return [
        {
            "_id": str(i.id),
            "name": i.name,
            "description": i.description,
            "price": i.price,
            "image": i.image,
            "category": str(i.category) if i.category else None,
            "category_name": cat_names.get(str(i.category)) if i.category else None,
            "store": str(i.store),
            "store_name": stores.get(str(i.store)).name if stores.get(str(i.store)) else None,
            "store_logo": stores.get(str(i.store)).logo if stores.get(str(i.store)) else None,
            "is_available": i.status,
            "is_combo": bool(i.is_combo),
            "free_delivery": bool(i.free_delivery),
            "discount_percent": float(i.discount_percent or 0.0),
            "offer_type": i.offer_type or "none",
            "bogo_buy_x": int(i.bogo_buy_x or 0),
            "bogo_get_y": int(i.bogo_get_y or 0),
            "variants": [{"name": v.name, "price": v.price} for v in (i.variants or [])],
            "add_ons": [{"name": a.name, "price": a.price} for a in (i.add_ons or [])],
        }
        for i in items
    ]


@router.get("/home/categories")
async def home_categories(
    limit: int = Query(8, ge=1, le=20),
) -> list[dict]:
    """Popular active category names across stores, by dish count."""
    cats = await MenuCategory.find(MenuCategory.status == True).to_list()  # noqa: E712
    counts: dict[str, int] = {}
    names: dict[str, str] = {}
    for c in cats:
        key = c.category_name.strip().lower()
        counts[key] = counts.get(key, 0) + 1
        names[key] = c.category_name.strip()
    ranked = sorted(counts.items(), key=lambda kv: kv[1], reverse=True)[:limit]
    return [{"name": names[k], "count": v} for k, v in ranked]


@router.get("/home/store-top-dishes")
async def home_store_top_dishes(
    store_id: str = Query(..., description="Store ObjectId or store_id"),
    limit: int = Query(5, ge=1, le=5),
) -> list[str]:
    """Most-sold dish photo links for one store. For home cards."""
    from beanie import PydanticObjectId

    store = None
    if PydanticObjectId.is_valid(store_id):
        store = await Store.get(store_id)
    if store is None:
        store = await Store.find_one(Store.store_id == store_id)
    if store is None:
        return []
    if store.type == "food_court":
        # Halls keep food in counters: top photos across all counters.
        counters = await Store.find(Store.food_court_id == store.id).to_list()
        photos: list[str] = []
        for c in counters:
            photos.extend(await home_store_top_dishes(str(c.id), 5))
            if len(photos) >= limit:
                break
        seen: set[str] = set()
        unique = [p for p in photos if p and not (p in seen or seen.add(p))]  # type: ignore[func-returns-value]
        return unique[:limit]
    dishes = await MenuItem.find(
        MenuItem.status == True,  # noqa: E712
        MenuItem.store == store.id,
    ).to_list()
    if not dishes:
        return []
    ids = [str(d.id) for d in dishes]
    sales_rows = await Order.aggregate(
        [
            {
                "$match": {
                    "status": {"$nin": ["cancelled", "rejected"]},
                    "items.item_id": {"$in": ids},
                }
            },
            {"$unwind": "$items"},
            {"$match": {"items.item_id": {"$in": ids}}},
            {
                "$group": {
                    "_id": "$items.item_id",
                    "qty": {"$sum": "$items.quantity"},
                }
            },
        ]
    ).to_list()
    sales = {r["_id"]: r["qty"] for r in sales_rows}
    dishes.sort(
        key=lambda d: (
            sales.get(str(d.id), 0),
            d.created_at.timestamp() if d.created_at else 0,
        ),
        reverse=True,
    )
    photos = [d.image for d in dishes if d.image]
    return photos[:limit]


@router.get("/home/hall-menu")
async def home_hall_menu(
    hall_id: str = Query(..., description="Hall ObjectId or store_id"),
) -> dict:
    """One food court page: every counter's items together, each tagged
    with its own counter logo + name. Cart splits per counter at pay."""
    from beanie import PydanticObjectId
    from fastapi import HTTPException

    hall = None
    if PydanticObjectId.is_valid(hall_id):
        hall = await Store.get(hall_id)
    if hall is None:
        hall = await Store.find_one(Store.store_id == hall_id)
    if hall is None or hall.type != "food_court" or not _in_app(hall):
        raise HTTPException(status_code=404, detail="Food court not found")
    counters = await Store.find(
        Store.food_court_id == hall.id, Store.approval == "active"
    ).to_list()
    items = []
    for c in counters:
        dishes = await MenuItem.find(
            MenuItem.store == c.id, MenuItem.status == True  # noqa: E712
        ).to_list()
        for d in dishes:
            items.append(
                {
                    "_id": str(d.id),
                    "name": d.name,
                    "description": d.description,
                    "price": d.price,
                    "image": d.image,
                    "category": str(d.category) if d.category else None,
                    "store": str(c.id),
                    "store_name": c.name,
                    "store_logo": c.logo,
                    "counter_id": str(c.id),
                    "counter_name": c.name,
                    "counter_logo": c.logo,
                    "is_available": d.status,
                    "is_combo": bool(d.is_combo),
                    "free_delivery": bool(d.free_delivery),
                    "discount_percent": float(d.discount_percent or 0.0),
                    "offer_type": d.offer_type or "none",
                    "bogo_buy_x": int(d.bogo_buy_x or 0),
                    "bogo_get_y": int(d.bogo_get_y or 0),
                    "variants": [{"name": v.name, "price": v.price} for v in (d.variants or [])],
                    "add_ons": [{"name": a.name, "price": a.price} for a in (d.add_ons or [])],
                }
            )
    return {
        "hall": {"id": str(hall.id), "name": hall.name, "logo": hall.logo},
        "counters": [
            {
                "id": str(c.id), "name": c.name, "logo": c.logo,
                "store_id": c.store_id, "type": c.type,
                "delivery_fee_enabled": c.delivery_fee_enabled,
                "delivery_fee": c.delivery_fee,
                "gst_enabled": c.gst_enabled,
                "gst_percent": c.gst_percent,
                "gst_inclusive": c.gst_inclusive,
            }
            for c in counters
        ],
        "items": items,
    }


@router.get("/home/category-items")
async def home_category_items(
    q: str = Query(..., min_length=1, description="Global category term"),
    limit: int = Query(50, ge=1, le=100),
) -> list[dict]:
    """Dishes matching a global category term. Item name contains the term,
    or the dish sits in a category whose name contains it. Same dish once,
    same dish from many stores stays."""
    term = q.strip().lower()
    cats = await MenuCategory.find(MenuCategory.status == True).to_list()  # noqa: E712
    cat_ids = {
        str(c.id) for c in cats if term in (c.category_name or "").strip().lower()
    }
    cat_names = {str(c.id): c.category_name for c in cats}
    dishes = await MenuItem.find(MenuItem.status == True).to_list()  # noqa: E712
    seen: set[str] = set()
    picked: list = []
    for dish in dishes:
        hit_name = term in (dish.name or "").lower()
        hit_cat = str(dish.category) in cat_ids if dish.category else False
        if not (hit_name or hit_cat):
            continue
        key = str(dish.id)
        if key in seen:
            continue
        seen.add(key)
        picked.append(dish)
        if len(picked) >= limit:
            break
    store_ids = {d.store for d in picked if d.store is not None}
    stores: dict[str, Store] = {}
    if store_ids:
        fetched = await Store.find({"_id": {"$in": list(store_ids)}}).to_list()
        stores = {str(s.id): s for s in fetched}
    # Toggled stores only, live shops only.
    picked = [
        d
        for d in picked
        if d.store is not None
        and stores.get(str(d.store)) is not None
        and _in_app(stores[str(d.store)])
    ]
    halls = {
        sid: str(stores[sid].food_court_id)
        for sid in stores
        if stores[sid].food_court_id is not None
    }
    return [
        {
            "_id": str(d.id),
            "name": d.name,
            "description": d.description,
            "price": d.price,
            "image": d.image,
            "category": str(d.category) if d.category else None,
            "category_name": cat_names.get(str(d.category)) if d.category else None,
            "store": str(d.store),
            "store_name": stores.get(str(d.store)).name if stores.get(str(d.store)) else None,
            "store_logo": stores.get(str(d.store)).logo if stores.get(str(d.store)) else None,
            "hall": halls.get(str(d.store)),
            "is_available": d.status,
            "is_combo": bool(d.is_combo),
            "free_delivery": bool(d.free_delivery),
            "discount_percent": float(d.discount_percent or 0.0),
            "offer_type": d.offer_type or "none",
            "bogo_buy_x": int(d.bogo_buy_x or 0),
            "bogo_get_y": int(d.bogo_get_y or 0),
            "variants": [{"name": v.name, "price": v.price} for v in (d.variants or [])],
            "add_ons": [{"name": a.name, "price": a.price} for a in (d.add_ons or [])],
        }
        for d in picked
    ]
