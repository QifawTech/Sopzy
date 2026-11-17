from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, Query
from beanie.operators import In

from app.api.dependencies import (
    get_current_store_admin,
    require_roles,
    verify_store_scope,
)
from app.models.database import Order, User, resolve_role
from app.models.schemas import (
    AssignDeliveryRequest,
    CafeCollectPaymentResponse,
    HandoverResponse,
    OrderRefundRequest,
    OrderStatusUpdate,
    PaginatedResponse,
    RestaurantAddItemsRequest,
    RestaurantCollectPaymentRequest,
)
from app.services.order_service import (
    add_restaurant_order_items,
    assign_delivery_order,
    collect_restaurant_payment,
    create_order,
    filter_orders,
    get_order_by_id,
    get_orders_by_date,
    get_orders_by_date_range,
    get_orders_by_store,
    get_today_orders,
    handover_order,
    reject_customer_order,
    remove_restaurant_order_batch,
    update_order_status,
)

router = APIRouter()


@router.post("/orders/create")
async def create_order_endpoint(
    data: Order,
    current_user: User = Depends(require_roles("store_admin", "captain", "kot", "super_admin")),
) -> dict[str, str]:
    data.taken_by = current_user.id
    order = await create_order(data)
    return {
        "message": "Order created successfully",
        "order_id": order.order_id or "",
    }


@router.get("/orders/store/{store_id}")
async def get_orders(
    store_id: str,
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    order_type: str | None = Query(None, pattern=r"^(pos|app)$"),
    _current_user: User = Depends(verify_store_scope),
) -> dict:
    skip = (page - 1) * limit
    items, total = await get_orders_by_store(store_id, limit=limit, skip=skip, order_type=order_type)

    taken_by_ids = {str(o.taken_by) for o in items if o.taken_by}
    user_map: dict[str, str] = {}
    if taken_by_ids:
        from bson import ObjectId
        fetched = await User.find(In(User.id, [ObjectId(tid) for tid in taken_by_ids])).to_list()
        user_map = {str(u.id): (u.name or u.username) for u in fetched}

    result_items = []
    for o in items:
        taken_by_str = str(o.taken_by) if o.taken_by else None
        svc = o.restaurant_service
        item_dict = {
            "_id": str(o.id),
            "order_id": o.order_id,
            "store": str(o.store),
            "user_id": o.user_id,
            "items": [
                {
                    "item_id": str(i.item_id),
                    "item_name": i.item_name,
                    "item_price": i.item_price,
                    "quantity": i.quantity,
                    "row_total": i.row_total,
                }
                for i in (o.items or [])
            ],
            "subtotal": o.subtotal,
            "delivery_fee": o.delivery_fee,
            "gst_percent": o.gst_percent,
            "gst_amount": o.gst_amount,
            "gst_inclusive": o.gst_inclusive,
            "gst_exempt": bool(o.gst_exempt),
            "taxable_value": float(o.taxable_value or 0.0),
            "cgst_amount": float(o.cgst_amount or 0.0),
            "sgst_amount": float(o.sgst_amount or 0.0),
            "exempt_amount": float(o.exempt_amount or 0.0),
            "order_total": o.order_total,
            "payment_method": o.payment_method,
            "status": o.status,
            "order_type": o.order_type,
            "payment_status": o.payment_status,
            "created_at": o.created_at.isoformat() if o.created_at else None,
            "taken_by": taken_by_str,
            "taken_by_name": user_map.get(taken_by_str) if taken_by_str else None,
            "is_split_payment": o.is_split_payment,
            "cash_amount": o.cash_amount,
            "upi_amount": o.upi_amount,
            "restaurant_service": {
                "method": svc.method,
                "table_number": svc.table_number,
                "location": {
                    "lat": svc.location.lat,
                    "lng": svc.location.lng,
                    "address": svc.location.address,
                }
                if svc.location
                else None,
            }
            if svc
            else None,
        }
        result_items.append(item_dict)

    return {"items": result_items, "total": total, "page": page, "limit": limit}


@router.get("/orders/store/{store_id}/today", response_model=list[Order])
async def get_today_orders_endpoint(
    store_id: str,
    limit: int = Query(100, ge=1, le=1000),
    skip: int = Query(0, ge=0),
    _current_user: User = Depends(verify_store_scope),
) -> list[Order]:
    return await get_today_orders(store_id, limit=limit, skip=skip)


@router.get("/orders/store/{store_id}/{order_id}", response_model=Order)
async def get_order(
    store_id: str,
    order_id: str,
    _current_user: User = Depends(verify_store_scope),
) -> Order:
    return await get_order_by_id(store_id, order_id)


@router.patch("/orders/{order_id}/status")
async def update_status(
    order_id: str,
    updates: OrderStatusUpdate,
    current_user: User = Depends(require_roles("store_admin", "captain", "kot")),
) -> dict[str, Any]:
    role = resolve_role(
        current_user.role, current_user.is_super_admin, current_user.is_store_admin
    )
    allowed_store = None if role == "super_admin" else current_user.store
    await update_order_status(order_id, updates, allowed_store=allowed_store)
    update_data = updates.model_dump(exclude_unset=True, exclude_none=True)
    return {
        "message": "Order status updated successfully",
        "order_id": order_id,
        "updated_fields": list(update_data.keys()),
    }


@router.patch("/orders/{order_id}/printed")
async def mark_printed(
    order_id: str,
    current_user: User = Depends(require_roles("store_admin", "captain", "kot")),
) -> dict[str, str]:
    """Print Agent (or POS) ticks an order after printing. Stops doubles."""
    from app.services.order_service import mark_order_printed

    role = resolve_role(
        current_user.role, current_user.is_super_admin, current_user.is_store_admin
    )
    allowed_store = None if role == "super_admin" else current_user.store
    await mark_order_printed(order_id, allowed_store=allowed_store)
    return {"message": "Marked printed", "order_id": order_id}


@router.post("/orders/{order_id}/refund", response_model=Order)
async def refund_order(
    order_id: str,
    data: OrderRefundRequest,
    current_user: User = Depends(require_roles("store_admin", "captain")),
) -> Order:
    """Return dishes (partial or full). Works for cafe + restaurant."""
    from app.services.order_service import refund_order_items

    role = resolve_role(
        current_user.role, current_user.is_super_admin, current_user.is_store_admin
    )
    allowed_store = None if role == "super_admin" else current_user.store
    return await refund_order_items(
        order_id,
        lines=data.lines,
        reason=data.reason,
        by_user_id=current_user.id,
        allowed_store=allowed_store,
    )


@router.post("/orders/{order_id}/reject", response_model=Order)
async def reject_order(
    order_id: str,
    current_user: User = Depends(require_roles("store_admin", "captain")),
) -> Order:
    """Reject an app order before pickup and record a full refund."""
    role = resolve_role(
        current_user.role, current_user.is_super_admin, current_user.is_store_admin
    )
    allowed_store = None if role == "super_admin" else current_user.store
    return await reject_customer_order(
        order_id, by_user_id=current_user.id, allowed_store=allowed_store
    )


@router.post("/orders/{order_id}/add-items")
async def add_items_to_order(
    order_id: str,
    data: RestaurantAddItemsRequest,
    current_user: User = Depends(require_roles("store_admin", "captain")),
) -> dict[str, Any]:
    role = resolve_role(
        current_user.role, current_user.is_super_admin, current_user.is_store_admin
    )
    allowed_store = None if role == "super_admin" else current_user.store
    order, new_lines = await add_restaurant_order_items(
        order_id, data.items, allowed_store=allowed_store
    )
    return {
        "message": "Items added successfully",
        "order_id": order.order_id,
        "added_batch": new_lines[0].added_batch if new_lines else 1,
        "items": [line.model_dump(mode="json") for line in new_lines],
        "order_total": order.order_total,
        "status": order.status,
    }


@router.delete("/orders/{order_id}/batch/{batch}")
async def remove_order_batch(
    order_id: str,
    batch: int,
    current_user: User = Depends(require_roles("store_admin", "kot")),
) -> dict[str, Any]:
    role = resolve_role(
        current_user.role, current_user.is_super_admin, current_user.is_store_admin
    )
    allowed_store = None if role == "super_admin" else current_user.store
    order = await remove_restaurant_order_batch(
        order_id, batch, allowed_store=allowed_store
    )
    return {
        "message": f"Batch {batch} removed successfully",
        "order_id": order.order_id,
        "order_total": order.order_total,
        "status": order.status,
    }


@router.patch("/orders/{order_id}/assign", response_model=Order)
async def assign_order(
    order_id: str,
    data: AssignDeliveryRequest,
    current_user: User = Depends(require_roles("store_admin", "captain")),
) -> Order:
    role = resolve_role(
        current_user.role, current_user.is_super_admin, current_user.is_store_admin
    )
    allowed_store = None if role == "super_admin" else current_user.store
    return await assign_delivery_order(order_id, data, allowed_store=allowed_store)


@router.post("/orders/{order_id}/handover", response_model=HandoverResponse)
async def handover_order_endpoint(
    order_id: str,
    current_user: User = Depends(require_roles("store_admin", "captain")),
) -> HandoverResponse:
    role = resolve_role(
        current_user.role, current_user.is_super_admin, current_user.is_store_admin
    )
    allowed_store = None if role == "super_admin" else current_user.store
    order, otp = await handover_order(order_id, allowed_store=allowed_store)
    return HandoverResponse(
        order_id=order.order_id or "", status=order.status, otp=otp
    )


@router.post("/orders/{order_id}/collect-payment", response_model=CafeCollectPaymentResponse)
async def collect_restaurant_order_payment(
    order_id: str,
    payload: RestaurantCollectPaymentRequest,
    current_user: User = Depends(require_roles("store_admin", "captain")),
) -> CafeCollectPaymentResponse:
    role = resolve_role(
        current_user.role, current_user.is_super_admin, current_user.is_store_admin
    )
    allowed_store = None if role == "super_admin" else current_user.store
    return await collect_restaurant_payment(
        order_id, payload, current_user.id, allowed_store=allowed_store
    )


@router.get(
    "/orders/store/{store_id}/date/{target_date}",
    response_model=list[Order],
)
async def get_orders_by_date_endpoint(
    store_id: str,
    target_date: date,
    limit: int = Query(100, ge=1, le=1000),
    skip: int = Query(0, ge=0),
    _current_user: User = Depends(get_current_store_admin),
) -> list[Order]:
    return await get_orders_by_date(store_id, target_date, limit=limit, skip=skip)


@router.get(
    "/orders/store/{store_id}/date-range/{start_date}/{end_date}",
    response_model=list[Order],
)
async def get_orders_by_range(
    store_id: str,
    start_date: date,
    end_date: date,
    limit: int = Query(1000, ge=1, le=10000),
    skip: int = Query(0, ge=0),
    _current_user: User = Depends(get_current_store_admin),
) -> list[Order]:
    return await get_orders_by_date_range(
        store_id, start_date, end_date, limit=limit, skip=skip
    )


@router.get("/orders/store/{store_id}/filter", response_model=list[Order])
async def filter_orders_endpoint(
    store_id: str,
    from_date: date | None = Query(None, description="Start date (YYYY-MM-DD)"),
    to_date: date | None = Query(None, description="End date (YYYY-MM-DD)"),
    limit: int = Query(1000, ge=1, le=10000),
    skip: int = Query(0, ge=0),
    _current_user: User = Depends(get_current_store_admin),
) -> list[Order]:
    return await filter_orders(store_id, from_date, to_date, limit=limit, skip=skip)


@router.delete("/orders/{order_id}")
async def delete_order_endpoint(
    order_id: str,
    current_user: User = Depends(require_roles("store_admin", "super_admin")),
) -> dict[str, str]:
    """Permanent delete. Store admin needs the store toggle ON."""
    from beanie import PydanticObjectId
    from fastapi import HTTPException

    from app.models.database import Store

    order = None
    if PydanticObjectId.is_valid(order_id):
        order = await Order.get(order_id)
    if order is None:
        order = await Order.find_one(Order.order_id == order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    role = resolve_role(
        current_user.role,
        current_user.is_super_admin,
        current_user.is_store_admin,
    )
    if role != "super_admin":
        if str(current_user.store) != str(order.store):
            raise HTTPException(status_code=403, detail="Not your store order")
        store = await Store.get(order.store)
        if store is None or not store.allow_order_delete:
            raise HTTPException(
                status_code=403, detail="Order delete not enabled for this store"
            )
    await order.delete()
    return {"message": "Order deleted"}
