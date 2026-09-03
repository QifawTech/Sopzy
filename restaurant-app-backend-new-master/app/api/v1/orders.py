from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import (
    get_current_store_admin,
    require_roles,
    verify_store_scope,
)
from app.models.database import Order, User, resolve_role
from app.models.schemas import OrderStatusUpdate, PaginatedResponse
from app.services.order_service import (
    create_order,
    filter_orders,
    get_order_by_id,
    get_orders_by_date,
    get_orders_by_date_range,
    get_orders_by_store,
    get_today_orders,
    update_order_status,
)

router = APIRouter()


@router.post("/orders/create")
async def create_order_endpoint(
    data: Order,
) -> dict[str, str]:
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
    _current_user: User = Depends(verify_store_scope),
) -> PaginatedResponse[Order]:
    skip = (page - 1) * limit
    items, total = await get_orders_by_store(store_id, limit=limit, skip=skip)
    return PaginatedResponse(items=items, total=total, page=page, limit=limit)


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
