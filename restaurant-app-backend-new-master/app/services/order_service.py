from collections.abc import Mapping
from datetime import UTC, date, datetime, timedelta
from typing import Any
import asyncio
import math
import random

from beanie import PydanticObjectId
from beanie.operators import In
from fastapi import HTTPException
from pydantic import BaseModel

from app.core.config import now_ist
from app.models.database import (
    DeliveryPartner,
    Order,
    OrderItem,
    RestaurantService,
    Store,
    TheatreScreen,
    TheatreService,
    User,
)
from app.models.schemas import (
    AssignDeliveryRequest,
    CafeCollectPaymentResponse,
    CompleteDeliveryRequest,
    OrderItemPayload,
    OrderPayload,
    OrderStatusUpdate,
    PartnerLocationUpdate,
    RestaurantCollectPaymentRequest,
    WebSocketEvent,
)
from app.services.route_service import point_eta
from app.services.ws_connection_manager import manager

THEATRE_STORE_TYPE = "theatre"
RESTAURANT_STORE_TYPE = "restaurant"


class StoreChargeConfig(BaseModel):
    type: str
    delivery_fee_enabled: bool
    delivery_fee: float
    gst_enabled: bool
    gst_percent: float
    gst_inclusive: bool = False
    gst_exempt: bool = False


class OrderCharges(BaseModel):
    subtotal: float
    delivery_fee: float
    gst_percent: float
    gst_amount: float
    gst_inclusive: bool
    gst_exempt: bool = False
    taxable_value: float = 0.0
    cgst_amount: float = 0.0
    sgst_amount: float = 0.0
    exempt_amount: float = 0.0
    order_total: float


def compute_order_charges(
    subtotal: float,
    config: StoreChargeConfig,
    theatre_service: TheatreService | None,
) -> OrderCharges:
    delivery_fee = 0.0
    if (
        config.type == THEATRE_STORE_TYPE
        and config.delivery_fee_enabled
        and theatre_service is not None
        and theatre_service.service == "deliver"
    ):
        delivery_fee = config.delivery_fee

    gst_exempt = bool(config.gst_enabled and config.gst_exempt)
    gst_percent = 0.0 if (not config.gst_enabled or gst_exempt) else config.gst_percent
    if gst_exempt:
        gst_amount = 0.0
        taxable_value = 0.0
        exempt_amount = round(subtotal, 2)
        order_total = round(subtotal + delivery_fee, 2)
    elif config.gst_inclusive:
        gst_amount = round(subtotal - subtotal / (1 + gst_percent / 100), 2)
        taxable_value = round(subtotal - gst_amount, 2)
        exempt_amount = 0.0
        order_total = round(subtotal + delivery_fee, 2)
    else:
        gst_amount = round(subtotal * gst_percent / 100, 2)
        taxable_value = round(subtotal, 2)
        exempt_amount = 0.0
        order_total = round(subtotal + delivery_fee + gst_amount, 2)
    cgst_amount = round(gst_amount / 2, 2)
    sgst_amount = round(gst_amount - cgst_amount, 2)

    return OrderCharges(
        subtotal=subtotal,
        delivery_fee=delivery_fee,
        gst_percent=gst_percent,
        gst_amount=gst_amount,
        gst_inclusive=config.gst_inclusive and not gst_exempt,
        gst_exempt=gst_exempt,
        taxable_value=taxable_value,
        cgst_amount=cgst_amount,
        sgst_amount=sgst_amount,
        exempt_amount=exempt_amount,
        order_total=order_total,
    )


def validate_theatre_service(
    store_type: str, theatre_service: TheatreService | None
) -> None:
    if store_type != THEATRE_STORE_TYPE:
        if theatre_service is not None:
            raise HTTPException(
                status_code=400,
                detail="Theatre service is only allowed for theatre stores",
            )
        return

    if theatre_service is None:
        raise HTTPException(
            status_code=400,
            detail="Theatre service details are required for theatre stores",
        )

    if theatre_service.service == "deliver" and not (
        theatre_service.screen and theatre_service.seat_number
    ):
        raise HTTPException(
            status_code=400,
            detail="Screen and seat number are required for seat delivery",
        )


def validate_restaurant_service(
    store_type: str, restaurant_service: RestaurantService | None
) -> None:
    if store_type in ("cafe", "tea_shop", "food_court"):
        return
    if store_type != RESTAURANT_STORE_TYPE:
        if restaurant_service is not None:
            raise HTTPException(
                status_code=400,
                detail="Restaurant service is only allowed for restaurant stores",
            )
        return

    if restaurant_service is None:
        raise HTTPException(
            status_code=400,
            detail="Restaurant service details are required for restaurant stores",
        )

    if restaurant_service.method == "dine_in" and not restaurant_service.table_number:
        raise HTTPException(
            status_code=400,
            detail="Table number is required for dine-in orders",
        )

    if restaurant_service.method == "delivery" and restaurant_service.location is None:
        raise HTTPException(
            status_code=400,
            detail="Delivery location is required for delivery orders",
        )


async def _ensure_screen_configured(
    store_oid: PydanticObjectId, screen_name: str | None
) -> None:
    screen = await TheatreScreen.find_one(
        TheatreScreen.store == store_oid,
        TheatreScreen.name == screen_name,
        TheatreScreen.status == True,  # noqa: E712
    )
    if not screen:
        raise HTTPException(
            status_code=400,
            detail=f"Screen '{screen_name}' is not a configured screen for this store",
        )


async def _next_order_number(store: Store, app: bool) -> str:
    """Max+1 numbering. Deletes never reuse a live number (no twins)."""
    import re

    prefix = store.store_id.upper().replace(" ", "-")
    pattern = f"^{re.escape(prefix)}-{'A' if app else ''}\\d+$"
    last = (
        await Order.find(Order.store == store.id, {"order_id": {"$regex": pattern}})
        .sort(-Order.order_id)
        .limit(1)
        .to_list()
    )
    num = 0
    if last and last[0].order_id:
        tail = last[0].order_id.rsplit("-", 1)[-1].lstrip("A")
        num = int(tail) if tail.isdigit() else 0
    infix = "-A" if app else "-"
    return f"{prefix}{infix}{num + 1:04d}"


async def create_order(data: Order) -> Order:
    if not data.items:
        raise HTTPException(
            status_code=400, detail="Order must contain at least one item"
        )

    if not data.store:
        raise HTTPException(status_code=400, detail="Store is required")

    if not data.quote_id:
        raise HTTPException(status_code=400, detail="Quote ID is required")

    for item in data.items:
        if item.row_total != item.item_price * item.quantity:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid row total for item {item.item_name}",
            )

    store = await Store.find_one(Store.id == data.store)
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")
    if not store.pos_enabled:
        raise HTTPException(
            status_code=403, detail="POS ordering is disabled for this store"
        )

    validate_theatre_service(store.type, data.theatre_service)
    validate_restaurant_service(store.type, data.restaurant_service)
    if data.theatre_service is not None and data.theatre_service.service == "deliver":
        await _ensure_screen_configured(data.store, data.theatre_service.screen)

    if not data.order_id:
        data.order_id = await _next_order_number(store, app=False)

    subtotal = sum(item.row_total for item in data.items)
    config = StoreChargeConfig.model_validate(store, from_attributes=True)
    charges = compute_order_charges(subtotal, config, data.theatre_service)
    data.subtotal = charges.subtotal
    data.delivery_fee = charges.delivery_fee
    data.gst_percent = charges.gst_percent
    data.gst_amount = charges.gst_amount
    data.gst_inclusive = charges.gst_inclusive
    data.gst_exempt = charges.gst_exempt
    data.taxable_value = charges.taxable_value
    data.cgst_amount = charges.cgst_amount
    data.sgst_amount = charges.sgst_amount
    data.exempt_amount = charges.exempt_amount
    data.order_total = charges.order_total
    data.payment_status = "unpaid"
    data.created_at = now_ist()

    await data.insert()
    await _broadcast_order_event(data, "new_order")
    return data


def _order_to_payload(order: Order) -> OrderPayload:
    return OrderPayload(
        _id=str(order.id),
        order_id=order.order_id,
        quote_id=order.quote_id,
        store=str(order.store),
        items=[OrderItemPayload(**item.model_dump()) for item in order.items],
        subtotal=order.subtotal,
        delivery_fee=order.delivery_fee,
        delivery_gst_percent=order.delivery_gst_percent,
        delivery_gst=order.delivery_gst,
        gst_percent=order.gst_percent,
        gst_amount=order.gst_amount,
        gst_inclusive=order.gst_inclusive,
        gst_exempt=bool(order.gst_exempt),
        taxable_value=float(order.taxable_value or 0.0),
        cgst_amount=float(order.cgst_amount or 0.0),
        sgst_amount=float(order.sgst_amount or 0.0),
        exempt_amount=float(order.exempt_amount or 0.0),
        discount_amount=float(order.discount_amount or 0.0),
        free_delivery_by_store=bool(order.free_delivery_by_store),
        wallet_amount=float(order.wallet_amount or 0.0),
        coupon_code=order.coupon_code,
        coupon_amount=float(order.coupon_amount or 0.0),
        delivery_coupon_code=order.delivery_coupon_code,
        delivery_coupon_amount=float(order.delivery_coupon_amount or 0.0),
        order_total=order.order_total,
        payment_method=order.payment_method,
        status=order.status,
        order_type=order.order_type,
        user_id=order.user_id,
        customer_phone=order.customer_phone,
        theatre_service=order.theatre_service,
        restaurant_service=order.restaurant_service,
        payment_status=order.payment_status,
        transaction_id=order.transaction_id,
        created_at=order.created_at,
        printed_at=order.printed_at,
        rider_lat=order.rider_lat,
        rider_lng=order.rider_lng,
        rider_payout=order.rider_payout,
        prep_minutes=order.prep_minutes,
        ready_by=order.ready_by,
        delivery_accepted=order.delivery_accepted,
        sopzy_commission=order.sopzy_commission,
        refund_items=[
            {"item_id": r.item_id, "item_name": r.item_name, "variant": r.variant, "quantity": r.quantity, "amount": r.amount}
            for r in (order.refund_items or [])
        ],
        refunded_amount=float(order.refunded_amount or 0.0),
        refund_reason=order.refund_reason,
    )


async def _broadcast_order_event(order: Order, event: str) -> None:
    payload = _order_to_payload(order)
    ws_event = WebSocketEvent(event=event, data=payload)
    message = ws_event.model_dump(mode="json", by_alias=True)
    await manager.broadcast_to_store(str(order.store), message)
    if order.order_id:
        await manager.broadcast_to_order(order.order_id, message)
    if order.delivery_partner_id is not None:
        await manager.broadcast_to_partner(str(order.delivery_partner_id), message)


async def get_orders_by_store(
    store_id: str, limit: int = 100, skip: int = 0, order_type: str | None = None
) -> tuple[list[Order], int]:
    store_oid = PydanticObjectId(store_id)
    if order_type == "pos":
        # Counter billing: POS + Captain POS. App orders live on Sopzy page.
        query = Order.find(Order.store == store_oid, Order.order_type != "app")
    elif order_type == "app":
        query = Order.find(Order.store == store_oid, Order.order_type == "app")
    else:
        query = Order.find(Order.store == store_oid)
    total = await query.count()
    items = await query.sort(-Order.created_at).skip(skip).limit(limit).to_list()
    return items, total


async def get_today_orders(
    store_id: str, limit: int = 100, skip: int = 0
) -> list[Order]:
    store_oid = PydanticObjectId(store_id)
    today = now_ist().date()
    start_of_day = datetime.combine(today, datetime.min.time())
    end_of_day = datetime.combine(today, datetime.max.time())

    return (
        await Order.find(
            Order.store == store_oid,
            Order.created_at >= start_of_day,  # type: ignore[operator]
            Order.created_at <= end_of_day,  # type: ignore[operator]
        )
        .skip(skip)
        .limit(limit)
        .to_list()
    )


async def get_order_by_id(store_id: str, order_id: str) -> Order:
    store_oid = PydanticObjectId(store_id)
    # Internal _id first: order numbers can twin after deletes.
    # Store match enforced so no cross-store leak.
    if PydanticObjectId.is_valid(order_id):
        by_pk = await Order.find_one(
            Order.id == PydanticObjectId(order_id), Order.store == store_oid
        )
        if by_pk:
            return by_pk
    order = await Order.find_one(Order.store == store_oid, Order.order_id == order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


async def get_orders_by_date(
    store_id: str,
    target_date: date,
    limit: int = 100,
    skip: int = 0,
) -> list[Order]:
    store_oid = PydanticObjectId(store_id)
    start_of_day = datetime.combine(target_date, datetime.min.time())
    end_of_day = datetime.combine(target_date, datetime.max.time())

    return (
        await Order.find(
            Order.store == store_oid,
            Order.created_at >= start_of_day,  # type: ignore[operator]
            Order.created_at <= end_of_day,  # type: ignore[operator]
        )
        .skip(skip)
        .limit(limit)
        .to_list()
    )


async def get_orders_by_date_range(
    store_id: str,
    start_date: date,
    end_date: date,
    limit: int = 1000,
    skip: int = 0,
) -> list[Order]:
    store_oid = PydanticObjectId(store_id)
    start_dt = datetime.combine(start_date, datetime.min.time())
    end_dt = datetime.combine(end_date, datetime.max.time())

    orders = (
        await Order.find(
            Order.store == store_oid,
            Order.created_at >= start_dt,  # type: ignore[operator]
            Order.created_at <= end_dt,  # type: ignore[operator]
        )
        .skip(skip)
        .limit(limit)
        .to_list()
    )
    # Export needs captain names, not bare ids.
    taken_by_ids = {str(o.taken_by) for o in orders if o.taken_by}
    if taken_by_ids:
        from bson import ObjectId

        fetched = await User.find(
            In(User.id, [ObjectId(tid) for tid in taken_by_ids])
        ).to_list()
        user_map = {str(u.id): (u.name or u.username) for u in fetched}
        for o in orders:
            if o.taken_by and str(o.taken_by) in user_map:
                o.taken_by_name = user_map[str(o.taken_by)]
    return orders


async def filter_orders(
    store_id: str,
    from_date: date | None = None,
    to_date: date | None = None,
    limit: int = 1000,
    skip: int = 0,
) -> list[Order]:
    store_oid = PydanticObjectId(store_id)
    conditions: list[Mapping[str, Any] | bool] = [
        Order.store == store_oid,
    ]

    if from_date:
        start_dt = datetime.combine(from_date, datetime.min.time())
        conditions.append(Order.created_at >= start_dt)  # type: ignore[operator]
    if to_date:
        end_dt = datetime.combine(to_date, datetime.max.time())
        conditions.append(Order.created_at <= end_dt)  # type: ignore[operator]

    return await Order.find(*conditions).skip(skip).limit(limit).to_list()


async def update_order_status(
    order_id: str,
    updates: OrderStatusUpdate,
    allowed_store: PydanticObjectId | None = None,
) -> Order:
    order = await Order.find_one(Order.order_id == order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    if allowed_store is not None and order.store != allowed_store:
        raise HTTPException(
            status_code=403, detail="Not authorized for this store's orders"
        )

    update_data = updates.model_dump(exclude_unset=True, exclude_none=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No valid fields to update")

    # Hall app orders are accepted by counters, not by the hall desk.
    if order.hall is not None and update_data.get("status") == "preparing":
        raise HTTPException(
            status_code=400,
            detail="Counters accept this order, not the hall",
        )

    # Hall orders become ready only after every counter has packed its lines.
    if order.hall is not None and update_data.get("status") == "ready":
        live = [i for i in order.items if i.counter is not None and i.status != "rejected"]
        if live and any(i.counter_status != "ready" for i in live):
            raise HTTPException(
                status_code=400,
                detail="All counters must mark their items ready first",
            )

    order.updated_at = now_ist()
    for key, value in update_data.items():
        setattr(order, key, value)
    if update_data.get("status") == "ready":
        order.pickup_ready_at = now_ist()

    # Kitchen accepted: stamp ready_by + ask nearest rider now.
    # Every accept asks, not only ones with cook time.
    if update_data.get("status") == "preparing":
        if order.prep_minutes:
            order.ready_by = now_ist() + timedelta(minutes=order.prep_minutes)
        await order.save()
        if order.group_id:
            from app.services.multi_store_service import refresh_group_status

            await refresh_group_status(order.group_id)
        else:
            await request_nearest_rider(order)
    # Marked ready with no rider progress: make sure somebody is asked.
    if update_data.get("status") == "ready":
        await order.save()
        if order.group_id:
            from app.services.multi_store_service import mark_group_stop_ready

            await mark_group_stop_ready(order)
        else:
            await ensure_rider_requested(order)

    await order.save()

    await _broadcast_order_event(order, "order_updated")
    # Push to customer app. Best-effort, never blocks the status save.
    if order.user_id and update_data.get("status") in ("preparing", "ready", "delivered"):
        from app.services.push_service import send_to_user as _push

        labels = {
            "preparing": ("Order accepted", f"{order.order_id} is being prepared"),
            "ready": ("Order ready", f"{order.order_id} is ready"),
            "delivered": ("Delivered", f"{order.order_id} delivered. Enjoy!"),
        }
        title, body = labels[update_data["status"]]
        await _push(order.user_id, title, body, {"order_id": order.order_id or ""})
    return order


async def add_restaurant_order_items(
    order_id: str,
    items: list[OrderItemPayload],
    allowed_store: PydanticObjectId | None = None,
) -> tuple[Order, list[OrderItem]]:
    """Append items to one open restaurant order (running tab, one bill).

    Only new lines go to the kitchen as a fresh KOT batch; totals are
    recomputed and the order returns to pending so it reappears on the
    kitchen board. Paid/cancelled/rejected orders are closed.
    """
    order = await Order.find_one(Order.order_id == order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    if allowed_store is not None and order.store != allowed_store:
        raise HTTPException(
            status_code=403, detail="Not authorized for this store's orders"
        )

    store = await Store.find_one(Store.id == order.store)
    if not store or store.type != RESTAURANT_STORE_TYPE:
        raise HTTPException(
            status_code=400,
            detail="This endpoint is only available for restaurant type stores",
        )

    if order.payment_status == "paid":
        raise HTTPException(status_code=400, detail="Order is already paid")
    if order.status in ("cancelled", "rejected"):
        raise HTTPException(
            status_code=400, detail=f"Cannot add items to a {order.status} order"
        )
    if not items:
        raise HTTPException(status_code=400, detail="No items to add")

    for item in items:
        if item.row_total != item.item_price * item.quantity:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid row total for item {item.item_name}",
            )

    batch = max([line.added_batch for line in order.items] or [0]) + 1
    new_lines = [
        OrderItem(**{**item.model_dump(), "added_batch": batch}) for item in items
    ]
    order.items.extend(new_lines)

    subtotal = sum(line.row_total for line in order.items)
    config = StoreChargeConfig.model_validate(store, from_attributes=True)
    charges = compute_order_charges(subtotal, config, order.theatre_service)
    order.subtotal = charges.subtotal
    order.delivery_fee = charges.delivery_fee
    order.gst_percent = charges.gst_percent
    order.gst_amount = charges.gst_amount
    order.gst_inclusive = charges.gst_inclusive
    order.gst_exempt = charges.gst_exempt
    order.taxable_value = charges.taxable_value
    order.cgst_amount = charges.cgst_amount
    order.sgst_amount = charges.sgst_amount
    order.exempt_amount = charges.exempt_amount
    order.order_total = charges.order_total
    stack = list(order.status_stack or [])
    stack.append(order.status)
    order.status_stack = stack
    order.status = "pending"
    order.updated_at = now_ist()
    await order.save()

    await _broadcast_order_event(order, "order_updated")
    return order, new_lines


async def remove_restaurant_order_batch(
    order_id: str,
    batch: int,
    allowed_store: PydanticObjectId | None = None,
) -> Order:
    """Reject one KOT batch (e.g. rejected new items) without deleting it.

    Lines stay visible with Rs. 0 so the customer sees the rejection.
    Totals count active lines only. Status pops back to whatever it was
    before the batch joined (served stays served). The last remaining
    batch cannot be removed — reject the whole order instead.
    """
    order = await Order.find_one(Order.order_id == order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    if allowed_store is not None and order.store != allowed_store:
        raise HTTPException(
            status_code=403, detail="Not authorized for this store's orders"
        )

    store = await Store.find_one(Store.id == order.store)
    if not store or store.type != RESTAURANT_STORE_TYPE:
        raise HTTPException(
            status_code=400,
            detail="This endpoint is only available for restaurant type stores",
        )

    if order.payment_status == "paid":
        raise HTTPException(status_code=400, detail="Order is already paid")
    if order.status in ("cancelled", "rejected"):
        raise HTTPException(
            status_code=400, detail=f"Cannot edit a {order.status} order"
        )

    batches = {line.added_batch for line in order.items}
    if batch not in batches:
        raise HTTPException(status_code=404, detail="Batch not found in order")
    if len(batches) <= 1:
        raise HTTPException(
            status_code=400,
            detail="Cannot remove the only batch — reject the whole order instead",
        )

    for line in order.items:
        if line.added_batch == batch:
            line.status = "rejected"
            line.row_total = 0

    subtotal = sum(
        line.row_total for line in order.items if (line.status or "active") != "rejected"
    )
    config = StoreChargeConfig.model_validate(store, from_attributes=True)
    charges = compute_order_charges(subtotal, config, order.theatre_service)
    order.subtotal = charges.subtotal
    order.delivery_fee = charges.delivery_fee
    order.gst_percent = charges.gst_percent
    order.gst_amount = charges.gst_amount
    order.gst_inclusive = charges.gst_inclusive
    order.gst_exempt = charges.gst_exempt
    order.taxable_value = charges.taxable_value
    order.cgst_amount = charges.cgst_amount
    order.sgst_amount = charges.sgst_amount
    order.exempt_amount = charges.exempt_amount
    order.order_total = charges.order_total
    stack = list(order.status_stack or [])
    order.status = stack.pop() if stack else "pending"
    order.status_stack = stack
    order.updated_at = now_ist()
    await order.save()

    await _broadcast_order_event(order, "order_updated")
    return order


def apply_bill_offers(
    order: Order, discount_amount: float = 0.0, free_delivery: bool = False
) -> None:
    """Store-funded discount + free delivery. Recomputes order_total from
    stored subtotal/gst/delivery_fee. delivery_fee stays standard so rider
    payout math is untouched; the customer simply isn't charged it."""
    discount = round(max(0.0, float(discount_amount or 0.0)), 2)
    fee = round(float(order.delivery_fee or 0.0), 2)
    if free_delivery:
        deliverable = (
            order.restaurant_service is not None
            and order.restaurant_service.method == "delivery"
        ) or (
            order.theatre_service is not None
            and order.theatre_service.service == "deliver"
        )
        if not deliverable or fee <= 0:
            raise HTTPException(
                status_code=400, detail="No delivery fee to waive on this order"
            )
    subtotal = round(float(order.subtotal or 0.0), 2)
    gst = 0.0 if order.gst_inclusive else round(float(order.gst_amount or 0.0), 2)
    chargeable_fee = 0.0 if free_delivery else fee
    ceiling = round(subtotal + gst + chargeable_fee, 2)
    if discount > ceiling:
        raise HTTPException(
            status_code=400, detail=f"Discount cannot exceed bill {ceiling}"
        )
    order.discount_amount = discount
    order.free_delivery_by_store = bool(free_delivery)
    order.order_total = round(ceiling - discount, 2)


async def collect_restaurant_payment(
    order_id: str,
    payload: RestaurantCollectPaymentRequest,
    collected_by: PydanticObjectId | None,
    allowed_store: PydanticObjectId | None = None,
) -> CafeCollectPaymentResponse:
    """Collect cash/split/UPI for a restaurant order (one bill at the end).

    Dine-in orders can only be billed after they are served (delivered).
    """
    order: Order | None = None
    try:
        order = await Order.get(PydanticObjectId(order_id))
    except Exception:
        order = await Order.find_one(Order.order_id == order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    if allowed_store is not None and order.store != allowed_store:
        raise HTTPException(
            status_code=403, detail="Not authorized for this store's orders"
        )

    store = await Store.find_one(Store.id == order.store)
    if not store or store.type != RESTAURANT_STORE_TYPE:
        raise HTTPException(
            status_code=400,
            detail="This endpoint is only available for restaurant type stores",
        )

    if order.payment_status == "paid":
        raise HTTPException(status_code=400, detail="Order is already paid")
    if order.status in ("cancelled", "rejected"):
        raise HTTPException(
            status_code=400, detail=f"Cannot collect payment for {order.status} order"
        )
    if (
        order.restaurant_service is not None
        and order.restaurant_service.method == "dine_in"
        and order.status != "delivered"
    ):
        raise HTTPException(
            status_code=400,
            detail="Serve the order before collecting payment",
        )
    if payload.amount_collected is None or payload.amount_collected < 0:
        raise HTTPException(
            status_code=400, detail="amount_collected must be >= 0",
        )

    apply_bill_offers(
        order,
        getattr(payload, "discount_amount", 0.0) or 0.0,
        getattr(payload, "free_delivery_by_store", False),
    )

    # POS meal coupon only. Staff checks winner name on screen.
    # Delivery coupons work only in app orders.
    requested_coupon = (getattr(payload, "coupon_code", None) or "").strip().upper() or None
    if (getattr(payload, "delivery_coupon_code", None) or "").strip():
        raise HTTPException(status_code=400, detail="One coupon per order")
    if (getattr(payload, "delivery_coupon_code", None) or "").strip():
        raise HTTPException(status_code=400, detail="Delivery coupons work only in app orders")
    order.coupon_code = None
    order.coupon_amount = 0.0
    order.delivery_coupon_code = None
    order.delivery_coupon_amount = 0.0
    coupon_obj = None
    delivery_coupon_obj = None
    if requested_coupon:
        from app.services import coupon_service as _coupon_collect

        coupon_obj = await _coupon_collect.validate_coupon(requested_coupon, order.store)
        if coupon_obj.kind != "meal":
            raise HTTPException(status_code=400, detail="Only meal coupons work on counter bills")
        meal_off = min(round(float(coupon_obj.value), 2), order.order_total)
        order.coupon_code = coupon_obj.code
        order.coupon_amount = meal_off
        order.order_total = round(max(0.0, float(order.order_total) - meal_off), 2)

    if payload.is_split_payment:
        if payload.cash_amount is None or payload.upi_amount is None:
            raise HTTPException(
                status_code=400, detail="Split payment requires cash_amount and upi_amount"
            )
        if abs((payload.cash_amount + payload.upi_amount) - order.order_total) > 0.01:
            raise HTTPException(
                status_code=400,
                detail="Cash + UPI must equal order total",
            )
        order.is_split_payment = True
        order.cash_amount = payload.cash_amount
        order.upi_amount = payload.upi_amount
        order.payment_method = "split"
    else:
        order.is_split_payment = False
        order.payment_method = payload.payment_method
        if payload.payment_method == "upi":
            order.cash_amount = 0.0
            order.upi_amount = order.order_total
        else:
            order.cash_amount = payload.amount_collected
            order.upi_amount = 0.0

    balance = round(payload.amount_collected - order.order_total, 2)
    order.amount_collected = payload.amount_collected
    order.balance_returned = balance
    order.payment_status = "paid"
    order.status = "paid"
    order.collected_at = datetime.now(UTC)
    order.collected_by = collected_by
    order.updated_at = now_ist()
    await order.save()
    if coupon_obj is not None or delivery_coupon_obj is not None:
        from app.services.coupon_service import burn_coupon as _burn_collect

        if coupon_obj is not None:
            await _burn_collect(coupon_obj, order)
        if delivery_coupon_obj is not None:
            await _burn_collect(delivery_coupon_obj, order)
    from app.services.wallet_service import issue_for_order as _issue_card_collect

    await _issue_card_collect(order)
    await _broadcast_order_event(order, "payment_updated")

    return CafeCollectPaymentResponse(
        order_id=str(order.order_id or order.id),
        order_total=order.order_total,
        amount_collected=order.amount_collected,
        balance_returned=order.balance_returned,
        payment_status=order.payment_status,
        collected_at=order.collected_at,
        cash_amount=order.cash_amount,
        upi_amount=order.upi_amount,
        is_split_payment=order.is_split_payment,
    )


OPEN_DELIVERY_STATUSES = ("pending", "confirmed", "preparing", "ready")


async def create_customer_order(
    data: Order, customer: User, insert: bool = True
) -> Order:
    """Order placed from the customer app (pilot: delivery only, paid stamp).

    Real gateway + strict checks arrive later; for development the order is
    stamped paid and fires to the kitchen immediately like any new order.

    insert=False prices + validates everything but parks nothing: the caller
    holds the order until real payment lands, then inserts it paid.
    """
    if not data.items:
        raise HTTPException(status_code=400, detail="Order must contain at least one item")
    if not data.store:
        raise HTTPException(status_code=400, detail="Store is required")

    from app.models.database import MenuItem as MenuItemDoc
    from app.models.database import OrderItem as OrderItemDoc

    # Hall orders keep store = hall for rider/tracking, while every line keeps
    # its own counter so the counter board can pick up only its items.
    store = await Store.find_one(Store.id == data.store)
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")
    is_hall = store.type == "food_court"
    data.hall = store.id if is_hall else None

    # Drop client-sent free lines. Backend grants BOGO free lines itself.
    data.items = [it for it in data.items if float(it.item_price) > 0 and it.quantity > 0]
    if not data.items:
        raise HTTPException(status_code=400, detail="Order must contain at least one item")

    item_discount = 0.0
    any_free = False
    paid_qty: dict[str, int] = {}
    bogo_menu: dict[str, MenuItemDoc] = {}
    bogo_counter: dict[str, tuple[PydanticObjectId | None, str | None]] = {}
    for item in data.items:
        if item.row_total != item.item_price * item.quantity:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid row total for item {item.item_name}",
            )
        # Online item offers: price must match menu effective price.
        # BOGO dishes must come at full price. Stops tampered totals.
        owner_store = store
        if is_hall:
            if item.counter is None:
                raise HTTPException(
                    status_code=400,
                    detail=f"Counter is required for {item.item_name}",
                )
            try:
                owner_store = await Store.get(item.counter)
            except Exception:
                owner_store = None
            if (
                owner_store is None
                or owner_store.food_court_id != store.id
                or owner_store.approval != "active"
            ):
                raise HTTPException(
                    status_code=400,
                    detail=f"Counter not available for {item.item_name}",
                )
            item.counter = owner_store.id
            item.counter_name = owner_store.name
            item.counter_status = "pending"
        try:
            menu_item = await MenuItemDoc.get(PydanticObjectId(item.item_id))
        except Exception:
            menu_item = None
        if menu_item is None or menu_item.store != owner_store.id:
            raise HTTPException(
                status_code=400, detail=f"Dish not in this store: {item.item_name}"
            )
        if not menu_item.status:
            raise HTTPException(
                status_code=400, detail=f"Dish unavailable: {item.item_name}"
            )
        offer = menu_item.offer_type or "none"
        # Stacked offers: percent whenever set, BOGO whenever set.
        pct = max(0.0, min(90.0, float(menu_item.discount_percent or 0.0)))
        if offer == "none" and pct <= 0:
            pass
        base_price = float(menu_item.price)
        base_price = float(menu_item.price)
        if item.variant:
            for v in menu_item.variants or []:
                if v.name == item.variant:
                    base_price = float(v.price)
                    break
        effective = round(base_price * (1 - pct / 100), 2)
        addon_sum = round(sum(float(a.price) for a in (item.addons or [])), 2)
        if abs(float(item.item_price) - (effective + addon_sum)) > 0.01:
            raise HTTPException(
                status_code=400, detail=f"Price changed for {item.item_name}, refresh menu"
            )
        item_discount += round((base_price - effective) * item.quantity, 2)
        if menu_item.free_delivery:
            any_free = True
        # BOGO counts paid qty by dish + variant, addons ignored.
        # Free line comes plain: same variant, no addons, price 0.
        if offer == "bogo":
            key = f"{item.item_id}|{item.variant or ''}"
            paid_qty[key] = paid_qty.get(key, 0) + item.quantity
            bogo_menu[key] = menu_item
            bogo_counter[key] = (item.counter, item.counter_name)

    # Grant BOGO free lines. Same dish, price 0. Max 5 free per dish.
    for key, qty in paid_qty.items():
        menu_item = bogo_menu[key]
        bx = max(1, int(menu_item.bogo_buy_x or 1))
        gy = max(1, int(menu_item.bogo_get_y or 1))
        free_qty = min((qty // bx) * gy, 5)
        if free_qty <= 0:
            continue
        item_id, _, variant = key.partition("|")
        counter, counter_name = bogo_counter.get(key, (None, None))
        data.items.append(
            OrderItemDoc(
                item_id=item_id,
                item_name=menu_item.name,
                item_price=0.0,
                quantity=free_qty,
                row_total=0.0,
                variant=variant or None,
                addons=[],
                counter=counter,
                counter_name=counter_name,
                counter_status="pending",
            )
        )

    validate_theatre_service(store.type, data.theatre_service)
    validate_restaurant_service(store.type, data.restaurant_service)
    if data.restaurant_service is None or data.restaurant_service.method != "delivery":
        raise HTTPException(
            status_code=400, detail="App orders must be delivery orders"
        )
    loc = data.restaurant_service.location
    if loc is None or loc.lat is None or loc.lng is None:
        raise HTTPException(
            status_code=400, detail="Drop a location pin to place the order"
        )

    if not data.order_id and insert:
        data.order_id = await _next_order_number(store, app=True)

    subtotal = sum(item.row_total for item in data.items)
    config = StoreChargeConfig.model_validate(store, from_attributes=True)
    charges = compute_order_charges(subtotal, config, data.theatre_service)
    data.subtotal = charges.subtotal
    data.delivery_fee = charges.delivery_fee
    data.discount_amount = round(item_discount, 2)
    # App orders are always delivery: platform distance fee for restaurant,
    # hall, cafe and tea shop. No coordinates = base only.
    # ANY free rule: one free-delivery dish waives the customer fee.
    # delivery_fee stays standard so rider payout is untouched.
    delivery_gst_percent = 0.0
    if store.type in (
        RESTAURANT_STORE_TYPE,
        "food_court",
        "cafe",
        "tea_shop",
    ):
        pay = await get_delivery_pay()
        drop = data.restaurant_service.location if data.restaurant_service else None
        km = None
        if store.lat is not None and store.lng is not None and drop is not None:
            km = _km_between(store.lat, store.lng, drop.lat, drop.lng)
        data.delivery_fee = distance_fee(km, pay["cust_base"], pay["cust_per_km"], pay["cust_free_km"])
        delivery_gst_percent = float(pay["delivery_gst_percent"])
    else:
        data.delivery_fee = 0.0
    data.free_delivery_by_store = bool(any_free and data.delivery_fee > 0)
    customer_fee = 0.0 if data.free_delivery_by_store else data.delivery_fee
    data.delivery_gst_percent = delivery_gst_percent
    data.delivery_gst = round(customer_fee * delivery_gst_percent / 100.0, 2)
    if charges.gst_inclusive:
        data.order_total = round(subtotal + customer_fee + data.delivery_gst, 2)
    else:
        data.order_total = round(
            subtotal + customer_fee + data.delivery_gst + charges.gst_amount, 2
        )
    data.gst_percent = charges.gst_percent
    data.gst_amount = charges.gst_amount
    data.gst_inclusive = charges.gst_inclusive
    data.gst_exempt = charges.gst_exempt
    data.taxable_value = charges.taxable_value
    data.cgst_amount = charges.cgst_amount
    data.sgst_amount = charges.sgst_amount
    data.exempt_amount = charges.exempt_amount
    # Stacking: item % first (in subtotal), then meal coupon, then wallet.
    # Delivery coupon waives the fee like the ANY free rule.
    requested_coupon = (data.coupon_code or "").strip().upper() or None
    requested_delivery_coupon = (data.delivery_coupon_code or "").strip().upper() or None
    if requested_coupon and requested_delivery_coupon:
        raise HTTPException(status_code=400, detail="One coupon per order")
    data.coupon_code = None
    data.coupon_amount = 0.0
    data.delivery_coupon_code = None
    data.delivery_coupon_amount = 0.0
    coupon_obj = None
    delivery_coupon_obj = None
    if requested_coupon:
        from app.services import coupon_service as _coupon_svc

        coupon_obj = await _coupon_svc.validate_coupon(requested_coupon, data.store)
        if coupon_obj.customer != customer.id:
            raise HTTPException(status_code=400, detail="Coupon belongs to another account")
        if coupon_obj.kind != "meal":
            raise HTTPException(status_code=400, detail="Use the delivery slot for delivery coupons")
        meal_off = min(round(float(coupon_obj.value), 2), data.order_total)
        data.coupon_code = coupon_obj.code
        data.coupon_amount = meal_off
        data.order_total = round(max(0.0, float(data.order_total) - meal_off), 2)
    if requested_delivery_coupon:
        from app.services import coupon_service as _coupon_dsvc

        delivery_coupon_obj = await _coupon_dsvc.validate_coupon(requested_delivery_coupon, data.store)
        if delivery_coupon_obj.customer != customer.id:
            raise HTTPException(status_code=400, detail="Coupon belongs to another account")
        if delivery_coupon_obj.kind != "delivery":
            raise HTTPException(status_code=400, detail="Use the meal slot for food coupons")
        fee_waived = round(float(data.delivery_fee or 0.0), 2)
        data.free_delivery_by_store = bool(fee_waived > 0)
        data.delivery_coupon_code = delivery_coupon_obj.code
        data.delivery_coupon_amount = fee_waived
        data.delivery_gst = 0.0
        if charges.gst_inclusive:
            data.order_total = round(max(0.0, subtotal + 0.0 - float(data.coupon_amount or 0.0)), 2)
        else:
            data.order_total = round(max(0.0, subtotal + 0.0 + charges.gst_amount - float(data.coupon_amount or 0.0)), 2)
    # Gateway live (platform MID set): stays unpaid, TSP pays it.
    # No MID: today's pilot stamp.
    from app.core.config import get_settings as _gs

    _gw = bool(_gs().phonepe_tsp_platform_mid)
    data.payment_method = "upi"
    data.payment_status = "unpaid" if _gw else "paid"
    # Wallet use comes in via wallet_amount. Full balance usable, no cap.
    requested_wallet = round(max(0.0, float(data.wallet_amount or 0.0)), 2)
    data.wallet_amount = 0.0
    data.amount_collected = data.order_total
    data.upi_amount = data.order_total
    data.cash_amount = 0.0
    data.user_id = str(customer.id)
    data.taken_by = None
    data.created_at = now_ist()

    if not insert:
        return data
    await data.insert()
    # Pilot stamp path burns now. Gateway path burns on real payment.
    if not _gw and (coupon_obj is not None or delivery_coupon_obj is not None):
        from app.services.coupon_service import burn_coupon as _burn_coupon

        if coupon_obj is not None:
            await _burn_coupon(coupon_obj, data)
        if delivery_coupon_obj is not None:
            await _burn_coupon(delivery_coupon_obj, data)
    if not _gw and requested_wallet > 0:
        from app.services.wallet_service import apply_wallet as _apply_wallet

        applied = await _apply_wallet(customer, min(requested_wallet, data.order_total), data)
        if applied > 0:
            data.wallet_amount = applied
            data.order_total = round(max(0.0, float(data.order_total) - applied), 2)
            data.amount_collected = data.order_total
            data.upi_amount = data.order_total
            await data.save()
    from app.services.wallet_service import issue_for_order as _issue_card

    await _issue_card(data)
    await _broadcast_order_event(data, "new_order")
    if data.payment_status == "paid":
        try:
            from app.services.settlement_service import (
                ensure_order_settlements as _settle,
            )

            await _settle(data)
        except Exception:
            pass
    return data


async def _get_staff_order(
    order_id: str, allowed_store: PydanticObjectId | None = None
) -> Order:
    order: Order | None = None
    try:
        order = await Order.get(PydanticObjectId(order_id))
    except Exception:
        order = await Order.find_one(Order.order_id == order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if allowed_store is not None and order.store != allowed_store:
        raise HTTPException(
            status_code=403, detail="Not authorized for this store's orders"
        )
    return order


async def assign_delivery_order(
    order_id: str,
    payload: AssignDeliveryRequest,
    allowed_store: PydanticObjectId | None = None,
) -> Order:
    order = await _get_staff_order(order_id, allowed_store)
    if order.status not in OPEN_DELIVERY_STATUSES:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot assign a {order.status} order",
        )
    try:
        partner = await DeliveryPartner.get(PydanticObjectId(payload.partner_id))
    except Exception:
        partner = None
    if partner is None:
        raise HTTPException(status_code=404, detail="Delivery partner not found")
    if not partner.is_approved:
        raise HTTPException(status_code=400, detail="Partner is not approved")

    if order.group_id:
        from app.models.database import DeliveryTrip
        from app.services.multi_store_service import assign_trip_to_partner

        trip = await DeliveryTrip.find_one(DeliveryTrip.group_id == order.group_id)
        if trip is None:
            raise HTTPException(status_code=404, detail="Trip not found")
        await assign_trip_to_partner(trip, partner)
        fresh = await Order.find_one(Order.order_id == order.order_id)
        return fresh or order

    order.delivery_partner_id = partner.id
    # Manual pick by captain counts as confirmed (he called the rider).
    order.delivery_accepted = True
    order.delivery_requested_at = None
    order.updated_at = now_ist()
    await order.save()
    await _broadcast_order_event(order, "order_updated")
    if partner.user_id is not None:
        from app.services.push_service import send_to_user as _push_assign

        await _push_assign(
            str(partner.user_id),
            "New delivery",
            f"{order.order_id} assigned to you",
            {"order_id": order.order_id or ""},
        )
    return order


def _km_between(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    radius = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(d_lng / 2) ** 2
    )
    return 2 * radius * math.asin(math.sqrt(a))


async def auto_assign_nearest_rider(order: Order) -> DeliveryPartner | None:
    """Pick the nearest free rider for a delivery order, like Swiggy.

    Free = approved + available switch ON + live GPS in last 10 min
    + not already carrying another handed_over order.
    Returns None when nobody qualifies (captain assigns by hand).
    """
    if order.delivery_partner_id is not None:
        return await DeliveryPartner.get(order.delivery_partner_id)

    service = order.restaurant_service
    if service is None or service.method != "delivery":
        return None
    location = service.location
    if location is None:
        return None

    fresh_since = now_ist() - timedelta(minutes=10)
    candidates = await DeliveryPartner.find(
        DeliveryPartner.is_approved == True,  # noqa: E712
        DeliveryPartner.is_available == True,  # noqa: E712
    ).to_list()

    best: DeliveryPartner | None = None
    best_km = 0.0
    for partner in candidates:
        if partner.last_lat is None or partner.last_lng is None:
            continue
        if partner.last_seen is None or partner.last_seen < fresh_since:
            continue
        busy = await Order.find_one(
            Order.delivery_partner_id == partner.id,
            Order.status == "handed_over",
        )
        if busy is not None:
            continue
        km = _km_between(location.lat, location.lng, partner.last_lat, partner.last_lng)
        if best is None or km < best_km:
            best = partner
            best_km = km
    return best


RIDER_REQUEST_TIMEOUT_SECONDS = 60


def _request_is_fresh(order: Order) -> bool:
    if order.delivery_partner_id is None or order.delivery_accepted:
        return False
    if order.delivery_requested_at is None:
        return False
    return now_ist() - order.delivery_requested_at < timedelta(
        seconds=RIDER_REQUEST_TIMEOUT_SECONDS
    )


async def request_nearest_rider(order: Order) -> DeliveryPartner | None:
    """Ask the nearest free rider to accept, like Swiggy.

    Skips riders who already rejected/timed out (delivery_tried).
    Sets a pending request (accepted=False). Caller saves + broadcasts
    via the final save in update flows, or directly here for sweeps.
    Returns None when nobody qualifies.
    """
    if order.delivery_partner_id is not None:
        return await DeliveryPartner.get(order.delivery_partner_id)

    service = order.restaurant_service
    if service is None or service.method != "delivery":
        return None
    location = service.location
    if location is None:
        return None

    tried_ids = set(order.delivery_tried or [])
    fresh_since = now_ist() - timedelta(minutes=10)
    candidates = await DeliveryPartner.find(
        DeliveryPartner.is_approved == True,  # noqa: E712
        DeliveryPartner.is_available == True,  # noqa: E712
    ).to_list()

    best: DeliveryPartner | None = None
    best_km = 0.0
    for partner in candidates:
        if partner.id in tried_ids:
            continue
        if partner.last_lat is None or partner.last_lng is None:
            continue
        if partner.last_seen is None or partner.last_seen < fresh_since:
            continue
        # In hand = accepted trip or fresh pending ask, any status except done.
        # Rider finishes one delivery before the next ask.
        held = False
        async for o in Order.find(Order.delivery_partner_id == partner.id):
            if o.status in ("delivered", "cancelled", "rejected"):
                continue
            if o.delivery_accepted or _request_is_fresh(o):
                held = True
                break
        if held:
            continue
        km = _km_between(location.lat, location.lng, partner.last_lat, partner.last_lng)
        if best is None or km < best_km:
            best = partner
            best_km = km

    if best is None:
        return None
    order.delivery_partner_id = best.id
    order.delivery_accepted = False
    order.delivery_requested_at = now_ist()
    if best.id not in tried_ids:
        order.delivery_tried = [*list(order.delivery_tried or []), best.id]
    store = await Store.get(order.store) if order.store else None
    drop = location
    if (
        store is not None
        and store.lat is not None
        and store.lng is not None
        and drop is not None
        and drop.lat is not None
        and drop.lng is not None
        and best.last_lat is not None
        and best.last_lng is not None
    ):
        rider_leg, drop_leg = await asyncio.gather(
            point_eta(best.last_lat, best.last_lng, store.lat, store.lng),
            point_eta(store.lat, store.lng, drop.lat, drop.lng),
        )
        order.rider_to_store_km = rider_leg.distance_km
        order.rider_to_store_min = rider_leg.duration_min
        order.store_to_customer_km = drop_leg.distance_km
        order.store_to_customer_min = drop_leg.duration_min
        order.rider_route_provider = rider_leg.provider
    order.updated_at = now_ist()
    await order.save()
    await _broadcast_order_event(order, "rider_requested")
    if best.user_id is not None:
        from app.services.push_service import send_to_user as _push_rider

        await _push_rider(
            str(best.user_id),
            "New delivery",
            f"{order.order_id} needs pickup",
            {"order_id": order.order_id or ""},
        )
    return best


async def ensure_rider_requested(order: Order) -> DeliveryPartner | None:
    """Make sure a delivery order has an accepted or freshly-asked rider."""
    if order.delivery_accepted and order.delivery_partner_id is not None:
        return await DeliveryPartner.get(order.delivery_partner_id)
    if _request_is_fresh(order):
        return await DeliveryPartner.get(order.delivery_partner_id)
    if order.delivery_partner_id is not None and not order.delivery_accepted:
        # Stale request with no answer: free it, keep rider in tried list.
        order.delivery_partner_id = None
        order.delivery_requested_at = None
        await order.save()
    return await request_nearest_rider(order)


async def accept_delivery_request(order_id: str, current_user: User) -> Order:
    partner = await DeliveryPartner.find_one(
        DeliveryPartner.user_id == current_user.id
    )
    if partner is None:
        raise HTTPException(status_code=404, detail="Delivery profile not found")
    order = await Order.find_one(Order.order_id == order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.delivery_partner_id != partner.id or order.delivery_accepted:
        raise HTTPException(status_code=400, detail="No pending request for you")
    if not _request_is_fresh(order):
        order.delivery_partner_id = None
        order.delivery_requested_at = None
        await order.save()
        await ensure_rider_requested(order)
        raise HTTPException(status_code=410, detail="Request expired. Passed to next rider.")
    order.delivery_accepted = True
    order.updated_at = now_ist()
    await order.save()
    await _broadcast_order_event(order, "order_updated")
    if order.user_id:
        from app.services.push_service import send_to_user as _push_delivered

        await _push_delivered(
            order.user_id,
            "Rider accepted",
            f"{order.order_id} rider is on the way to the shop",
            {"order_id": order.order_id or ""},
        )
    return order


async def reject_delivery_request(order_id: str, current_user: User) -> None:
    partner = await DeliveryPartner.find_one(
        DeliveryPartner.user_id == current_user.id
    )
    if partner is None:
        raise HTTPException(status_code=404, detail="Delivery profile not found")
    order = await Order.find_one(Order.order_id == order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.delivery_partner_id != partner.id or order.delivery_accepted:
        return
    order.delivery_partner_id = None
    order.delivery_accepted = False
    order.delivery_requested_at = None
    await order.save()
    await ensure_rider_requested(order)
    await _broadcast_order_event(order, "rider_rejected")


async def mark_order_printed(
    order_id: str, allowed_store: PydanticObjectId | None = None
) -> Order:
    order = await _get_staff_order(order_id, allowed_store)
    order.printed_at = now_ist()
    await order.save()
    return order


def _refund_key(item_id: str, variant: str | None) -> str:
    return f"{item_id}|{variant or ''}"


async def refund_order_items(
    order_id: str,
    lines: list,
    reason: str,
    by_user_id: PydanticObjectId | None,
    allowed_store: PydanticObjectId | None = None,
) -> Order:
    """Return dishes, not orders. Partial or full. Bill lowers itself,
    so dashboard + export stay net with zero report changes."""
    from app.models.database import OrderRefundLine

    order = await _get_staff_order(order_id, allowed_store)
    if order.payment_status != "paid":
        raise HTTPException(status_code=400, detail="Only paid orders can be refunded")
    if order.status in ("cancelled", "rejected"):
        raise HTTPException(status_code=400, detail=f"Order is already {order.status}")

    already: dict[str, int] = {}
    for r in order.refund_items or []:
        key = _refund_key(r.item_id, r.variant)
        already[key] = already.get(key, 0) + r.quantity

    new_lines: list[OrderRefundLine] = []
    refund_total = 0.0
    for req in lines:
        key = _refund_key(req.item_id, req.variant)
        matched = [
            it
            for it in order.items
            if it.item_id == req.item_id and (it.variant or None) == (req.variant or None)
        ]
        if not matched:
            raise HTTPException(status_code=400, detail="Dish not in this order")
        left = sum(m.quantity for m in matched) - already.get(key, 0)
        if req.quantity > left:
            raise HTTPException(
                status_code=400,
                detail=f"Only {left} x {matched[0].item_name} left to return",
            )
        need = req.quantity
        for m in matched:
            if need <= 0:
                break
            take = min(need, m.quantity)
            refund_total += round(float(m.item_price) * take, 2)
            need -= take
        already[key] = already.get(key, 0) + req.quantity
        new_lines.append(
            OrderRefundLine(
                item_id=req.item_id,
                item_name=matched[0].item_name,
                variant=req.variant,
                quantity=req.quantity,
                amount=round(refund_total - sum(l.amount for l in new_lines), 2),
            )
        )

    order.refund_items = [*list(order.refund_items or []), *new_lines]
    order.refunded_amount = round(float(order.refunded_amount or 0.0) + refund_total, 2)
    order.refund_reason = reason
    order.refunded_by = by_user_id
    order.refunded_at = now_ist()
    order.order_total = round(max(0.0, float(order.order_total) - refund_total), 2)

    ordered_qty = sum(m.quantity for m in order.items)
    refunded_qty = sum(r.quantity for r in order.refund_items)
    if ordered_qty > 0 and refunded_qty >= ordered_qty:
        order.status = "cancelled"

    from app.services.wallet_service import return_wallet_on_refund as _wallet_return

    await _wallet_return(order, refund_total)
    if order.status == "cancelled":
        from app.services.coupon_service import return_coupon_on_full_refund as _coupon_return

        await _coupon_return(order)

    order.updated_at = now_ist()
    await order.save()
    await _broadcast_order_event(order, "order_updated")
    return order


async def reject_customer_order(
    order_id: str,
    by_user_id: PydanticObjectId | None,
    allowed_store: PydanticObjectId | None = None,
) -> Order:
    """Reject a customer-app order before pickup.

    Paid orders record a full refund (wallet + coupons included). The actual
    UPI gateway refund stays manual, same as the existing refund page.
    """
    from app.services.coupon_service import return_coupon_on_full_refund
    from app.services.wallet_service import return_wallet_on_refund

    order = await _get_staff_order(order_id, allowed_store)
    if order.order_type != "app":
        raise HTTPException(status_code=400, detail="Only app orders can be rejected")
    if order.status in ("handed_over", "delivered"):
        raise HTTPException(
            status_code=400, detail="Order is already out for delivery"
        )
    if order.status in ("cancelled", "rejected"):
        return order
    if order.group_id:
        from app.services.multi_store_service import reject_group_child

        return await reject_group_child(order, by_user_id)

    refund_total = round(float(order.order_total or 0.0), 2)
    if order.payment_status == "paid" and refund_total > 0:
        await return_wallet_on_refund(order, refund_total)
        order.refunded_amount = round(
            float(order.refunded_amount or 0.0) + refund_total, 2
        )
        order.refund_reason = "Rejected by store"
        order.refunded_by = by_user_id
        order.refunded_at = now_ist()
        await return_coupon_on_full_refund(order)

    order.order_total = 0.0
    order.delivery_partner_id = None
    order.delivery_accepted = False
    order.delivery_requested_at = None
    order.status = "rejected"
    order.updated_at = now_ist()
    await order.save()
    await _broadcast_order_event(order, "order_updated")
    if order.user_id:
        from app.services.push_service import send_to_user as _push_reject

        await _push_reject(
            order.user_id,
            "Order rejected",
            f"{order.order_id} could not be accepted."
            + (" Refund recorded." if refund_total > 0 and order.refunded_amount else ""),
            {"order_id": order.order_id or ""},
        )
    return order


async def expire_stale_presence() -> int:
    """Riders older than the 10 min dispatch window are unreachable.
    Clear the stale flag so app and admin show the truth."""
    fresh_since = now_ist() - timedelta(minutes=10)
    stale = await DeliveryPartner.find(
        DeliveryPartner.is_available == True,  # noqa: E712
        DeliveryPartner.last_seen != None,  # noqa: E711
        DeliveryPartner.last_seen < fresh_since,
    ).to_list()
    for partner in stale:
        partner.is_available = False
        await partner.save()
    return len(stale)


async def sweep_stale_rider_requests() -> int:
    """Background loop, every 20s.

    0. Riders with no fresh location beat go offline.
    1. Expired requests (60s, no answer) go to next rider.
    2. Preparing/ready delivery orders with NOBODY asked yet (zero riders
       were online at accept time) get asked now. Without this they wait
       silent until ready.
    """
    await expire_stale_presence()
    cutoff = now_ist() - timedelta(seconds=RIDER_REQUEST_TIMEOUT_SECONDS)
    stale = await Order.find(
        Order.delivery_partner_id != None,  # noqa: E711
        Order.delivery_accepted == False,  # noqa: E712
        Order.delivery_requested_at != None,  # noqa: E711
        Order.delivery_requested_at < cutoff,
        Order.status != "delivered",
        Order.status != "cancelled",
        Order.status != "rejected",
        Order.group_id == None,  # noqa: E711
    ).to_list()
    count = 0
    for order in stale:
        order.delivery_partner_id = None
        order.delivery_requested_at = None
        await order.save()
        await ensure_rider_requested(order)
        count += 1
    unasked = await Order.find(
        Order.delivery_partner_id == None,  # noqa: E711
        Order.status != "delivered",
        Order.status != "cancelled",
        Order.status != "rejected",
        Order.status != "held",
        Order.group_id == None,  # noqa: E711
    ).to_list()
    for order in unasked:
        if order.status not in ("preparing", "ready"):
            continue
        service = order.restaurant_service
        if service is None or service.method != "delivery":
            continue
        if service.location is None:
            continue
        await ensure_rider_requested(order)
        count += 1
    from app.services.multi_store_service import sweep_stale_trips

    count += await sweep_stale_trips()
    return count


async def get_delivery_pay() -> dict[str, float | str | bool]:
    """Platform rider + customer fee rules. Defaults until super admin saves."""
    from app.models.database import PlatformSettings

    doc = await PlatformSettings.find_one(PlatformSettings.key == "delivery_pay")
    if doc is None:
        return {
            "base_pay": 20.0,
            "per_km_rate": 8.0,
            "free_km": 2.0,
            "commission_percent": 10.0,
            "cust_base": 25.0,
            "cust_per_km": 7.0,
            "cust_free_km": 2.0,
            "delivery_gst_percent": 18.0,
            "multi_store_enabled": True,
            "max_stores_per_order": 2,
            "multi_store_radius_km": 3.0,
            "multi_store_max_gap_km": 2.0,
            "route_optimize_by": "eta",
            "store_commission_percent": 10.0,
            "commission_gst_percent": 18.0,
            "pg_fee_percent": 0.0,
            "gateway_gst_percent": 18.0,
            "transfer_fee": 0.0,
            "transfer_fee_gst_percent": 18.0,
            "rider_tds_percent": 0.0,
        }
    return {
        "base_pay": doc.base_pay,
        "per_km_rate": doc.per_km_rate,
        "free_km": doc.free_km,
        "commission_percent": doc.commission_percent,
        "cust_base": doc.cust_base,
        "cust_per_km": doc.cust_per_km,
        "cust_free_km": doc.cust_free_km,
        "delivery_gst_percent": doc.delivery_gst_percent,
        "multi_store_enabled": doc.multi_store_enabled,
        "max_stores_per_order": doc.max_stores_per_order,
        "multi_store_radius_km": doc.multi_store_radius_km,
        "multi_store_max_gap_km": doc.multi_store_max_gap_km,
        "route_optimize_by": doc.route_optimize_by,
        "store_commission_percent": doc.store_commission_percent,
        "commission_gst_percent": doc.commission_gst_percent,
        "pg_fee_percent": doc.pg_fee_percent,
        "gateway_gst_percent": doc.gateway_gst_percent,
        "transfer_fee": doc.transfer_fee,
        "transfer_fee_gst_percent": doc.transfer_fee_gst_percent,
        "rider_tds_percent": doc.rider_tds_percent,
    }


async def save_delivery_pay(
    base_pay: float,
    per_km_rate: float,
    free_km: float,
    commission_percent: float = 10.0,
    cust_base: float = 25.0,
    cust_per_km: float = 7.0,
    cust_free_km: float = 2.0,
    delivery_gst_percent: float = 18.0,
    multi_store_enabled: bool = True,
    max_stores_per_order: int = 2,
    multi_store_radius_km: float = 3.0,
    multi_store_max_gap_km: float = 2.0,
    route_optimize_by: str = "eta",
    store_commission_percent: float = 10.0,
    commission_gst_percent: float = 18.0,
    pg_fee_percent: float = 0.0,
    gateway_gst_percent: float = 18.0,
    transfer_fee: float = 0.0,
    transfer_fee_gst_percent: float = 18.0,
    rider_tds_percent: float = 0.0,
) -> dict[str, float | str | bool]:
    from app.models.database import PlatformSettings

    doc = await PlatformSettings.find_one(PlatformSettings.key == "delivery_pay")
    if doc is None:
        doc = PlatformSettings(key="delivery_pay")
    doc.base_pay = base_pay
    doc.per_km_rate = per_km_rate
    doc.free_km = free_km
    doc.commission_percent = commission_percent
    doc.cust_base = cust_base
    doc.cust_per_km = cust_per_km
    doc.cust_free_km = cust_free_km
    doc.delivery_gst_percent = delivery_gst_percent
    doc.multi_store_enabled = multi_store_enabled
    doc.max_stores_per_order = max(1, min(5, int(max_stores_per_order)))
    doc.multi_store_radius_km = multi_store_radius_km
    doc.multi_store_max_gap_km = multi_store_max_gap_km
    doc.route_optimize_by = route_optimize_by if route_optimize_by in ("eta", "distance") else "eta"
    doc.store_commission_percent = store_commission_percent
    doc.commission_gst_percent = commission_gst_percent
    doc.pg_fee_percent = pg_fee_percent
    doc.gateway_gst_percent = gateway_gst_percent
    doc.transfer_fee = transfer_fee
    doc.transfer_fee_gst_percent = transfer_fee_gst_percent
    doc.rider_tds_percent = rider_tds_percent
    doc.updated_at = now_ist()
    await doc.save()
    return {
        "base_pay": doc.base_pay,
        "per_km_rate": doc.per_km_rate,
        "free_km": doc.free_km,
        "commission_percent": doc.commission_percent,
        "cust_base": doc.cust_base,
        "cust_per_km": doc.cust_per_km,
        "cust_free_km": doc.cust_free_km,
        "delivery_gst_percent": doc.delivery_gst_percent,
        "multi_store_enabled": doc.multi_store_enabled,
        "max_stores_per_order": doc.max_stores_per_order,
        "multi_store_radius_km": doc.multi_store_radius_km,
        "multi_store_max_gap_km": doc.multi_store_max_gap_km,
        "route_optimize_by": doc.route_optimize_by,
        "store_commission_percent": doc.store_commission_percent,
        "commission_gst_percent": doc.commission_gst_percent,
        "pg_fee_percent": doc.pg_fee_percent,
        "gateway_gst_percent": doc.gateway_gst_percent,
        "transfer_fee": doc.transfer_fee,
        "transfer_fee_gst_percent": doc.transfer_fee_gst_percent,
        "rider_tds_percent": doc.rider_tds_percent,
    }


def distance_fee(km: float | None, base: float, rate: float, free_km: float) -> float:
    """Swiggy style fee. No distance = base only."""
    if km is None:
        return round(base, 2)
    return round(base + rate * max(0.0, km - free_km), 2)


def rider_pay_breakdown(
    delivery_fee: float | None,
    pay: dict,
    *,
    commission: float | None = None,
    net: float | None = None,
) -> dict:
    """Rider-facing split: fee, commission, TDS and net, always 2 decimals."""
    gross = round(float(delivery_fee or 0.0), 2)
    if net is not None:
        rider_net = round(float(net or 0.0), 2)
        comm = (
            round(float(commission), 2)
            if commission is not None
            else round(gross * float(pay["commission_percent"]) / 100.0, 2)
        )
        tds = round(max(0.0, gross - comm - rider_net), 2)
    else:
        comm = round(gross * float(pay["commission_percent"]) / 100.0, 2)
        tds = round(gross * float(pay["rider_tds_percent"]) / 100.0, 2)
        rider_net = round(gross - comm - tds, 2)
    comm_pct = round(float(pay["commission_percent"]), 2)
    tds_pct = round(float(pay["rider_tds_percent"]), 2)
    return {
        "delivery_fee": gross,
        "commission_percent": comm_pct,
        "commission": comm,
        "tds_percent": tds_pct,
        "tds": tds,
        "net": rider_net,
    }


def compute_rider_payout(
    pickup_lat: float | None,
    pickup_lng: float | None,
    drop_lat: float | None,
    drop_lng: float | None,
    base_pay: float,
    per_km_rate: float,
    free_km: float,
) -> float:
    """Swiggy style: base + rate x km after free km. No GPS = base only."""
    if pickup_lat is None or pickup_lng is None or drop_lat is None or drop_lng is None:
        return round(base_pay, 2)
    km = _km_between(pickup_lat, pickup_lng, drop_lat, drop_lng)
    paid_km = max(0.0, km - free_km)
    return round(base_pay + per_km_rate * paid_km, 2)


async def handover_order(
    order_id: str, allowed_store: PydanticObjectId | None = None
) -> tuple[Order, str]:
    order = await _get_staff_order(order_id, allowed_store)
    if order.status != "ready":
        raise HTTPException(
            status_code=400, detail="Only ready orders can be handed over"
        )
    if order.group_id:
        from app.services.multi_store_service import handover_group_order

        return await handover_group_order(order)
    if order.delivery_partner_id is None or not order.delivery_accepted:
        # Swiggy style: a rider must accept first. Ask nearest if none asked.
        await ensure_rider_requested(order)
        order = await Order.find_one(Order.order_id == order.order_id)
        assert order is not None
        if order.delivery_partner_id is None:
            raise HTTPException(
                status_code=400,
                detail="No riders available right now. Assign manually.",
            )
        raise HTTPException(
            status_code=400,
            detail="Waiting for rider to accept. Assign manually to override.",
        )

    otp = f"{random.randint(0, 9999):04d}"
    order.delivery_otp = otp
    order.status = "handed_over"
    # Pickup point = rider GPS now (near store). Payout math uses it later.
    _partner = await DeliveryPartner.get(order.delivery_partner_id) if order.delivery_partner_id else None
    if _partner is not None and _partner.last_lat is not None and _partner.last_lng is not None:
        order.pickup_lat = _partner.last_lat
        order.pickup_lng = _partner.last_lng
    order.updated_at = now_ist()
    await order.save()
    await _broadcast_order_event(order, "order_updated")
    if order.user_id:
        from app.services.push_service import send_to_user as _push_handover

        await _push_handover(
            order.user_id,
            "Rider on the way",
            f"{order.order_id} picked up",
            {"order_id": order.order_id or ""},
        )
    return order, otp


async def complete_delivery(
    order_id: str, payload: CompleteDeliveryRequest, current_user: User
) -> Order:
    partner = await DeliveryPartner.find_one(
        DeliveryPartner.user_id == current_user.id
    )
    if partner is None:
        raise HTTPException(status_code=404, detail="Delivery profile not found")

    order = await _get_staff_order(order_id)
    if order.delivery_partner_id != partner.id:
        raise HTTPException(
            status_code=403, detail="This order is not assigned to you"
        )
    if order.status != "handed_over":
        raise HTTPException(
            status_code=400, detail="Order is not out for delivery"
        )

    code = (payload.otp or "").strip()
    # DEV: any 4-digit code verifies. Flip to strict match with the stored
    # delivery_otp once real SMS is wired.
    if len(code) != 4 or not code.isdigit():
        raise HTTPException(status_code=400, detail="Enter the 4-digit OTP")

    order.status = "delivered"
    order.payment_status = "paid"
    # One pie: customer distance fee is the full pie.
    # Sopzy takes commission %. Rider gets the rest.
    pay = await get_delivery_pay()
    gross = round(float(order.delivery_fee or 0.0), 2)
    order.sopzy_commission = round(gross * pay["commission_percent"] / 100, 2)
    rider_tds = round(gross * float(pay["rider_tds_percent"]) / 100, 2)
    order.rider_payout = round(gross - order.sopzy_commission - rider_tds, 2)
    order.updated_at = now_ist()
    await order.save()
    await _broadcast_order_event(order, "order_updated")
    try:
        from app.models.database import Settlement as _Settlement
        from app.services.settlement_service import refresh_settlement as _refresh

        rec = await _Settlement.find_one(
            _Settlement.key == f"rider:order:{order.order_id}"
        )
        if rec is not None:
            await _refresh(rec)
    except Exception:
        pass
    try:
        from app.services.referral_service import record_referral_delivery

        await record_referral_delivery(partner, 1)
    except Exception:
        pass
    if order.user_id:
        from app.services.push_service import send_to_user as _push_done

        await _push_done(
            order.user_id,
            "Delivered",
            f"{order.order_id} delivered. Enjoy!",
            {"order_id": order.order_id or ""},
        )
    return order


async def update_partner_location(
    current_user: User, payload: PartnerLocationUpdate
) -> DeliveryPartner:
    partner = await DeliveryPartner.find_one(
        DeliveryPartner.user_id == current_user.id
    )
    if partner is None:
        raise HTTPException(status_code=404, detail="Delivery profile not found")

    partner.last_lat = payload.lat
    partner.last_lng = payload.lng
    partner.last_seen = now_ist()
    if payload.is_available is not None:
        partner.is_available = payload.is_available
    await partner.save()

    active = await Order.find_one(
        Order.delivery_partner_id == partner.id,
        Order.status == "handed_over",
    )
    if active is not None:
        active.rider_lat = payload.lat
        active.rider_lng = payload.lng
        await active.save()
        await _broadcast_order_event(active, "order_updated")
    from app.services.multi_store_service import update_trip_location

    await update_trip_location(partner, payload.lat, payload.lng)
    return partner
