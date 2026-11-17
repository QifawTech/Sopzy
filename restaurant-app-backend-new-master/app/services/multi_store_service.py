"""Multi-store checkout: one group, child orders, one rider trip."""

from __future__ import annotations

import hashlib
import random
import secrets
from datetime import timedelta
from typing import Any

from beanie import PydanticObjectId
from beanie.operators import In
from fastapi import HTTPException

from app.core.config import get_settings, now_ist
from app.models.database import (
    DeliveryPartner,
    DeliveryStop,
    DeliveryTrip,
    Order,
    OrderGroup,
    OrderItem,
    RestaurantLocation,
    RestaurantService,
    Store,
    TspPayment,
    User,
)
from app.models.schemas import MultiStoreCheckoutIn, MultiStoreQuoteIn
from app.services.route_service import haversine_km, optimize_stops
from app.services.ws_connection_manager import manager


def _in_app(store: Store) -> bool:
    if store.show_in_app is False:
        return False
    if store.show_in_app is True:
        return True
    return (store.type or "").lower() in ("restaurant", "cafe")


def _group_code() -> str:
    return f"GRP-{secrets.token_hex(4).upper()}"


def _trip_code() -> str:
    return f"TRIP-{secrets.token_hex(4).upper()}"


async def get_multi_settings() -> dict[str, Any]:
    from app.services.order_service import get_delivery_pay

    pay = await get_delivery_pay()
    return {
        "enabled": bool(pay.get("multi_store_enabled", True)),
        "max_stores": int(pay.get("max_stores_per_order", 2) or 2),
        "radius_km": float(pay.get("multi_store_radius_km", 3.0) or 3.0),
        "max_gap_km": float(pay.get("multi_store_max_gap_km", 2.0) or 2.0),
        "optimize_by": str(pay.get("route_optimize_by", "eta") or "eta"),
        "cust_base": float(pay.get("cust_base", 25.0) or 25.0),
        "cust_per_km": float(pay.get("cust_per_km", 7.0) or 7.0),
        "cust_free_km": float(pay.get("cust_free_km", 2.0) or 2.0),
    }


async def _load_stores(store_ids: list[str]) -> list[Store]:
    unique: list[str] = []
    for raw in store_ids:
        sid = str(raw or "").strip()
        if sid and sid not in unique:
            unique.append(sid)
    stores: list[Store] = []
    for sid in unique:
        store = None
        if PydanticObjectId.is_valid(sid):
            store = await Store.get(sid)
        if store is None:
            store = await Store.find_one(Store.store_id == sid)
        if store is None:
            raise HTTPException(status_code=404, detail=f"Store not found: {sid}")
        stores.append(store)
    return stores


async def quote_multi_store(data: MultiStoreQuoteIn) -> dict[str, Any]:
    cfg = await get_multi_settings()
    stores = await _load_stores(data.store_ids)
    if len(stores) < 2:
        raise HTTPException(status_code=400, detail="Choose at least 2 stores")
    if len(stores) > cfg["max_stores"]:
        raise HTTPException(
            status_code=400,
            detail=f"Up to {cfg['max_stores']} stores per order",
        )
    if not cfg["enabled"]:
        raise HTTPException(status_code=400, detail="Multi-store ordering is off")

    for store in stores:
        if not store.status:
            raise HTTPException(status_code=400, detail=f"{store.name} is closed")
        if store.type == "theatre":
            raise HTTPException(status_code=400, detail="Theatre stores cannot be combined")
        if store.food_court_id is not None:
            raise HTTPException(status_code=400, detail="Counters cannot be combined")
        if not _in_app(store):
            raise HTTPException(status_code=400, detail=f"{store.name} is not orderable in the app")
        if store.lat is None or store.lng is None:
            raise HTTPException(status_code=400, detail=f"{store.name} has no map pin")

    for store in stores:
        km = haversine_km(store.lat, store.lng, data.lat, data.lng)  # type: ignore[arg-type]
        if km > cfg["radius_km"] + 0.05:
            raise HTTPException(
                status_code=400,
                detail=f"{store.name} is {km:.1f} km away, limit is {cfg['radius_km']:.1f} km",
            )

    for i, first in enumerate(stores):
        for second in stores[i + 1 :]:
            gap = haversine_km(first.lat, first.lng, second.lat, second.lng)  # type: ignore[arg-type]
            if gap > cfg["max_gap_km"] + 0.05:
                raise HTTPException(
                    status_code=400,
                    detail=f"{first.name} and {second.name} are {gap:.1f} km apart, limit is {cfg['max_gap_km']:.1f} km",
                )

    optimize_by = data.optimize_by or cfg["optimize_by"]
    route = await optimize_stops(
        [{"lat": float(s.lat), "lng": float(s.lng)} for s in stores],  # type: ignore[arg-type]
        data.lat,
        data.lng,
        optimize_by=optimize_by,
    )
    ordered = [stores[i] for i in route.order]
    from app.services.order_service import distance_fee, get_delivery_pay

    pay = await get_delivery_pay()
    fee = distance_fee(
        route.distance_km,
        cfg["cust_base"],
        cfg["cust_per_km"],
        cfg["cust_free_km"],
    )
    delivery_gst_percent = round(float(pay["delivery_gst_percent"]), 2)
    delivery_gst = round(fee * delivery_gst_percent / 100.0, 2)
    return {
        "eligible": True,
        "max_stores": cfg["max_stores"],
        "radius_km": cfg["radius_km"],
        "max_gap_km": cfg["max_gap_km"],
        "optimize_by": optimize_by,
        "delivery_fee": fee,
        "delivery_gst_percent": delivery_gst_percent,
        "delivery_gst": delivery_gst,
        "pg_fee_percent": pay["pg_fee_percent"],
        "pg_fee_gst_percent": pay["gateway_gst_percent"],
        "route_distance_km": route.distance_km,
        "route_duration_min": route.duration_min,
        "route_provider": route.provider,
        "stores": [
            {
                "id": str(s.id),
                "name": s.name,
                "logo": s.logo,
                "type": s.type,
                "lat": s.lat,
                "lng": s.lng,
                "distance_km": round(haversine_km(s.lat, s.lng, data.lat, data.lng), 2),  # type: ignore[arg-type]
            }
            for s in ordered
        ],
    }


async def price_multi_store(
    data: MultiStoreCheckoutIn, customer: User
) -> dict[str, Any]:
    from app.services.order_service import (
        _next_order_number,
        create_customer_order,
        distance_fee,
        get_delivery_pay,
    )

    cfg = await get_multi_settings()
    if not cfg["enabled"]:
        raise HTTPException(status_code=400, detail="Multi-store ordering is off")
    if data.coupon_code or data.delivery_coupon_code:
        raise HTTPException(
            status_code=400, detail="Coupons are not available for multi-store orders"
        )
    if not data.stores:
        raise HTTPException(status_code=400, detail="Cart is empty")
    if len(data.stores) < 2:
        raise HTTPException(status_code=400, detail="Choose at least 2 stores")
    if len(data.stores) > cfg["max_stores"]:
        raise HTTPException(
            status_code=400,
            detail=f"Up to {cfg['max_stores']} stores per order",
        )
    store_ids = [str(s.store_id) for s in data.stores]
    if len(set(store_ids)) != len(store_ids):
        raise HTTPException(status_code=400, detail="Same store added twice")
    quote = await quote_multi_store(
        MultiStoreQuoteIn(
            store_ids=store_ids,
            lat=data.lat,
            lng=data.lng,
            address=data.address,
            optimize_by=data.optimize_by,
        )
    )
    stores = await _load_stores(store_ids)
    store_by_id = {str(s.id): s for s in stores}
    ordered_ids = [str(s["id"]) for s in quote["stores"]]
    location = RestaurantLocation(lat=data.lat, lng=data.lng, address=data.address)
    service = RestaurantService(method="delivery", location=location)
    group_id = _group_code()
    trip_id = _trip_code()

    children: list[Order] = []
    stop_orders: dict[str, list[str]] = {}
    for line in data.stores:
        store = store_by_id.get(str(line.store_id))
        if store is None:
            raise HTTPException(status_code=404, detail="Store not found")
        raw_items = line.items or []
        if not raw_items:
            raise HTTPException(status_code=400, detail=f"Cart is empty for {store.name}")
        items = [OrderItem(**item) for item in raw_items]
        child = Order(
            store=store.id,
            items=items,
            order_type="app",
            payment_method="upi",
            payment_status="unpaid",
            status="pending",
            order_total=0.0,
            customer_phone=data.phone,
            restaurant_service=service,
            user_id=str(customer.id),
            group_id=group_id,
            created_at=now_ist(),
        )
        priced = await create_customer_order(child, customer, insert=False)
        priced.delivery_fee = 0.0
        priced.delivery_gst_percent = 0.0
        priced.delivery_gst = 0.0
        priced.free_delivery_by_store = False
        priced.delivery_coupon_code = None
        priced.delivery_coupon_amount = 0.0
        priced.coupon_code = None
        priced.coupon_amount = 0.0
        priced.wallet_amount = 0.0
        priced.cash_amount = 0.0
        if priced.gst_inclusive:
            priced.order_total = round(float(priced.subtotal or 0.0), 2)
        else:
            priced.order_total = round(
                float(priced.subtotal or 0.0) + float(priced.gst_amount or 0.0), 2
            )
        priced.amount_collected = priced.order_total
        priced.upi_amount = priced.order_total
        priced.order_id = await _next_order_number(store, app=True)
        priced.group_id = group_id
        priced.created_at = now_ist()
        priced.updated_at = now_ist()
        children.append(priced)
        stop_orders.setdefault(str(store.id), []).append(priced.order_id or "")

    subtotal = round(sum(float(c.subtotal or 0.0) for c in children), 2)
    gst_amount = round(sum(float(c.gst_amount or 0.0) for c in children), 2)
    discount_amount = round(sum(float(c.discount_amount or 0.0) for c in children), 2)
    delivery_fee = round(float(quote["delivery_fee"]), 2)
    delivery_gst_percent = round(float(quote["delivery_gst_percent"]), 2)
    delivery_gst = round(float(quote["delivery_gst"]), 2)
    pre_wallet_total = round(
        sum(float(c.order_total or 0.0) for c in children)
        + delivery_fee
        + delivery_gst,
        2,
    )
    for child in children:
        child.group_total = pre_wallet_total

    route_order = ordered_ids
    stops: list[DeliveryStop] = []
    for index, sid in enumerate(route_order):
        store = store_by_id[sid]
        stops.append(
            DeliveryStop(
                store=store.id,
                store_name=store.name,
                order_ids=stop_orders.get(sid, []),
                lat=float(store.lat),  # type: ignore[arg-type]
                lng=float(store.lng),  # type: ignore[arg-type]
                sequence=index,
            )
        )

    group = OrderGroup(
        group_id=group_id,
        customer=customer.id,  # type: ignore[arg-type]
        user_id=str(customer.id),
        order_ids=[c.order_id or "" for c in children],
        store_ids=[store_by_id[sid].id for sid in route_order],
        store_names=[store_by_id[sid].name for sid in route_order],
        subtotal=subtotal,
        delivery_fee=delivery_fee,
        delivery_gst_percent=delivery_gst_percent,
        delivery_gst=delivery_gst,
        gst_amount=gst_amount,
        discount_amount=discount_amount,
        wallet_amount=0.0,
        order_total=pre_wallet_total,
        payment_method="upi",
        payment_status="unpaid",
        upi_amount=pre_wallet_total,
        status="pending",
        drop_lat=data.lat,
        drop_lng=data.lng,
        drop_address=data.address,
        customer_phone=data.phone,
        created_at=now_ist(),
        updated_at=now_ist(),
    )
    trip = DeliveryTrip(
        trip_id=trip_id,
        group_id=group_id,
        customer=customer.id,  # type: ignore[arg-type]
        user_id=str(customer.id),
        order_ids=[c.order_id or "" for c in children],
        stops=stops,
        drop_lat=data.lat,
        drop_lng=data.lng,
        drop_address=data.address,
        customer_phone=data.phone,
        status="pending",
        delivery_fee=delivery_fee,
        route_distance_km=quote["route_distance_km"],
        route_duration_min=quote["route_duration_min"],
        route_provider=quote["route_provider"],
        route_optimize_by=quote["optimize_by"],
        created_at=now_ist(),
        updated_at=now_ist(),
    )
    return {
        "group": group,
        "orders": children,
        "trip": trip,
        "requested_wallet": round(max(0.0, float(data.wallet_amount or 0.0)), 2),
        "charge": pre_wallet_total,
        "quote": quote,
    }


async def _insert_bundle(bundle: dict[str, Any], customer: User, requested_wallet: float) -> OrderGroup:
    """Idempotently insert a priced bundle and apply group wallet."""
    from app.services.order_service import _broadcast_order_event
    from app.services.wallet_service import (
        apply_wallet_to_group,
        issue_for_order,
        wallet_balance,
    )

    group_data = bundle["group"]
    group = group_data if isinstance(group_data, OrderGroup) else OrderGroup(**group_data)
    existing = await OrderGroup.find_one(OrderGroup.group_id == group.group_id)
    if existing is not None:
        return existing

    await group.insert()
    children: list[Order] = []
    for raw in bundle["orders"]:
        child = raw if isinstance(raw, Order) else Order(**raw)
        child.payment_status = "paid"
        child.amount_collected = child.order_total
        child.upi_amount = child.order_total
        child.updated_at = now_ist()
        try:
            await child.insert()
        except Exception:
            found = await Order.find_one(Order.order_id == child.order_id)
            if found is None:
                raise
            child = found
        children.append(child)
    group.orders = [c.id for c in children if c.id is not None]
    trip_data = bundle["trip"]
    trip = trip_data if isinstance(trip_data, DeliveryTrip) else DeliveryTrip(**trip_data)
    trip.group = group.id
    trip.orders = [c.id for c in children if c.id is not None]
    await trip.insert()
    group.trip = trip.id

    applied = 0.0
    if requested_wallet > 0:
        balance = await wallet_balance(customer)
        use = round(min(float(requested_wallet), balance, float(group.order_total)), 2)
        if use > 0:
            applied = await apply_wallet_to_group(
                customer, use, group.group_id, group.id  # type: ignore[arg-type]
            )
    group.wallet_amount = applied
    group.order_total = round(max(0.0, float(group.order_total) - applied), 2)
    group.upi_amount = group.order_total
    group.payment_status = "paid"
    group.status = "confirmed"
    group.updated_at = now_ist()
    await group.save()
    for child in children:
        child.group_total = group.order_total
        await child.save()
    try:
        from app.services.settlement_service import ensure_group_settlements

        await ensure_group_settlements(group)
    except Exception:
        pass
    if children:
        try:
            await issue_for_order(children[0])
        except Exception:
            pass
    for child in children:
        await _broadcast_order_event(child, "new_order")
        await _broadcast_order_event(child, "payment_updated")
    return group


async def create_multi_store_checkout(
    data: MultiStoreCheckoutIn, customer: User
) -> dict[str, Any]:
    from app.services.wallet_service import wallet_balance

    bundle = await price_multi_store(data, customer)
    total = round(float(bundle["charge"]), 2)
    requested_wallet = round(max(0.0, float(bundle.get("requested_wallet") or 0.0)), 2)
    balance = 0.0
    if requested_wallet > 0:
        try:
            balance = await wallet_balance(customer)
        except Exception:
            balance = 0.0
    wallet_use = round(min(requested_wallet, balance, total), 2)
    charge = round(total - wallet_use, 2)
    group: OrderGroup = bundle["group"]
    if charge < 1:
        paid = await _insert_bundle(bundle, customer, wallet_use)
        return {
            "state": "COMPLETED",
            "group_id": paid.group_id,
            "order_ids": paid.order_ids,
        }

    settings = get_settings()
    if not settings.phonepe_tsp_platform_mid:
        paid = await _insert_bundle(bundle, customer, wallet_use)
        return {
            "state": "COMPLETED",
            "group_id": paid.group_id,
            "order_ids": paid.order_ids,
        }

    from app.services import tsp_service
    from app.services.order_service import get_delivery_pay
    from app.services.payment_fee_service import gateway_charge

    pay_settings = await get_delivery_pay()
    pg = gateway_charge(
        charge,
        float(pay_settings["pg_fee_percent"]),
        float(pay_settings["gateway_gst_percent"]),
    )
    group.pg_fee_percent = pg["fee_percent"]
    group.pg_fee_gst_percent = pg["gst_percent"]
    group.pg_fee = pg["fee"]
    group.pg_fee_gst = pg["fee_gst"]
    group.payable_total = pg["payable_total"]
    key = hashlib.md5(
        f"{customer.id}|{','.join(group.order_ids)}|{total}|{requested_wallet}|{group.payable_total}".encode()
    ).hexdigest()[:16]
    window = now_ist() - timedelta(minutes=10)
    dup = await TspPayment.find_one(
        TspPayment.kind == "app_group",
        TspPayment.state == "PENDING",
        TspPayment.created_at >= window,  # type: ignore[operator]
    )
    if dup is not None and (dup.payload or {}).get("cart_key") == key and dup.redirect_url:
        return {
            "redirect_url": dup.redirect_url,
            "ref": dup.ref,
            "group_id": group.group_id,
            "order_ids": group.order_ids,
        }
    ref = f"TSP-GROUP-{secrets.token_hex(4).upper()}"
    redirect = f"{settings.frontend_app_url}/tsp-return?ref={ref}&app=1"
    payable_total = round(float(group.payable_total or charge), 2)
    pay = await tsp_service.create_payment(
        ref, round(payable_total * 100), settings.phonepe_tsp_platform_mid, redirect
    )
    now = now_ist()
    first_store = group.store_ids[0] if group.store_ids else None
    try:
        await TspPayment(
            ref=ref,
            kind="app_group",
            store=first_store,
            amount=payable_total,
            mid=settings.phonepe_tsp_platform_mid,
            state="PENDING",
            redirect_url=pay["redirect_url"],
            pg_order_id=pay.get("order_id") or "",
            payload={
                "user": str(customer.id),
                "group": group.model_dump(mode="json"),
                "orders": [o.model_dump(mode="json") for o in bundle["orders"]],
                "trip": bundle["trip"].model_dump(mode="json"),
                "requested_wallet": wallet_use,
                "cart_key": key,
            },
            created_at=now,
            updated_at=now,
        ).insert()
    except Exception:
        existing = await TspPayment.find_one(TspPayment.ref == ref)
        if existing is not None and existing.redirect_url:
            return {
                "redirect_url": existing.redirect_url,
                "ref": ref,
                "group_id": group.group_id,
                "order_ids": group.order_ids,
            }
        raise
    return {
        "redirect_url": pay["redirect_url"],
        "ref": ref,
        "group_id": group.group_id,
        "order_ids": group.order_ids,
    }


async def birth_group_payment(rec: TspPayment) -> str:
    from app.models.database import User as UserDoc

    payload = rec.payload or {}
    if payload.get("group_born"):
        return "COMPLETED"
    user_id = str(payload.get("user") or "")
    customer = await UserDoc.get(user_id) if user_id else None
    if customer is None:
        return "COMPLETED"
    bundle = {
        "group": payload.get("group"),
        "orders": payload.get("orders") or [],
        "trip": payload.get("trip"),
    }
    if not bundle["group"] or not bundle["orders"] or not bundle["trip"]:
        return "COMPLETED"
    raw_group = bundle["group"]
    if isinstance(raw_group, OrderGroup):
        if not raw_group.payment_ref:
            raw_group.payment_ref = rec.ref
    elif isinstance(raw_group, dict) and not raw_group.get("payment_ref"):
        raw_group["payment_ref"] = rec.ref
    group = await _insert_bundle(
        bundle, customer, float(payload.get("requested_wallet") or 0.0)
    )
    rec.payload["group_born"] = True
    rec.payload["group_id"] = group.group_id
    rec.payload["order_ids_born"] = group.order_ids
    await rec.save()
    return "COMPLETED"


async def get_group_for_customer(group_id: str, customer: User) -> dict[str, Any]:
    group = await OrderGroup.find_one(OrderGroup.group_id == group_id)
    if group is None:
        raise HTTPException(status_code=404, detail="Order group not found")
    if group.user_id != str(customer.id):
        raise HTTPException(status_code=403, detail="Not your order")
    orders = await Order.find(In(Order.order_id, group.order_ids)).to_list()
    trip = await DeliveryTrip.find_one(DeliveryTrip.group_id == group_id)
    trip_data = trip.model_dump(mode="json") if trip else None
    if trip is not None and trip.delivery_partner_id is not None:
        partner = await DeliveryPartner.get(trip.delivery_partner_id)
        if partner is not None:
            trip_data["rider"] = {
                "id": str(partner.id),
                "name": partner.name,
                "phone": partner.phone,
                "image": partner.profile_image,
            }
    return {
        "group": group.model_dump(mode="json"),
        "orders": [o.model_dump(mode="json") for o in orders],
        "trip": trip_data,
    }


async def get_group_admin(group_id: str) -> dict[str, Any]:
    group = await OrderGroup.find_one(OrderGroup.group_id == group_id)
    if group is None:
        raise HTTPException(status_code=404, detail="Order group not found")
    orders = await Order.find(In(Order.order_id, group.order_ids)).to_list()
    trip = await DeliveryTrip.find_one(DeliveryTrip.group_id == group_id)
    trip_data = trip.model_dump(mode="json") if trip else None
    if trip is not None and trip.delivery_partner_id is not None:
        partner = await DeliveryPartner.get(trip.delivery_partner_id)
        if partner is not None:
            trip_data["rider"] = {
                "id": str(partner.id),
                "name": partner.name,
                "phone": partner.phone,
                "image": partner.profile_image,
            }
    return {
        "group": group.model_dump(mode="json"),
        "orders": [o.model_dump(mode="json") for o in orders],
        "trip": trip_data,
    }


async def list_customer_groups(customer: User) -> list[dict[str, Any]]:
    groups = (
        await OrderGroup.find(OrderGroup.user_id == str(customer.id))
        .sort("-created_at")
        .limit(50)
        .to_list()
    )
    return [g.model_dump(mode="json") for g in groups]


# --- Rider trip lifecycle -------------------------------------------------


async def refresh_group_status(group_id: str) -> OrderGroup | None:
    group = await OrderGroup.find_one(OrderGroup.group_id == group_id)
    if group is None:
        return None
    children = await Order.find(In(Order.order_id, group.order_ids)).to_list()
    if not children:
        return group
    statuses = [c.status for c in children]
    if all(s == "delivered" for s in statuses):
        group.status = "delivered"
    elif all(s in ("cancelled", "rejected") for s in statuses):
        group.status = "cancelled"
    elif any(s == "handed_over" for s in statuses):
        group.status = "picked_up"
    elif all(s == "ready" for s in statuses):
        group.status = "ready"
    elif any(s == "preparing" for s in statuses):
        group.status = "preparing"
    elif any(s == "confirmed" for s in statuses):
        group.status = "confirmed"
    group.updated_at = now_ist()
    await group.save()
    return group


async def mark_group_stop_ready(order: Order) -> DeliveryTrip | None:
    """A child store marked ready. When every stop is ready, ask a rider."""
    if not order.group_id:
        return None
    trip = await DeliveryTrip.find_one(DeliveryTrip.group_id == order.group_id)
    if trip is None:
        return None
    changed = False
    for stop in trip.stops:
        if order.order_id and order.order_id in stop.order_ids:
            if stop.status == "pending":
                stop.status = "ready"
                changed = True
            stop.pickup_ready_at = order.pickup_ready_at or now_ist()
    trip.updated_at = now_ist()
    await trip.save()
    await refresh_group_status(order.group_id)
    if changed and all(stop.status in ("ready", "picked_up") for stop in trip.stops):
        await ensure_trip_rider(trip)
    return trip


async def _trip_payload(trip: DeliveryTrip) -> dict[str, Any]:
    return trip.model_dump(mode="json")


async def _broadcast_trip(trip: DeliveryTrip, event: str = "trip_updated") -> None:
    message = {"event": event, "data": await _trip_payload(trip)}
    for stop in trip.stops:
        await manager.broadcast_to_store(str(stop.store), message)
    if trip.delivery_partner_id is not None:
        await manager.broadcast_to_partner(str(trip.delivery_partner_id), message)


async def _trip_is_fresh(trip: DeliveryTrip) -> bool:
    if trip.delivery_partner_id is None or trip.delivery_accepted:
        return False
    if trip.delivery_requested_at is None:
        return False
    return now_ist() - trip.delivery_requested_at < timedelta(minutes=1)


async def _partner_has_active_trip(partner_id: PydanticObjectId) -> bool:
    held = await DeliveryTrip.find_one(
        DeliveryTrip.delivery_partner_id == partner_id,
        In(DeliveryTrip.status, ["requested", "accepted", "picked_up"]),
    )
    if held is not None:
        return True
    order = await Order.find_one(
        Order.delivery_partner_id == partner_id,
        In(Order.status, ["handed_over"]),
    )
    return order is not None


def _apply_route_legs(trip: DeliveryTrip, route: Any) -> None:
    """Store the road leg for each stop plus the final store -> drop leg."""
    legs = getattr(route, "leg_distance_km", None) or []
    mins = getattr(route, "leg_duration_min", None) or []
    if len(legs) < len(trip.stops) + 1:
        return
    for index, stop in enumerate(trip.stops):
        stop.leg_distance_km = legs[index]
        stop.leg_duration_min = mins[index]
    trip.drop_leg_distance_km = legs[len(trip.stops)]
    trip.drop_leg_duration_min = mins[len(trip.stops)]


async def _set_trip_partner(trip: DeliveryTrip, partner: DeliveryPartner) -> None:
    trip.delivery_partner_id = partner.id
    trip.delivery_accepted = True
    trip.delivery_requested_at = None
    trip.status = "accepted"
    trip.updated_at = now_ist()
    await trip.save()
    children = await Order.find(In(Order.order_id, trip.order_ids)).to_list()
    for child in children:
        child.delivery_partner_id = partner.id
        child.delivery_accepted = True
        child.updated_at = now_ist()
        await child.save()
    await _broadcast_trip(trip, "trip_updated")


async def request_trip_rider(trip: DeliveryTrip) -> DeliveryPartner | None:
    if trip.delivery_partner_id is not None:
        return await DeliveryPartner.get(trip.delivery_partner_id)
    if not trip.stops or any(s.status not in ("ready", "picked_up") for s in trip.stops):
        return None
    if trip.status in ("picked_up", "delivered", "cancelled"):
        return None
    tried = set(trip.delivery_tried or [])
    fresh_since = now_ist() - timedelta(minutes=10)
    candidates = await DeliveryPartner.find(
        DeliveryPartner.is_approved == True,  # noqa: E712
        DeliveryPartner.is_available == True,  # noqa: E712
    ).to_list()
    best: DeliveryPartner | None = None
    best_route = None
    best_cost = float("inf")
    for partner in candidates:
        if partner.id in tried:
            continue
        if partner.last_lat is None or partner.last_lng is None:
            continue
        if partner.last_seen is None or partner.last_seen < fresh_since:
            continue
        if await _partner_has_active_trip(partner.id):
            continue
        route = await optimize_stops(
            [{"lat": s.lat, "lng": s.lng} for s in trip.stops],
            float(trip.drop_lat or 0.0),
            float(trip.drop_lng or 0.0),
            optimize_by=trip.route_optimize_by or "eta",
            rider_lat=partner.last_lat,
            rider_lng=partner.last_lng,
        )
        cost = route.duration_min if trip.route_optimize_by == "eta" else route.distance_km
        if best is None or cost < best_cost:
            best = partner
            best_route = route
            best_cost = cost
    if best is None or best_route is None:
        return None
    ordered = [trip.stops[i] for i in best_route.order]
    for index, stop in enumerate(ordered):
        stop.sequence = index
    trip.stops = ordered
    trip.route_distance_km = best_route.distance_km
    trip.route_duration_min = best_route.duration_min
    trip.route_provider = best_route.provider
    trip.route_optimize_by = best_route.optimize_by
    _apply_route_legs(trip, best_route)
    trip.delivery_partner_id = best.id
    trip.delivery_accepted = False
    trip.delivery_requested_at = now_ist()
    trip.status = "requested"
    trip.updated_at = now_ist()
    if best.id not in tried:
        trip.delivery_tried = [*list(trip.delivery_tried or []), best.id]
    await trip.save()
    children = await Order.find(In(Order.order_id, trip.order_ids)).to_list()
    for child in children:
        child.delivery_partner_id = best.id
        child.delivery_accepted = False
        child.updated_at = now_ist()
        await child.save()
    await _broadcast_trip(trip, "trip_requested")
    if best.user_id is not None:
        from app.services.push_service import send_to_user

        await send_to_user(
            str(best.user_id),
            "Multi-store pickup",
            f"{len(trip.stops)} stops · Rs.{trip.delivery_fee:.0f}",
            {"trip_id": trip.trip_id, "group_id": trip.group_id},
        )
    return best


async def ensure_trip_rider(trip: DeliveryTrip) -> DeliveryPartner | None:
    if trip.delivery_partner_id is not None and trip.delivery_accepted:
        return await DeliveryPartner.get(trip.delivery_partner_id)
    if await _trip_is_fresh(trip):
        return await DeliveryPartner.get(trip.delivery_partner_id)
    if trip.delivery_partner_id is not None and not trip.delivery_accepted:
        trip.delivery_partner_id = None
        trip.delivery_requested_at = None
        trip.status = "pending"
        await trip.save()
        children = await Order.find(In(Order.order_id, trip.order_ids)).to_list()
        for child in children:
            child.delivery_partner_id = None
            child.delivery_accepted = False
            await child.save()
    return await request_trip_rider(trip)


async def assign_trip_to_partner(trip: DeliveryTrip, partner: DeliveryPartner) -> DeliveryTrip:
    await _set_trip_partner(trip, partner)
    if partner.user_id is not None:
        from app.services.push_service import send_to_user

        await send_to_user(
            str(partner.user_id),
            "Multi-store pickup",
            f"{len(trip.stops)} stops assigned to you",
            {"trip_id": trip.trip_id, "group_id": trip.group_id},
        )
    return trip


async def accept_trip_request(trip_id: str, current_user: User) -> DeliveryTrip:
    partner = await DeliveryPartner.find_one(DeliveryPartner.user_id == current_user.id)
    if partner is None:
        raise HTTPException(status_code=404, detail="Delivery profile not found")
    trip = await DeliveryTrip.find_one(DeliveryTrip.trip_id == trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail="Trip not found")
    if trip.delivery_partner_id != partner.id or trip.delivery_accepted:
        raise HTTPException(status_code=400, detail="No pending request for you")
    if not await _trip_is_fresh(trip):
        trip.delivery_partner_id = None
        trip.delivery_requested_at = None
        trip.status = "pending"
        await trip.save()
        await ensure_trip_rider(trip)
        raise HTTPException(status_code=410, detail="Request expired. Passed to next rider.")
    if partner.last_lat is not None and partner.last_lng is not None:
        route = await optimize_stops(
            [{"lat": s.lat, "lng": s.lng} for s in trip.stops],
            float(trip.drop_lat or 0.0),
            float(trip.drop_lng or 0.0),
            optimize_by=trip.route_optimize_by or "eta",
            rider_lat=partner.last_lat,
            rider_lng=partner.last_lng,
        )
        trip.stops = [trip.stops[i] for i in route.order]
        for index, stop in enumerate(trip.stops):
            stop.sequence = index
        trip.route_distance_km = route.distance_km
        trip.route_duration_min = route.duration_min
        trip.route_provider = route.provider
        _apply_route_legs(trip, route)
    await _set_trip_partner(trip, partner)
    if trip.user_id:
        from app.services.push_service import send_to_user

        await send_to_user(
            trip.user_id,
            "Rider accepted",
            f"{len(trip.stops)} store pickup is on the way",
            {"group_id": trip.group_id},
        )
    return trip


async def reject_trip_request(trip_id: str, current_user: User) -> None:
    partner = await DeliveryPartner.find_one(DeliveryPartner.user_id == current_user.id)
    if partner is None:
        raise HTTPException(status_code=404, detail="Delivery profile not found")
    trip = await DeliveryTrip.find_one(DeliveryTrip.trip_id == trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail="Trip not found")
    if trip.delivery_partner_id != partner.id or trip.delivery_accepted:
        return
    trip.delivery_partner_id = None
    trip.delivery_accepted = False
    trip.delivery_requested_at = None
    trip.status = "pending"
    await trip.save()
    children = await Order.find(In(Order.order_id, trip.order_ids)).to_list()
    for child in children:
        child.delivery_partner_id = None
        child.delivery_accepted = False
        await child.save()
    await _broadcast_trip(trip, "trip_rejected")
    await ensure_trip_rider(trip)


async def pickup_trip_stop(trip_id: str, stop_id: str, current_user: User) -> DeliveryTrip:
    partner = await DeliveryPartner.find_one(DeliveryPartner.user_id == current_user.id)
    if partner is None:
        raise HTTPException(status_code=404, detail="Delivery profile not found")
    trip = await DeliveryTrip.find_one(DeliveryTrip.trip_id == trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail="Trip not found")
    if trip.delivery_partner_id != partner.id or not trip.delivery_accepted:
        raise HTTPException(status_code=403, detail="This trip is not assigned to you")
    if trip.status in ("delivered", "cancelled"):
        raise HTTPException(status_code=400, detail="Trip is closed")
    stop = None
    for candidate in trip.stops:
        if str(candidate.store) == stop_id or str(candidate.store) == str(stop_id):
            stop = candidate
            break
    if stop is None:
        raise HTTPException(status_code=404, detail="Stop not found")
    if stop.status == "pending":
        raise HTTPException(status_code=400, detail="Store has not marked this order ready")
    if stop.status != "picked_up":
        stop.status = "picked_up"
        stop.picked_up_at = now_ist()
    if not trip.delivery_otp:
        trip.delivery_otp = f"{random.randint(0, 9999):04d}"
    if all(s.status == "picked_up" for s in trip.stops):
        trip.status = "picked_up"
    trip.updated_at = now_ist()
    await trip.save()
    children = await Order.find(In(Order.order_id, stop.order_ids)).to_list()
    for child in children:
        child.status = "handed_over"
        child.pickup_lat = partner.last_lat
        child.pickup_lng = partner.last_lng
        child.delivery_otp = trip.delivery_otp
        child.updated_at = now_ist()
        await child.save()
        from app.services.order_service import _broadcast_order_event

        await _broadcast_order_event(child, "order_updated")
    await refresh_group_status(trip.group_id)
    await _broadcast_trip(trip, "trip_updated")
    return trip


async def complete_trip(
    trip_id: str, otp: str, current_user: User
) -> DeliveryTrip:
    partner = await DeliveryPartner.find_one(DeliveryPartner.user_id == current_user.id)
    if partner is None:
        raise HTTPException(status_code=404, detail="Delivery profile not found")
    trip = await DeliveryTrip.find_one(DeliveryTrip.trip_id == trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail="Trip not found")
    if trip.delivery_partner_id != partner.id:
        raise HTTPException(status_code=403, detail="This trip is not assigned to you")
    if trip.status != "picked_up":
        raise HTTPException(status_code=400, detail="Pick up every store first")
    code = (otp or "").strip()
    if len(code) != 4 or not code.isdigit():
        raise HTTPException(status_code=400, detail="Enter the 4-digit OTP")
    from app.services.order_service import _broadcast_order_event, get_delivery_pay

    pay = await get_delivery_pay()
    gross = round(float(trip.delivery_fee or 0.0), 2)
    trip.sopzy_commission = round(gross * float(pay["commission_percent"]) / 100, 2)
    rider_tds = round(gross * float(pay["rider_tds_percent"]) / 100, 2)
    trip.rider_payout = round(gross - trip.sopzy_commission - rider_tds, 2)
    trip.status = "delivered"
    trip.updated_at = now_ist()
    await trip.save()
    try:
        from app.models.database import Settlement as _Settlement
        from app.services.settlement_service import refresh_settlement as _refresh

        rec = await _Settlement.find_one(
            _Settlement.key == f"rider:trip:{trip.trip_id}"
        )
        if rec is not None:
            await _refresh(rec)
    except Exception:
        pass
    children = await Order.find(In(Order.order_id, trip.order_ids)).to_list()
    for child in children:
        child.status = "delivered"
        child.payment_status = "paid"
        child.rider_payout = 0.0
        child.sopzy_commission = 0.0
        child.updated_at = now_ist()
        await child.save()
        await _broadcast_order_event(child, "order_updated")
    try:
        from app.services.referral_service import record_referral_delivery

        await record_referral_delivery(partner, len(children))
    except Exception:
        pass
    await refresh_group_status(trip.group_id)
    await _broadcast_trip(trip, "trip_delivered")
    if trip.user_id:
        from app.services.push_service import send_to_user

        await send_to_user(
            trip.user_id,
            "Delivered",
            "Your multi-store order is delivered. Enjoy!",
            {"group_id": trip.group_id},
        )
    return trip


async def handover_group_order(order: Order) -> tuple[Order, str]:
    trip = await DeliveryTrip.find_one(DeliveryTrip.group_id == order.group_id)
    if trip is None:
        raise HTTPException(status_code=404, detail="Trip not found")
    if trip.delivery_partner_id is None or not trip.delivery_accepted:
        await ensure_trip_rider(trip)
        fresh = await DeliveryTrip.get(trip.id)
        if fresh is not None:
            trip = fresh
        if trip.delivery_partner_id is None:
            raise HTTPException(
                status_code=400,
                detail="No riders available right now. Assign manually.",
            )
        raise HTTPException(
            status_code=400,
            detail="Waiting for rider to accept. Assign manually to override.",
        )
    if not trip.delivery_otp:
        trip.delivery_otp = f"{random.randint(0, 9999):04d}"
        await trip.save()
    stop = None
    for candidate in trip.stops:
        if order.order_id and order.order_id in candidate.order_ids:
            stop = candidate
            break
    if stop is None:
        raise HTTPException(status_code=400, detail="This order is not in the trip")
    if stop.status != "picked_up":
        stop.status = "picked_up"
        stop.picked_up_at = now_ist()
    order.status = "handed_over"
    order.delivery_otp = trip.delivery_otp
    order.updated_at = now_ist()
    await order.save()
    if all(s.status == "picked_up" for s in trip.stops):
        trip.status = "picked_up"
    trip.updated_at = now_ist()
    await trip.save()
    await refresh_group_status(trip.group_id)
    await _broadcast_trip(trip, "trip_updated")
    from app.services.order_service import _broadcast_order_event

    await _broadcast_order_event(order, "order_updated")
    return order, trip.delivery_otp


async def sweep_stale_trips() -> int:
    cutoff = now_ist() - timedelta(minutes=1)
    stale = await DeliveryTrip.find(
        DeliveryTrip.delivery_partner_id != None,  # noqa: E711
        DeliveryTrip.delivery_accepted == False,  # noqa: E712
        DeliveryTrip.delivery_requested_at != None,  # noqa: E711
        DeliveryTrip.delivery_requested_at < cutoff,
        DeliveryTrip.status == "requested",
    ).to_list()
    count = 0
    for trip in stale:
        trip.delivery_partner_id = None
        trip.delivery_requested_at = None
        trip.status = "pending"
        await trip.save()
        children = await Order.find(In(Order.order_id, trip.order_ids)).to_list()
        for child in children:
            child.delivery_partner_id = None
            child.delivery_accepted = False
            await child.save()
        await ensure_trip_rider(trip)
        count += 1
    ready = await DeliveryTrip.find(
        DeliveryTrip.status == "pending",
        DeliveryTrip.delivery_partner_id == None,  # noqa: E711
    ).to_list()
    for trip in ready:
        if trip.stops and all(s.status in ("ready", "picked_up") for s in trip.stops):
            await ensure_trip_rider(trip)
            count += 1
    return count


async def update_trip_location(partner: DeliveryPartner, lat: float, lng: float) -> None:
    trip = await DeliveryTrip.find_one(
        DeliveryTrip.delivery_partner_id == partner.id,
        In(DeliveryTrip.status, ["accepted", "picked_up"]),
    )
    if trip is None:
        return
    trip.rider_lat = lat
    trip.rider_lng = lng
    trip.updated_at = now_ist()
    await trip.save()
    await _broadcast_trip(trip, "trip_updated")


async def reject_group_child(order: Order, by_user_id: PydanticObjectId | None) -> Order:
    """One store rejects before pickup: remove its stop and reprice the trip."""
    trip = await DeliveryTrip.find_one(DeliveryTrip.group_id == order.group_id)
    if trip is None:
        raise HTTPException(status_code=404, detail="Trip not found")
    if any(stop.status == "picked_up" for stop in trip.stops):
        raise HTTPException(status_code=400, detail="Trip already picked up")
    group = await OrderGroup.find_one(OrderGroup.group_id == order.group_id)
    if group is None:
        raise HTTPException(status_code=404, detail="Order group not found")

    child_total = round(float(order.order_total or 0.0), 2)
    order.status = "rejected"
    order.order_total = 0.0
    order.refunded_amount = round(float(order.refunded_amount or 0.0) + child_total, 2)
    order.refund_reason = "Rejected by store"
    order.refunded_by = by_user_id
    order.refunded_at = now_ist()
    order.delivery_partner_id = None
    order.delivery_accepted = False
    order.updated_at = now_ist()
    await order.save()

    old_fee = round(float(trip.delivery_fee or 0.0), 2)
    trip.stops = [s for s in trip.stops if not (order.order_id and order.order_id in s.order_ids)]
    trip.order_ids = [oid for oid in trip.order_ids if oid != order.order_id]
    group.order_ids = [oid for oid in group.order_ids if oid != order.order_id]
    if order.id is not None:
        group.orders = [oid for oid in group.orders if oid != order.id]
    group.refunded_amount = round(float(group.refunded_amount or 0.0) + child_total, 2)
    group.refund_reason = "Store rejected one pickup"

    if not trip.stops:
        trip.status = "cancelled"
        trip.updated_at = now_ist()
        await trip.save()
        group.status = "cancelled"
        group.delivery_fee = 0.0
        group.order_total = 0.0
        group.upi_amount = 0.0
        group.updated_at = now_ist()
        await group.save()
        from app.services.order_service import _broadcast_order_event

        await _broadcast_order_event(order, "order_updated")
        await _broadcast_trip(trip, "trip_cancelled")
        return order

    cfg = await get_multi_settings()
    rider_lat = trip.rider_lat
    rider_lng = trip.rider_lng
    if trip.delivery_partner_id is not None:
        partner = await DeliveryPartner.get(trip.delivery_partner_id)
        if partner is not None and partner.last_lat is not None and partner.last_lng is not None:
            rider_lat = partner.last_lat
            rider_lng = partner.last_lng
    route = await optimize_stops(
        [{"lat": s.lat, "lng": s.lng} for s in trip.stops],
        float(trip.drop_lat or 0.0),
        float(trip.drop_lng or 0.0),
        optimize_by=trip.route_optimize_by or cfg["optimize_by"],
        rider_lat=rider_lat,
        rider_lng=rider_lng,
    )
    from app.services.order_service import distance_fee

    new_fee = distance_fee(
        route.distance_km,
        cfg["cust_base"],
        cfg["cust_per_km"],
        cfg["cust_free_km"],
    )
    trip.stops = [trip.stops[i] for i in route.order]
    for index, stop in enumerate(trip.stops):
        stop.sequence = index
    trip.delivery_fee = new_fee
    trip.route_distance_km = route.distance_km
    trip.route_duration_min = route.duration_min
    trip.route_provider = route.provider
    _apply_route_legs(trip, route)
    trip.updated_at = now_ist()
    await trip.save()

    group.delivery_fee = new_fee
    group.order_total = round(
        max(0.0, float(group.order_total or 0.0) - child_total + (new_fee - old_fee)), 2
    )
    group.upi_amount = group.order_total
    group.updated_at = now_ist()
    await group.save()
    await refresh_group_status(group.group_id)
    if trip.delivery_partner_id is not None:
        await _broadcast_trip(trip, "trip_updated")
    else:
        await ensure_trip_rider(trip)
    from app.services.order_service import _broadcast_order_event

    await _broadcast_order_event(order, "order_updated")
    return order
