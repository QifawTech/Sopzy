from collections.abc import Mapping
from datetime import date, datetime
from typing import Any

from beanie import PydanticObjectId
from fastapi import HTTPException
from pydantic import BaseModel

from app.core.config import now_ist
from app.models.database import (
    Order,
    RestaurantService,
    Store,
    TheatreScreen,
    TheatreService,
)
from app.models.schemas import (
    OrderItemPayload,
    OrderPayload,
    OrderStatusUpdate,
    WebSocketEvent,
)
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


class OrderCharges(BaseModel):
    subtotal: float
    delivery_fee: float
    gst_percent: float
    gst_amount: float
    gst_inclusive: bool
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

    gst_percent = config.gst_percent if config.gst_enabled else 0.0
    if config.gst_inclusive:
        gst_amount = round(subtotal - subtotal / (1 + gst_percent / 100), 2)
        order_total = round(subtotal + delivery_fee, 2)
    else:
        gst_amount = round(subtotal * gst_percent / 100, 2)
        order_total = round(subtotal + delivery_fee + gst_amount, 2)

    return OrderCharges(
        subtotal=subtotal,
        delivery_fee=delivery_fee,
        gst_percent=gst_percent,
        gst_amount=gst_amount,
        gst_inclusive=config.gst_inclusive,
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
    if store_type == "cafe":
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

    validate_theatre_service(store.type, data.theatre_service)
    validate_restaurant_service(store.type, data.restaurant_service)
    if data.theatre_service is not None and data.theatre_service.service == "deliver":
        await _ensure_screen_configured(data.store, data.theatre_service.screen)

    if not data.order_id:
        order_count = await Order.find(Order.store == data.store).count()
        store_prefix = store.store_id.upper().replace(" ", "-")
        data.order_id = f"{store_prefix}-{order_count + 1:04d}"

    subtotal = sum(item.row_total for item in data.items)
    config = StoreChargeConfig.model_validate(store, from_attributes=True)
    charges = compute_order_charges(subtotal, config, data.theatre_service)
    data.subtotal = charges.subtotal
    data.delivery_fee = charges.delivery_fee
    data.gst_percent = charges.gst_percent
    data.gst_amount = charges.gst_amount
    data.gst_inclusive = charges.gst_inclusive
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
        gst_percent=order.gst_percent,
        gst_amount=order.gst_amount,
        gst_inclusive=order.gst_inclusive,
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
    )


async def _broadcast_order_event(order: Order, event: str) -> None:
    payload = _order_to_payload(order)
    ws_event = WebSocketEvent(event=event, data=payload)
    await manager.broadcast_to_store(
        str(order.store), ws_event.model_dump(mode="json", by_alias=True)
    )


async def get_orders_by_store(
    store_id: str, limit: int = 100, skip: int = 0
) -> tuple[list[Order], int]:
    store_oid = PydanticObjectId(store_id)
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

    return (
        await Order.find(
            Order.store == store_oid,
            Order.created_at >= start_dt,  # type: ignore[operator]
            Order.created_at <= end_dt,  # type: ignore[operator]
        )
        .skip(skip)
        .limit(limit)
        .to_list()
    )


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

    order.updated_at = now_ist()
    for key, value in update_data.items():
        setattr(order, key, value)
    await order.save()

    await _broadcast_order_event(order, "order_updated")
    return order
