"""Public scanner ordering for cafe + restaurant. No login.

Cafe: pay first, UPI only. One checkout, one order.
Restaurant dine-in: eat first. Table tab collects unpaid orders.
At the end: Pay Now (UPI, same pipe) or Pay at Counter.
Refresh / closed browser: cart + table live in localStorage (frontend)
and the running tab lives here (table-open), so nothing is lost.
"""

from datetime import datetime

from beanie import PydanticObjectId
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.core.config import now_ist
from app.models.database import MenuItem, Order, OrderItem, Store, TspPayment
from app.services.order_service import (
    StoreChargeConfig,
    _broadcast_order_event,
    _next_order_number,
    compute_order_charges,
    validate_restaurant_service,
)
from app.models.database import RestaurantService

router = APIRouter()


class GuestItemIn(BaseModel):
    item_id: str
    quantity: int = 1
    variant: str | None = None
    addons: list[str] = []


class GuestCheckoutIn(BaseModel):
    items: list[GuestItemIn] = []
    order_ids: list[str] = []
    table_number: str = ""
    customer_phone: str = ""
    cart_key: str = ""


class TableAddIn(BaseModel):
    table_number: str
    items: list[GuestItemIn]
    customer_phone: str = ""


class TableCloseIn(BaseModel):
    table_number: str
    method: str = "counter"


async def _resolve_shop(store_id: str) -> Store:
    store = None
    if PydanticObjectId.is_valid(store_id):
        store = await Store.get(store_id)
    if store is None:
        store = await Store.find_one(Store.store_id == store_id)
    if store is None or store.type not in ("cafe", "restaurant"):
        raise HTTPException(status_code=404, detail="Store not found")
    if not store.status:
        raise HTTPException(status_code=400, detail="Store closed")
    return store


async def _price_items(store: Store, items: list[GuestItemIn]) -> tuple[list[dict], float]:
    """Server-side prices. Client never sets money."""
    if not items:
        raise HTTPException(status_code=400, detail="Empty cart")
    lines: list[dict] = []
    total = 0.0
    for it in items:
        if it.quantity < 1 or it.quantity > 20:
            raise HTTPException(status_code=400, detail="Bad quantity")
        menu = None
        if PydanticObjectId.is_valid(it.item_id):
            menu = await MenuItem.get(it.item_id)
        if menu is None or str(menu.store) != str(store.id) or not menu.status:
            raise HTTPException(status_code=400, detail="Bad item")
        unit = float(menu.price or 0)
        variant_name = None
        if it.variant:
            v = next((x for x in (menu.variants or []) if x.name == it.variant), None)
            if v is None:
                raise HTTPException(status_code=400, detail="Bad variant")
            unit += float(v.price or 0)
            variant_name = v.name
        addon_objs = []
        for a in (it.addons or [])[:10]:
            m = next((x for x in (menu.add_ons or []) if x.name == a), None)
            if m is None:
                raise HTTPException(status_code=400, detail="Bad addon")
            unit += float(m.price or 0)
            addon_objs.append({"name": m.name, "price": float(m.price or 0)})
        if unit < 0 or unit > 100000:
            raise HTTPException(status_code=400, detail="Bad price")
        lines.append(
            {
                "item_id": str(menu.id),
                "item_name": menu.name,
                "item_price": round(unit, 2),
                "quantity": it.quantity,
                "row_total": round(unit * it.quantity, 2),
                "variant": variant_name,
                "addons": addon_objs,
            }
        )
        total += unit * it.quantity
    return lines, round(total, 2)


def _today_start() -> datetime:
    today = now_ist().date()
    return datetime.combine(today, datetime.min.time())


async def _open_table_orders(store: Store, table: str) -> list[Order]:
    return await Order.find(
        Order.store == store.id,
        Order.payment_status == "unpaid",
        Order.status != "cancelled",  # type: ignore[operator]
        Order.created_at >= _today_start(),  # type: ignore[operator]
    ).to_list()


def _payable(orders: list[Order]) -> list[Order]:
    """Rejected food is never billed. Customer never pays it."""
    return [o for o in orders if o.status not in ("cancelled", "rejected")]


def _table_of(o: Order) -> str:
    svc = o.restaurant_service
    return (svc.table_number or "").strip() if svc else ""


@router.post("/shops/{store_id}/guest-checkout")
async def shop_guest_checkout(store_id: str, data: GuestCheckoutIn) -> dict:
    """UPI first: checkout only, cart parked. Order born on success."""
    import secrets

    from app.core.config import get_settings

    store = await _resolve_shop(store_id)
    settings = get_settings()
    if not settings.phonepe_tsp_platform_mid:
        raise HTTPException(status_code=400, detail="Online pay off")

    table = data.table_number.strip()
    lines: list[dict] = []
    total = 0.0
    order_ids: list[str] = []
    if data.order_ids:
        # Restaurant Pay Now for the whole table tab.
        opens = await _open_table_orders(store, table)
        wanted = set(data.order_ids)
        picked = _payable([o for o in opens if (o.order_id or "") in wanted and _table_of(o) == table])
        if not picked:
            raise HTTPException(status_code=400, detail="No open bill")
        total = round(sum(float(o.order_total or 0) for o in picked), 2)
        order_ids = [(o.order_id or "") for o in picked]
    else:
        if store.type == "restaurant" and table == "":
            raise HTTPException(status_code=400, detail="Table number needed")
        priced, subtotal = await _price_items(store, data.items)
        config = StoreChargeConfig.model_validate(store, from_attributes=True)
        charges = compute_order_charges(subtotal, config, None)
        lines = priced
        total = round(charges.order_total, 2)
    if total < 1:
        raise HTTPException(status_code=400, detail="Bad amount")

    # Same cart tapped twice: reuse the live checkout, never a twin.
    if data.cart_key:
        from datetime import timedelta

        window = now_ist() - timedelta(minutes=10)
        dup = await TspPayment.find_one(
            TspPayment.kind == "shop",
            TspPayment.store == store.id,
            TspPayment.state == "PENDING",
            TspPayment.created_at >= window,  # type: ignore[operator]
        )
        if dup is not None and (dup.payload or {}).get("cart_key") == data.cart_key and dup.redirect_url:
            return {"redirect_url": dup.redirect_url, "ref": dup.ref}

    from app.services import tsp_service

    ref = f"TSP-SHOP-{secrets.token_hex(4).upper()}"
    redirect = f"{settings.frontend_app_url}/tsp-return?ref={ref}"
    pay = await tsp_service.create_payment(
        ref, round(total * 100), settings.phonepe_tsp_platform_mid, redirect
    )
    now = now_ist()
    try:
        await TspPayment(
            ref=ref, kind="shop", store=store.id,
            amount=round(total, 2), mid=settings.phonepe_tsp_platform_mid,
            state="PENDING", redirect_url=pay["redirect_url"],
            pg_order_id=pay.get("order_id") or "",
            payload={
                "store": str(store.id), "lines": lines, "total": round(total, 2),
                "table_number": table, "customer_phone": data.customer_phone.strip(),
                "cart_key": data.cart_key or "", "order_ids": order_ids,
            },
            created_at=now, updated_at=now,
        ).insert()
    except Exception:
        # Twin tap race: reuse the winner.
        existing = await TspPayment.find_one(TspPayment.ref == ref)
        if existing is not None and existing.redirect_url:
            return {"redirect_url": existing.redirect_url, "ref": ref}
        raise
    return {"redirect_url": pay["redirect_url"], "ref": ref}


@router.post("/shops/{store_id}/table-add")
async def shop_table_add(store_id: str, data: TableAddIn) -> dict:
    """Restaurant dine-in: more items join the SAME open order (new KOT batch).
    New order id only when nothing open (all served). Unpaid, live to KOT."""
    from app.models.schemas import OrderItemPayload
    from app.services.order_service import add_restaurant_order_items

    store = await _resolve_shop(store_id)
    if store.type != "restaurant":
        raise HTTPException(status_code=400, detail="Dine-in is restaurant only")
    table = data.table_number.strip()
    if not table:
        raise HTTPException(status_code=400, detail="Table number needed")
    priced, _subtotal = await _price_items(store, data.items)
    svc = RestaurantService(method="dine_in", table_number=table)
    validate_restaurant_service(store.type, svc)
    live = sorted(
        [
            o for o in await _open_table_orders(store, table)
            if _table_of(o) == table and o.status not in ("cancelled", "rejected")
        ],
        key=lambda x: str(x.created_at or ""),
    )
    # One open order at a time. More items unlock only after served.
    busy = [o for o in live if o.status not in ("delivered",)]
    if busy:
        raise HTTPException(status_code=400, detail="Wait till served to order more")
    if live:
        # Same order grows. Kitchen sees a fresh batch, status back to pending.
        order, _new_lines = await add_restaurant_order_items(
            live[-1].order_id or "",
            [OrderItemPayload(**{k: ln[k] for k in ("item_id", "item_name", "item_price", "quantity", "row_total") if k in ln}, variant=ln.get("variant"), addons=ln.get("addons") or []) for ln in priced],
            allowed_store=store.id,
        )
        return {"order_id": order.order_id or "", "order_total": order.order_total}
    config = StoreChargeConfig.model_validate(store, from_attributes=True)
    charges = compute_order_charges(_subtotal, config, None)
    order = Order(
        store=store.id,
        items=[OrderItem(**ln, added_batch=1) for ln in priced],  # type: ignore[arg-type]
        subtotal=charges.subtotal,
        delivery_fee=charges.delivery_fee,
        gst_percent=charges.gst_percent,
        gst_amount=charges.gst_amount,
        gst_inclusive=charges.gst_inclusive,
        gst_exempt=charges.gst_exempt,
        taxable_value=charges.taxable_value,
        cgst_amount=charges.cgst_amount,
        sgst_amount=charges.sgst_amount,
        exempt_amount=charges.exempt_amount,
        order_total=charges.order_total,
        payment_method="cash",
        status="pending",
        order_type="website",
        customer_phone=data.customer_phone.strip() or None,
        restaurant_service=svc,
        payment_status="unpaid",
        created_at=now_ist(),
        updated_at=now_ist(),
    )
    order.order_id = await _next_order_number(store, app=False)
    await order.insert()
    await _broadcast_order_event(order, "new_order")
    return {"order_id": order.order_id or "", "order_total": order.order_total}


@router.get("/shops/{store_id}/table-open")
async def shop_table_open(store_id: str, table: str) -> dict:
    """Running tab for a table. Refresh-safe: rebuilt from server."""
    store = await _resolve_shop(store_id)
    t = (table or "").strip()
    if not t:
        return {"orders": [], "total": 0}
    opens = [o for o in await _open_table_orders(store, t) if _table_of(o) == t]
    items = [
        {
            "order_id": o.order_id or "",
            "total": float(o.order_total or 0),
            "status": o.status,
            "prep_minutes": o.prep_minutes,
            "items": [
                {"item_name": i.item_name, "quantity": i.quantity, "row_total": i.row_total, "status": i.status or "active", "batch": i.added_batch or 1, "variant": i.variant, "addons": [{"name": a.name} for a in (i.addons or [])]}
                for i in (o.items or [])
            ],
        }
        for o in sorted(opens, key=lambda x: str(x.created_at or ""))
    ]
    return {"orders": items, "total": round(sum(i["total"] for i in items if i["status"] not in ("cancelled", "rejected")), 2)}


@router.post("/shops/{store_id}/table-close")
async def shop_table_close(store_id: str, data: TableCloseIn) -> dict:
    """Pay at Counter: tab stays unpaid, captain notified. UPI uses guest-checkout."""
    store = await _resolve_shop(store_id)
    if (data.method or "").lower() not in ("counter", "cash", "captain"):
        raise HTTPException(status_code=400, detail="Use guest-checkout for UPI")
    t = (data.table_number or "").strip()
    if not t:
        raise HTTPException(status_code=400, detail="Table number needed")
    opens = _payable([o for o in await _open_table_orders(store, t) if _table_of(o) == t])
    if not opens:
        raise HTTPException(status_code=400, detail="No open bill")
    for o in opens:
        o.payment_method = "cash"
        if o.status == "pending":
            o.status = "confirmed"
        o.updated_at = now_ist()
        await o.save()
        await _broadcast_order_event(o, "payment_updated")
    return {
        "orders": [(o.order_id or "") for o in opens],
        "total": round(sum(float(o.order_total or 0) for o in opens), 2),
        "message": "Pay at counter",
    }


@router.get("/tsp/guest-order/{ref}")
async def shop_guest_order(ref: str) -> dict:
    """Order id + total for a paid shop checkout. Nothing until COMPLETED."""
    from app.models.database import Order as _Order

    rec = await TspPayment.find_one(TspPayment.ref == ref)
    if rec is None or rec.state != "COMPLETED":
        raise HTTPException(status_code=404, detail="Not paid yet")
    p = rec.payload or {}
    if p.get("order_ids_born"):
        ids = p["order_ids_born"]
        total = 0.0
        for oid in ids:
            o = await _Order.find_one(_Order.order_id == oid)
            if o is not None:
                total += float(o.order_total or 0)
        return {"order_ids": ids, "total": round(total, 2), "store": str(rec.store or "")}
    if p.get("order"):
        o = await _Order.find_one(_Order.order_id == p["order"])
        if o is not None:
            return {
                "order_id": o.order_id or "", "total": float(o.order_total or 0),
                "store": str(rec.store or ""),
            }
    raise HTTPException(status_code=404, detail="Order not found")
