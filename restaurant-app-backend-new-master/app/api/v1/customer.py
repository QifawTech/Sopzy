from datetime import datetime

from beanie import PydanticObjectId
from fastapi import APIRouter, Query, Response
from pydantic import BaseModel, Field

from app.models.database import (
    HallBill,
    MenuCategory,
    MenuItem,
    MenuItemAddOn,
    MenuItemVariant,
    Order,
    Store,
)

router = APIRouter()

# Tiny in-process TTL caches. One uvicorn worker, hot lists barely move.
# Search-as-you-type + every app open hits these; recompute rarely.
# Separate buckets: typing floods keys, must never evict hot lists.
_hot_cache: dict[str, tuple[float, object]] = {}
_cat_cache: dict[str, tuple[float, object]] = {}
CACHE_TTL = 60.0
HOT_CAP = 50
CAT_CAP = 30


def _cached(bucket: dict[str, tuple[float, object]], key: str) -> object | None:
    import time

    hit = bucket.get(key)
    if hit is None:
        return None
    exp, val = hit
    if time.monotonic() > exp:
        bucket.pop(key, None)
        return None
    return val


def _store_cache(bucket: dict[str, tuple[float, object]], cap: int, key: str, val: object) -> object:
    import time

    while len(bucket) >= cap:
        bucket.pop(next(iter(bucket)), None)
    bucket[key] = (time.monotonic() + CACHE_TTL, val)
    return val


def invalidate_customer_cache() -> None:
    _hot_cache.clear()
    _cat_cache.clear()


def _in_app(s: Store) -> bool:
    """Customer app visibility. None keeps today's rule (restaurant/cafe)."""
    if s.show_in_app is False:
        return False
    if s.show_in_app is True:
        return True
    return (s.type or "").lower() in ("restaurant", "cafe")


def _is_counter(s: Store) -> bool:
    return s.food_court_id is not None


def _home_filters(filter: str, veg: str) -> dict:
    """Mongo predicates for home filters, applied before any limit.

    The old code took the newest N items first and filtered afterwards, so
    older dishes (or rows with created_at=None) could never appear for a veg
    or category filter even when they were the best sellers."""
    q: dict = {"status": True}
    if filter == "combos":
        q["is_combo"] = True
    elif filter == "offers":
        q["discount_percent"] = {"$gt": 0}
    elif filter == "free_delivery":
        q["free_delivery"] = True
    elif filter == "top_rated":
        q["rating_count"] = {"$gt": 0}
    if filter == "veg" or veg == "veg":
        q["is_veg"] = {"$ne": False}
    if filter == "nonveg" or veg == "nonveg":
        q["is_veg"] = False
    return q


async def _sold_last_180(cutoff: datetime) -> dict[str, int]:
    """Quantity sold per menu item from POS + app orders and food-court bills.

    KOT-rejected lines and refunded quantities are removed so the ranking
    reflects food that was actually kept."""
    sold: dict[str, int] = {}
    sold_rows = await Order.aggregate(
        [
            {
                "$match": {
                    "status": {"$nin": ["cancelled", "rejected"]},
                    "created_at": {"$gte": cutoff},
                }
            },
            {"$unwind": "$items"},
            {"$match": {"items.status": {"$ne": "rejected"}}},
            {
                "$group": {
                    "_id": "$items.item_id",
                    "qty": {"$sum": "$items.quantity"},
                }
            },
        ]
    ).to_list()
    for row in sold_rows:
        if row["_id"]:
            sold[str(row["_id"])] = int(row["qty"] or 0)

    refund_rows = await Order.aggregate(
        [
            {
                "$match": {
                    "created_at": {"$gte": cutoff},
                    "refund_items.0": {"$exists": True},
                }
            },
            {"$unwind": "$refund_items"},
            {
                "$group": {
                    "_id": "$refund_items.item_id",
                    "qty": {"$sum": "$refund_items.quantity"},
                }
            },
        ]
    ).to_list()
    for row in refund_rows:
        key = str(row["_id"])
        sold[key] = sold.get(key, 0) - int(row["qty"] or 0)

    bill_rows = await HallBill.aggregate(
        [
            {
                "$match": {
                    "created_at": {"$gte": cutoff},
                    "payment_status": {"$ne": "unpaid"},
                }
            },
            {"$unwind": "$lines"},
            {
                "$group": {
                    "_id": "$lines.item_id",
                    "qty": {"$sum": "$lines.quantity"},
                }
            },
        ]
    ).to_list()
    for row in bill_rows:
        key = str(row["_id"])
        sold[key] = sold.get(key, 0) + int(row["qty"] or 0)

    return {k: v for k, v in sold.items() if k and v > 0}


def _thumb(logo: str | None) -> str | None:
    """List payloads never ship inline base64 blobs. URLs pass through."""
    if not logo:
        return logo
    if len(logo) > 2000 and not logo.startswith("http"):
        return None
    return logo


class _ItemLite(BaseModel):
    """Candidate menu item for ranking. Deliberately omits `image`:
    inline base64 images can be MBs each and made the candidate fetch take
    minutes on production (18MB over 36 docs). Images are fetched by id
    only for the few items that end up in the response."""

    id: PydanticObjectId = Field(alias="_id")
    name: str
    price: int
    category: PydanticObjectId | None = None
    description: str | None = None
    status: bool = True
    store: PydanticObjectId
    is_veg: bool = True
    is_combo: bool = False
    free_delivery: bool = False
    discount_percent: float = 0.0
    offer_type: str = "none"
    bogo_buy_x: int = 0
    bogo_get_y: int = 0
    variants: list[MenuItemVariant] = []
    add_ons: list[MenuItemAddOn] = []
    rating_total: float = 0.0
    rating_count: int = 0
    created_at: datetime | None = None


class _ItemImage(BaseModel):
    id: PydanticObjectId = Field(alias="_id")
    image: str | None = None


async def _veg_ok_stores(stores: list[Store], want_veg: bool) -> set[str]:
    """Store ids with at least one available item for the veg choice.
    Missing is_veg counts as veg (old dishes saved before the field)."""
    ids = [s.id for s in stores]
    counters = await Store.find(
        {"food_court_id": {"$in": ids}, "approval": "active"}
    ).to_list()
    parents = {str(c.id): str(c.food_court_id) for c in counters}
    raw = await MenuItem.get_motor_collection().distinct(
        "store",
        {
            "store": {"$in": ids + [c.id for c in counters]},
            "status": True,
            "is_veg": {"$ne": False} if want_veg else False,
        },
    )
    ok: set[str] = set()
    for sid in raw:
        sid = str(sid)
        ok.add(sid)
        parent = parents.get(sid)
        if parent:
            ok.add(parent)
    return ok


async def _place_extras(stores: list[Store]) -> dict[str, dict]:
    """One shot per places list: rating, prep window, cuisines,
    for-two, best offer. Halls use their orders, then counter fallback."""
    key = "extras:" + ",".join(sorted(str(s.id) for s in stores))
    hit = _cached(_hot_cache, key)
    if isinstance(hit, dict):
        return hit
    from datetime import timedelta

    from app.core.config import now_ist
    from beanie import PydanticObjectId

    out: dict[str, dict] = {str(s.id): {} for s in stores}
    hall_ids = [s.id for s in stores if s.type == "food_court"]
    counters: list[Store] = []
    if hall_ids:
        counters = await Store.find({"food_court_id": {"$in": hall_ids}}).to_list()
    direct = [s.id for s in stores if s.type != "food_court"]
    shop_ids = direct + [c.id for c in counters]
    order_store_ids = shop_ids + hall_ids
    if not order_store_ids:
        return out

    def roll(by_id: dict[str, tuple[float, int]]) -> None:
        for s in stores:
            if s.type != "food_court":
                if str(s.id) in by_id:
                    yield s, by_id[str(s.id)]
                continue
            own = by_id.get(str(s.id))
            if own and own[1] > 0:
                yield s, own
                continue
            tot = n = 0.0
            for c in counters:
                if str(c.food_court_id) != str(s.id):
                    continue
                avg, cnt = by_id.get(str(c.id), (0.0, 0))
                tot += avg * cnt
                n += cnt
            if n > 0:
                yield s, (tot / n, int(n))

    rows = await Order.aggregate(
        [
            {"$match": {"store": {"$in": order_store_ids}, "food_rating": {"$ne": None}}},
            {"$group": {"_id": "$store", "avg": {"$avg": "$food_rating"}, "n": {"$sum": 1}}},
        ]
    ).to_list()
    for s, (avg, n) in roll({str(r["_id"]): (float(r["avg"]), int(r["n"])) for r in rows}):
        out[str(s.id)]["rating"] = round(avg, 1)
        out[str(s.id)]["rating_count"] = n

    since = now_ist() - timedelta(days=30)
    rows = await Order.aggregate(
        [
            {
                "$match": {
                    "store": {"$in": order_store_ids},
                    "prep_minutes": {"$ne": None},
                    "created_at": {"$gte": since},
                }
            },
            {"$group": {"_id": "$store", "avg": {"$avg": "$prep_minutes"}, "n": {"$sum": 1}}},
        ]
    ).to_list()

    def window(avg: float) -> str:
        lo = max(5, int(round(avg)) - 5)
        hi = int(round(avg)) + 5
        return f"{lo}–{hi} mins"

    for s, (avg, _n) in roll({str(r["_id"]): (float(r["avg"]), int(r["n"])) for r in rows}):
        out[str(s.id)]["prep_eta"] = window(avg)

    dishes = await MenuItem.find(
        {"store": {"$in": shop_ids}, "status": True}
    ).to_list()
    cats = await MenuCategory.find({"store": {"$in": shop_ids}}).to_list()
    cat_name = {str(c.id): c.category_name for c in cats}
    per_store: dict[str, list] = {}
    for d in dishes:
        per_store.setdefault(str(d.store), []).append(d)
    for s in stores:
        pool: list = []
        if s.type == "food_court":
            for c in counters:
                if str(c.food_court_id) == str(s.id):
                    pool.extend(per_store.get(str(c.id), []))
        else:
            pool = per_store.get(str(s.id), [])
        if not pool:
            continue
        counts: dict[str, int] = {}
        for d in pool:
            nm = cat_name.get(str(d.category)) if d.category else None
            if nm:
                counts[nm] = counts.get(nm, 0) + 1
        top = sorted(counts.items(), key=lambda kv: kv[1], reverse=True)[:2]
        if top:
            out[str(s.id)]["cuisines"] = [t[0] for t in top]
        avg_price = sum(float(d.price or 0) for d in pool) / len(pool)
        out[str(s.id)]["for_two"] = int(round(avg_price * 2 / 10) * 10)
        best = max((float(d.discount_percent or 0.0) for d in pool), default=0.0)
        if best > 0:
            out[str(s.id)]["max_off"] = int(best)
    return _store_cache(_hot_cache, HOT_CAP, key, out)  # type: ignore[return-value]


@router.get("/search/stores")
async def search_stores(
    response: Response,
    q: str = Query(default="", description="Search query (empty returns all)"),
    limit: int = Query(20, ge=1, le=50),
    veg: str = Query("both", description="veg|nonveg|both"),
) -> list[dict]:
    # Mobile app shows toggled stores. Counters never list as places —
    # halls list once, counters live inside their hall.
    q_clean = q.strip().lower()
    cache_key = f"stores_list:{q_clean}:{limit}:{veg}"
    cached_val = _cached(_hot_cache, cache_key)
    if isinstance(cached_val, list):
        response.headers["X-Sopzy-Cache"] = "HIT"
        return cached_val  # type: ignore[return-value]

    response.headers["X-Sopzy-Cache"] = "MISS"
    query = Store.find(Store.status == True)

    from app.services.order_service import get_delivery_pay

    pay = await get_delivery_pay()

    def _store_dict(s: Store, extra: dict | None = None) -> dict:
        extra = extra or {}
        return {
            "_id": str(s.id),
            "name": s.name,
            "store_id": s.store_id,
            "logo": _thumb(s.logo),
            "type": s.type,
            "address": s.address,
            "phone": s.phone,
            "lat": s.lat,
            "lng": s.lng,
            "rating": extra.get("rating"),
            "rating_count": extra.get("rating_count"),
            "prep_eta": extra.get("prep_eta"),
            "cuisines": extra.get("cuisines") or [],
            "for_two": extra.get("for_two"),
            "max_off": extra.get("max_off"),
            "pure_veg": bool(s.pure_veg),
            "delivery_fee_enabled": s.delivery_fee_enabled,
            "delivery_fee": s.delivery_fee,
            "gst_enabled": s.gst_enabled,
            "gst_percent": s.gst_percent,
            "gst_inclusive": s.gst_inclusive,
            "gst_exempt": s.gst_exempt,
            "cust_base": pay["cust_base"],
            "cust_per_km": pay["cust_per_km"],
            "cust_free_km": pay["cust_free_km"],
            "delivery_gst_percent": pay["delivery_gst_percent"],
        }

    stores = await query.to_list()
    visible = [s for s in stores if _in_app(s) and not _is_counter(s)]
    if veg in ("veg", "nonveg") and visible:
        # Hide places with zero available items for the choice. A food court
        # hall counts when any active counter has a matching item.
        ok = await _veg_ok_stores(visible, veg == "veg")
        visible = [s for s in visible if str(s.id) in ok]
    extras = await _place_extras(visible)

    if q_clean:
        results = [
            _store_dict(s, extras.get(str(s.id)))
            for s in visible
            if q_clean in s.name.lower() or q_clean in s.store_id.lower()
        ][:limit]
    else:
        results = [_store_dict(s, extras.get(str(s.id))) for s in visible][:limit]

    return _store_cache(_hot_cache, HOT_CAP, cache_key, results)  # type: ignore[return-value]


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
            "store_logo": _thumb(store_logos.get(str(i.store))),
            "is_available": i.status,
            "is_combo": bool(i.is_combo),
            "free_delivery": bool(i.free_delivery),
            "discount_percent": float(i.discount_percent or 0.0),
            "offer_type": i.offer_type or "none",
            "is_veg": bool(getattr(i, "is_veg", True)),
            "rating": round(float(i.rating_total) / i.rating_count, 1) if i.rating_count else None,
            "rating_count": int(i.rating_count or 0),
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
    stores = await search_stores(Response(), q=q, limit=limit, veg="both")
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
    filter: str = Query("all", description="all|combos|offers|free_delivery|veg|nonveg|top_rated"),
    veg: str = Query("both", description="veg|nonveg|both"),
) -> list[dict]:
    """Most-ordered dishes + combos across stores, by quantity sold.
    Cancelled/rejected orders never count. New dishes fill the rest.
    Every filter runs here, never in the app."""
    cached = _cached(_hot_cache, f"combos:{limit}:{filter}:{veg}")
    if isinstance(cached, list):
        return cached  # type: ignore[return-value]
    from datetime import timedelta

    from app.core.config import now_ist

    query = _home_filters(filter, veg)
    sales = await _sold_last_180(now_ist() - timedelta(days=180))

    if filter == "top_rated":
        pool = await MenuItem.find(
            query, projection_model=_ItemLite
        ).to_list()
    else:
        # Best sellers first. Fetch only the ranked ids, then fill with the
        # newest eligible dishes so new items still get a chance.
        ranked = sorted(sales, key=lambda k: sales[k], reverse=True)[:200]
        ranked_ids = [
            PydanticObjectId(i) for i in ranked if PydanticObjectId.is_valid(i)
        ]
        best = (
            await MenuItem.find(
                {**query, "_id": {"$in": ranked_ids}},
                projection_model=_ItemLite,
            ).to_list()
            if ranked_ids
            else []
        )
        fresh = (
            await MenuItem.find(query, projection_model=_ItemLite)
            .sort("-created_at")
            .limit(limit * 6)
            .to_list()
        )
        by_id = {str(i.id): i for i in best + fresh}
        pool = list(by_id.values())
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

    def _pass(i) -> bool:
        if i.store is None:
            return False
        st = pool_stores.get(str(i.store))
        if st is None or not _in_app(st):
            return False
        if filter == "combos" and not i.is_combo:
            return False
        if filter == "offers" and not float(i.discount_percent or 0.0) > 0:
            return False
        if filter == "free_delivery" and not i.free_delivery:
            return False
        if filter == "top_rated" and not (i.rating_count and i.rating_count > 0):
            return False
        if filter == "veg" and not bool(getattr(i, "is_veg", True)):
            return False
        if filter == "nonveg" and bool(getattr(i, "is_veg", True)):
            return False
        if veg == "veg" and not bool(getattr(i, "is_veg", True)):
            return False
        if veg == "nonveg" and bool(getattr(i, "is_veg", True)):
            return False
        return True

    pool = [i for i in pool if _pass(i)]
    if filter == "top_rated":
        pool.sort(
            key=lambda i: (float(i.rating_total) / i.rating_count) if i.rating_count else 0.0,
            reverse=True,
        )
    items = pool[:limit]
    images: dict[str, str | None] = {}
    if items:
        picked = await MenuItem.find(
            {"_id": {"$in": [i.id for i in items]}},
            projection_model=_ItemImage,
        ).to_list()
        images = {str(p.id): p.image for p in picked}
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
    return _store_cache(_hot_cache, HOT_CAP, f"combos:{limit}:{filter}:{veg}", [
        {
            "_id": str(i.id),
            "name": i.name,
            "description": i.description,
            "price": i.price,
            "image": images.get(str(i.id)),
            "category": str(i.category) if i.category else None,
            "category_name": cat_names.get(str(i.category)) if i.category else None,
            "store": str(i.store),
            "store_name": stores.get(str(i.store)).name if stores.get(str(i.store)) else None,
            "store_logo": _thumb(stores.get(str(i.store)).logo) if stores.get(str(i.store)) else None,
            "is_available": i.status,
            "is_combo": bool(i.is_combo),
            "free_delivery": bool(i.free_delivery),
            "discount_percent": float(i.discount_percent or 0.0),
            "offer_type": i.offer_type or "none",
            "is_veg": bool(getattr(i, "is_veg", True)),
            "rating": round(float(i.rating_total) / i.rating_count, 1) if i.rating_count else None,
            "rating_count": int(i.rating_count or 0),
            "bogo_buy_x": int(i.bogo_buy_x or 0),
            "bogo_get_y": int(i.bogo_get_y or 0),
            "variants": [{"name": v.name, "price": v.price} for v in (i.variants or [])],
            "add_ons": [{"name": a.name, "price": a.price} for a in (i.add_ons or [])],
        }
        for i in items
    ])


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
    veg: str = Query("both", description="veg|nonveg|both"),
) -> list[str]:
    """Most-sold dish photo links for one store. For home cards."""
    cache_key = f"topdishes:{store_id}:{limit}:{veg}"
    hit = _cached(_hot_cache, cache_key)
    if isinstance(hit, list):
        return hit  # type: ignore[return-value]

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
            photos.extend(await home_store_top_dishes(str(c.id), 5, veg))
            if len(photos) >= limit:
                break
        seen: set[str] = set()
        unique = [p for p in photos if p and not (p in seen or seen.add(p))]  # type: ignore[func-returns-value]
        res = unique[:limit]
        return _store_cache(_hot_cache, HOT_CAP, cache_key, res)  # type: ignore[return-value]
    dishes = await MenuItem.find(
        MenuItem.status == True,  # noqa: E712
        MenuItem.store == store.id,
    ).to_list()
    if veg == "veg":
        dishes = [d for d in dishes if bool(getattr(d, "is_veg", True))]
    elif veg == "nonveg":
        dishes = [d for d in dishes if not bool(getattr(d, "is_veg", True))]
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
    res = photos[:limit]
    return _store_cache(_hot_cache, HOT_CAP, cache_key, res)  # type: ignore[return-value]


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
                    "is_veg": bool(getattr(d, "is_veg", True)),
                    "rating": round(float(d.rating_total) / d.rating_count, 1) if d.rating_count else None,
                    "rating_count": int(d.rating_count or 0),
                    "category": str(d.category) if d.category else None,
                    "store": str(c.id),
                    "store_name": c.name,
                    "store_logo": _thumb(c.logo),
                    "counter_id": str(c.id),
                    "counter_name": c.name,
                    "counter_logo": _thumb(c.logo),
                    "is_available": d.status,
                    "is_combo": bool(d.is_combo),
                    "free_delivery": bool(d.free_delivery),
                    "discount_percent": float(d.discount_percent or 0.0),
                    "offer_type": d.offer_type or "none",
                    "is_veg": bool(getattr(d, "is_veg", True)),
                    "rating": round(float(d.rating_total) / d.rating_count, 1) if d.rating_count else None,
                    "rating_count": int(d.rating_count or 0),
                    "bogo_buy_x": int(d.bogo_buy_x or 0),
                    "bogo_get_y": int(d.bogo_get_y or 0),
                    "variants": [{"name": v.name, "price": v.price} for v in (d.variants or [])],
                    "add_ons": [{"name": a.name, "price": a.price} for a in (d.add_ons or [])],
                }
            )
    return {
        "hall": {"id": str(hall.id), "name": hall.name, "logo": _thumb(hall.logo)},
        "counters": [
            {
                "id": str(c.id), "name": c.name, "logo": _thumb(c.logo),
                "store_id": c.store_id, "type": c.type,
                "delivery_fee_enabled": c.delivery_fee_enabled,
                "delivery_fee": c.delivery_fee,
                "gst_enabled": c.gst_enabled,
                "gst_percent": c.gst_percent,
                "gst_inclusive": c.gst_inclusive,
                "gst_exempt": c.gst_exempt,
            }
            for c in counters
        ],
        "items": items,
    }


@router.get("/home/category-items")
async def home_category_items(
    q: str = Query(..., min_length=1, description="Global category term"),
    limit: int = Query(50, ge=1, le=100),
    filter: str = Query("all", description="all|combos|offers|free_delivery|veg|nonveg|top_rated"),
    veg: str = Query("both", description="veg|nonveg|both"),
) -> list[dict]:
    """Dishes matching a global category term. Item name contains the term,
    or the dish sits in a category whose name contains it. Same dish once,
    same dish from many stores stays. Quick filters run here too."""
    term = q.strip().lower()
    cached_all = _cached(_cat_cache, f"cats:{term}:{limit}:{filter}:{veg}")
    if isinstance(cached_all, list):
        return cached_all  # type: ignore[return-value]
    cats = await MenuCategory.find(MenuCategory.status == True).to_list()  # noqa: E712
    cat_ids = {
        str(c.id) for c in cats if term in (c.category_name or "").strip().lower()
    }
    cat_names = {str(c.id): c.category_name for c in cats}
    # Bounded DB-side match. Never pull the whole menu collection.
    import re as _re

    from beanie import PydanticObjectId as _QID

    safe = _re.escape(term[:32])
    name_q: dict = {"name": {"$regex": safe, "$options": "i"}}
    cat_q: dict = {"category": {"$in": [_QID(c) for c in cat_ids]}} if cat_ids else {}
    dish_query: dict = _home_filters(filter, veg)
    if name_q and cat_q:
        dish_query["$or"] = [name_q, cat_q]
    elif name_q:
        dish_query.update(name_q)
    elif cat_q:
        dish_query.update(cat_q)
    else:
        return []
    dishes = await MenuItem.find(dish_query).limit(limit * 3).to_list()
    seen: set[str] = set()
    picked: list = []
    for dish in dishes:
        key = str(dish.id)
        if key in seen:
            continue
        seen.add(key)
        picked.append(dish)
        if len(picked) >= limit * 3:
            break
    store_ids = {d.store for d in picked if d.store is not None}
    stores: dict[str, Store] = {}
    if store_ids:
        fetched = await Store.find({"_id": {"$in": list(store_ids)}}).to_list()
        stores = {str(s.id): s for s in fetched}
    # Toggled stores only + quick filter, both server side.
    def _ok(d) -> bool:
        if d.store is None:
            return False
        st = stores.get(str(d.store))
        if st is None or not _in_app(st):
            return False
        if filter == "combos" and not d.is_combo:
            return False
        if filter == "offers" and not float(d.discount_percent or 0.0) > 0:
            return False
        if filter == "free_delivery" and not d.free_delivery:
            return False
        if filter == "top_rated" and not (d.rating_count and d.rating_count > 0):
            return False
        if filter == "veg" and not bool(getattr(d, "is_veg", True)):
            return False
        if filter == "nonveg" and bool(getattr(d, "is_veg", True)):
            return False
        if veg == "veg" and not bool(getattr(d, "is_veg", True)):
            return False
        if veg == "nonveg" and bool(getattr(d, "is_veg", True)):
            return False
        return True

    picked = [d for d in picked if _ok(d)]
    if filter == "top_rated":
        picked.sort(
            key=lambda d: (float(d.rating_total) / d.rating_count) if d.rating_count else 0.0,
            reverse=True,
        )
    picked = picked[:limit]
    halls = {
        sid: str(stores[sid].food_court_id)
        for sid in stores
        if stores[sid].food_court_id is not None
    }
    return _store_cache(_cat_cache, CAT_CAP, f"cats:{term}:{limit}:{filter}:{veg}", [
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
            "store_logo": _thumb(stores.get(str(d.store)).logo) if stores.get(str(d.store)) else None,
            "hall": halls.get(str(d.store)),
            "is_available": d.status,
            "is_combo": bool(d.is_combo),
            "free_delivery": bool(d.free_delivery),
            "discount_percent": float(d.discount_percent or 0.0),
            "offer_type": d.offer_type or "none",
            "is_veg": bool(getattr(d, "is_veg", True)),
                    "rating": round(float(d.rating_total) / d.rating_count, 1) if d.rating_count else None,
                    "rating_count": int(d.rating_count or 0),
            "bogo_buy_x": int(d.bogo_buy_x or 0),
            "bogo_get_y": int(d.bogo_get_y or 0),
            "variants": [{"name": v.name, "price": v.price} for v in (d.variants or [])],
            "add_ons": [{"name": a.name, "price": a.price} for a in (d.add_ons or [])],
        }
        for d in picked
    ])
