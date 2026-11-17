"""Customer app wishlist (hearts) + My Top Orders.

Wishlist: items and stores saved per customer, hydrated with the same
card shapes the home/search screens use, so the app reuses its cards.
Top items: this customer's most ordered dishes by quantity.
"""

from datetime import UTC, datetime

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.api.dependencies import require_roles
from app.api.v1.customer import _place_extras, _thumb
from app.models.database import (
    MenuCategory,
    MenuItem,
    Order,
    Store,
    User,
    Wishlist,
)
from app.services.order_service import get_delivery_pay

router = APIRouter()

_KINDS = ("item", "store")


async def _dish_cards(items: list[MenuItem]) -> list[dict]:
    """Same dish card shape as /home/combos, so app models parse it."""
    if not items:
        return []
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
    out = []
    for i in items:
        st = stores.get(str(i.store)) if i.store else None
        out.append(
            {
                "_id": str(i.id),
                "name": i.name,
                "description": i.description,
                "price": i.price,
                "image": i.image,
                "category": str(i.category) if i.category else None,
                "category_name": cat_names.get(str(i.category)) if i.category else None,
                "store": str(i.store),
                "store_name": st.name if st else None,
                "store_logo": _thumb(st.logo) if st else None,
                "hall": str(st.food_court_id) if st and st.food_court_id else None,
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
        )
    return out


async def _store_cards(stores: list[Store]) -> list[dict]:
    """Same store card shape as /search/stores."""
    if not stores:
        return []
    extras = await _place_extras(stores)
    pay = await get_delivery_pay()
    out = []
    for s in stores:
        e = extras.get(str(s.id)) or {}
        out.append(
            {
                "_id": str(s.id),
                "name": s.name,
                "store_id": s.store_id,
                "logo": _thumb(s.logo),
                "type": s.type,
                "address": s.address,
                "phone": s.phone,
                "lat": s.lat,
                "lng": s.lng,
                "rating": e.get("rating"),
                "rating_count": e.get("rating_count"),
                "prep_eta": e.get("prep_eta"),
                "cuisines": e.get("cuisines") or [],
                "for_two": e.get("for_two"),
                "max_off": e.get("max_off"),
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
        )
    return out


@router.get("/customer/wishlist")
async def get_wishlist(
    current_user: User = Depends(require_roles("customer")),
) -> dict:
    rows = (
        await Wishlist.find(Wishlist.customer == current_user.id)
        .sort("-created_at")
        .to_list()
    )
    item_ids: list[PydanticObjectId] = []
    store_ids: list[PydanticObjectId] = []
    for r in rows:
        try:
            oid = PydanticObjectId(r.ref_id)
        except Exception:
            continue
        (item_ids if r.kind == "item" else store_ids).append(oid)
    items = (
        await MenuItem.find({"_id": {"$in": item_ids}}).to_list() if item_ids else []
    )
    items_by_id = {str(i.id): i for i in items}
    ordered_items = [items_by_id[str(oid)] for oid in item_ids if str(oid) in items_by_id]
    stores = (
        await Store.find({"_id": {"$in": store_ids}}).to_list() if store_ids else []
    )
    stores_by_id = {str(s.id): s for s in stores}
    ordered_stores = [
        stores_by_id[str(oid)] for oid in store_ids if str(oid) in stores_by_id
    ]
    return {
        "items": await _dish_cards(ordered_items),
        "stores": await _store_cards(ordered_stores),
    }


class WishlistBody(BaseModel):
    kind: str
    ref_id: str


@router.post("/customer/wishlist")
async def add_wishlist(
    body: WishlistBody,
    current_user: User = Depends(require_roles("customer")),
) -> dict:
    if body.kind not in _KINDS:
        raise HTTPException(status_code=400, detail="kind must be item or store")
    try:
        oid = PydanticObjectId(body.ref_id)
    except Exception:
        raise HTTPException(status_code=400, detail="bad ref_id")
    target = await (MenuItem.get(oid) if body.kind == "item" else Store.get(oid))
    if target is None:
        raise HTTPException(status_code=404, detail="not found")
    existing = await Wishlist.find_one(
        Wishlist.customer == current_user.id,
        Wishlist.kind == body.kind,
        Wishlist.ref_id == body.ref_id,
    )
    if existing is None:
        await Wishlist(
            customer=current_user.id,
            kind=body.kind,
            ref_id=body.ref_id,
            created_at=datetime.now(UTC),
        ).insert()
    return {"ok": True, "saved": True}


@router.delete("/customer/wishlist/{kind}/{ref_id}")
async def remove_wishlist(
    kind: str,
    ref_id: str,
    current_user: User = Depends(require_roles("customer")),
) -> dict:
    if kind not in _KINDS:
        raise HTTPException(status_code=400, detail="kind must be item or store")
    await Wishlist.find(
        Wishlist.customer == current_user.id,
        Wishlist.kind == kind,
        Wishlist.ref_id == ref_id,
    ).delete()
    return {"ok": True, "saved": False}


@router.get("/customer/top-items")
async def top_items(
    current_user: User = Depends(require_roles("customer")),
) -> list[dict]:
    """This customer's most ordered dishes, by total quantity."""
    rows = await Order.aggregate(
        [
            {
                "$match": {
                    "user_id": str(current_user.id),
                    "status": {"$nin": ["cancelled", "rejected"]},
                }
            },
            {"$unwind": "$items"},
            {"$match": {"items.status": "active"}},
            {"$group": {"_id": "$items.item_id", "qty": {"$sum": "$items.quantity"}}},
            {"$sort": {"qty": -1}},
            {"$limit": 20},
        ]
    ).to_list()
    if not rows:
        return []
    ids: list[PydanticObjectId] = []
    qty_by_id: dict[str, int] = {}
    for r in rows:
        try:
            oid = PydanticObjectId(r["_id"])
        except Exception:
            continue
        ids.append(oid)
        qty_by_id[str(oid)] = int(r["qty"])
    items = await MenuItem.find({"_id": {"$in": ids}, "status": True}).to_list()
    items_by_id = {str(i.id): i for i in items}
    ordered = [items_by_id[str(oid)] for oid in ids if str(oid) in items_by_id]
    cards = await _dish_cards(ordered)
    return [{**c, "ordered_qty": qty_by_id[c["_id"]]} for c in cards]
