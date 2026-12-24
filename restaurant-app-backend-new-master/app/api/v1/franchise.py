from __future__ import annotations

from datetime import date, datetime, time
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.encoders import jsonable_encoder

from app.api.dependencies import (
    get_current_franchise_admin,
    get_current_super_admin,
)
from app.core.config import now_ist
from app.models.database import Order, Store, StorePage, User, resolve_role
from app.models.schemas import (
    AdminPasswordReset,
    FranchiseCreate,
    FranchiseUpdate,
    StaffResponse,
    StorePageAdminResponse,
)
from app.services.dashboard_service import (
    get_dashboard_analytics,
    get_dashboard_stats,
)
from app.services.franchise_service import (
    create_franchise,
    delete_franchise,
    franchise_store_payload,
    get_franchise_admin_profile,
    get_franchise_credentials,
    get_franchise_detail,
    get_franchise_stores,
    list_franchise_commissions,
    list_franchises,
    reset_franchise_password,
    resolve_franchise_store,
    update_franchise,
)
from app.services.gst_report_service import build_gstr1, build_gstr3b
from app.services.menu_service import get_menu_categories, get_menu_items
from app.services.order_service import (
    get_order_by_id,
    get_orders_by_store,
)
from app.services.settlement_service import list_settlements
from app.services.user_service import get_store_staff

router = APIRouter()


def _parse_date(value: str | None, *, end: bool = False) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Date must be YYYY-MM-DD") from exc
    tz = now_ist().tzinfo
    if parsed.tzinfo is None:
        if len(value) <= 10:
            parsed = datetime.combine(
                parsed.date(), time.max if end else time.min
            )
        parsed = parsed.replace(tzinfo=tz)
    return parsed


def _require_feature(store: Store, attr: str, label: str) -> None:
    if not getattr(store, attr, True):
        raise HTTPException(
            status_code=403, detail=f"{label} is not enabled for this store"
        )


def _order_summary(order: Order) -> dict[str, Any]:
    return {
        "_id": str(order.id),
        "order_id": order.order_id,
        "store": str(order.store),
        "user_id": order.user_id,
        "customer_phone": order.customer_phone,
        "items": [
            {
                "item_id": str(i.item_id),
                "item_name": i.item_name,
                "item_price": i.item_price,
                "quantity": i.quantity,
                "row_total": i.row_total,
            }
            for i in (order.items or [])
        ],
        "subtotal": order.subtotal,
        "delivery_fee": order.delivery_fee,
        "gst_percent": order.gst_percent,
        "gst_amount": order.gst_amount,
        "gst_inclusive": order.gst_inclusive,
        "gst_exempt": bool(order.gst_exempt),
        "taxable_value": float(order.taxable_value or 0.0),
        "cgst_amount": float(order.cgst_amount or 0.0),
        "sgst_amount": float(order.sgst_amount or 0.0),
        "exempt_amount": float(order.exempt_amount or 0.0),
        "discount_amount": float(order.discount_amount or 0.0),
        "coupon_code": order.coupon_code,
        "coupon_amount": float(order.coupon_amount or 0.0),
        "refunded_amount": float(order.refunded_amount or 0.0),
        "order_total": order.order_total,
        "payment_method": order.payment_method,
        "status": order.status,
        "order_type": order.order_type,
        "payment_status": order.payment_status,
        "created_at": order.created_at.isoformat() if order.created_at else None,
        "taken_by": str(order.taken_by) if order.taken_by else None,
        "taken_by_name": order.taken_by_name,
        "is_split_payment": order.is_split_payment,
        "cash_amount": order.cash_amount,
        "upi_amount": order.upi_amount,
    }


async def _franchise_store(
    store_id: str, current_user: User = Depends(get_current_franchise_admin)
) -> Store:
    return await resolve_franchise_store(current_user, store_id)


def _staff_response(user: User) -> StaffResponse:
    return StaffResponse(
        id=str(user.id),
        username=user.username,
        name=user.name,
        role=resolve_role(user.role, user.is_super_admin, user.is_store_admin),
        is_active=user.is_active,
        store=str(user.store) if user.store else None,
        created_at=user.created_at,
    )


def _page_response(page: StorePage) -> StorePageAdminResponse:
    return StorePageAdminResponse(
        id=str(page.id),
        store=str(page.store),
        title=page.title,
        slug=page.slug,
        content=page.content,
        status=page.status,
        created_at=page.created_at,
        updated_at=page.updated_at,
    )


# ---------------------------------------------------------------------------
# Super admin: franchise management and commission ledger
# ---------------------------------------------------------------------------


@router.get("/franchises")
async def admin_list_franchises(
    limit: int = Query(50, ge=1, le=100),
    skip: int = Query(0, ge=0),
    search: str | None = Query(None),
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, Any]:
    items, total = await list_franchises(limit=limit, skip=skip, search=search)
    return {
        "items": items,
        "total": total,
        "page": skip // limit + 1,
        "limit": limit,
    }


@router.post("/franchises", status_code=201)
async def admin_create_franchise(
    data: FranchiseCreate,
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, Any]:
    return await create_franchise(data)


@router.get("/franchises/{franchise_id}")
async def admin_get_franchise(
    franchise_id: str,
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, Any]:
    return await get_franchise_detail(franchise_id)


@router.patch("/franchises/{franchise_id}")
async def admin_update_franchise(
    franchise_id: str,
    data: FranchiseUpdate,
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, Any]:
    return await update_franchise(franchise_id, data)


@router.delete("/franchises/{franchise_id}")
async def admin_delete_franchise(
    franchise_id: str,
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, str]:
    return await delete_franchise(franchise_id)


@router.get("/franchises/{franchise_id}/credentials")
async def admin_franchise_credentials(
    franchise_id: str,
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, str]:
    return await get_franchise_credentials(franchise_id)


@router.post("/franchises/{franchise_id}/reset-admin-password")
async def admin_reset_franchise_password(
    franchise_id: str,
    data: AdminPasswordReset,
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, str]:
    return await reset_franchise_password(franchise_id, data.new_password)


@router.get("/admin/franchise-commissions")
async def admin_franchise_commissions(
    month: str | None = Query(None, description="Month in YYYY-MM"),
    franchise_id: str | None = Query(None),
    store_id: str | None = Query(None),
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, Any]:
    return await list_franchise_commissions(
        month=month, franchise_id=franchise_id, store_id=store_id
    )


# ---------------------------------------------------------------------------
# Franchise admin: read-only access to own franchise stores
# ---------------------------------------------------------------------------


@router.get("/franchise-admin/profile")
async def franchise_admin_profile(
    current_user: User = Depends(get_current_franchise_admin),
) -> dict[str, Any]:
    return await get_franchise_admin_profile(current_user)


@router.get("/franchise-admin/stores")
async def franchise_admin_stores(
    current_user: User = Depends(get_current_franchise_admin),
) -> list[dict[str, Any]]:
    profile = await get_franchise_admin_profile(current_user)
    stores = await get_franchise_stores(current_user.franchise_id)  # type: ignore[arg-type]
    return [
        franchise_store_payload(store, profile["name"])
        for store in stores
    ]


@router.get("/franchise-admin/stores/{store_id}")
async def franchise_admin_store_detail(
    store: Store = Depends(_franchise_store),
    current_user: User = Depends(get_current_franchise_admin),
) -> dict[str, Any]:
    profile = await get_franchise_admin_profile(current_user)
    return franchise_store_payload(store, profile["name"])


@router.get("/franchise-admin/stores/{store_id}/dashboard")
async def franchise_admin_store_dashboard(
    start_date: date | None = Query(None),
    end_date: date | None = Query(None),
    store: Store = Depends(_franchise_store),
) -> dict[str, Any]:
    today = now_ist().date()
    start = start_date or end_date or today
    end = end_date or start_date or today
    if start > end:
        raise HTTPException(
            status_code=400, detail="Start date must be before end date"
        )
    stats = await get_dashboard_stats(str(store.id), start, end)
    analytics = await get_dashboard_analytics(str(store.id), start, end)
    return {
        "stats": jsonable_encoder(stats),
        "analytics": jsonable_encoder(analytics),
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
    }


@router.get("/franchise-admin/stores/{store_id}/catalog")
async def franchise_admin_store_catalog(
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    status: bool | None = Query(None),
    store: Store = Depends(_franchise_store),
) -> dict[str, Any]:
    skip = (page - 1) * limit
    categories, _ = await get_menu_categories(
        str(store.id), limit=500, skip=0
    )
    items, total = await get_menu_items(
        str(store.id), status=status, limit=limit, skip=skip
    )
    return {
        "categories": jsonable_encoder(categories),
        "items": jsonable_encoder(items),
        "total": total,
        "page": page,
        "limit": limit,
    }


@router.get("/franchise-admin/stores/{store_id}/orders")
async def franchise_admin_store_orders(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    order_type: str | None = Query(None, pattern=r"^(pos|app)$"),
    store: Store = Depends(_franchise_store),
) -> dict[str, Any]:
    if order_type == "app":
        _require_feature(store, "sopzy_orders_enabled", "Sopzy orders")
    skip = (page - 1) * limit
    items, total = await get_orders_by_store(
        str(store.id), limit=limit, skip=skip, order_type=order_type
    )
    return {
        "items": [_order_summary(order) for order in items],
        "total": total,
        "page": page,
        "limit": limit,
    }


@router.get("/franchise-admin/stores/{store_id}/orders/{order_id}")
async def franchise_admin_store_order_detail(
    order_id: str,
    store: Store = Depends(_franchise_store),
) -> Order:
    order = await get_order_by_id(str(store.id), order_id)
    if order.order_type == "app":
        _require_feature(store, "sopzy_orders_enabled", "Sopzy orders")
    return order


@router.get("/franchise-admin/stores/{store_id}/gst/gstr1")
async def franchise_admin_gstr1(
    start_date: date = Query(...),
    end_date: date = Query(...),
    store: Store = Depends(_franchise_store),
) -> dict[str, Any]:
    _require_feature(store, "gst_reports_enabled", "GST reports")
    return await build_gstr1(str(store.id), start_date, end_date)


@router.get("/franchise-admin/stores/{store_id}/gst/gstr3b")
async def franchise_admin_gstr3b(
    start_date: date = Query(...),
    end_date: date = Query(...),
    store: Store = Depends(_franchise_store),
) -> dict[str, Any]:
    _require_feature(store, "gst_reports_enabled", "GST reports")
    return await build_gstr3b(str(store.id), start_date, end_date)


@router.get("/franchise-admin/stores/{store_id}/settlements")
async def franchise_admin_store_settlements(
    status: str | None = Query(None, pattern="^(pending|paid|cancelled)$"),
    from_date: str | None = None,
    to_date: str | None = None,
    limit: int = Query(100, ge=1, le=500),
    skip: int = Query(0, ge=0),
    store: Store = Depends(_franchise_store),
) -> dict[str, Any]:
    _require_feature(store, "settlements_enabled", "Settlements")
    items, summary = await list_settlements(
        kind="store",
        status=status,
        store_id=store.id,
        start=_parse_date(from_date),
        end=_parse_date(to_date, end=True),
        limit=limit,
        skip=skip,
    )
    return {
        "items": [item.model_dump(mode="json") for item in items],
        "summary": summary,
    }


@router.get("/franchise-admin/stores/{store_id}/pages")
async def franchise_admin_store_pages(
    status: bool | None = Query(None),
    store: Store = Depends(_franchise_store),
) -> list[StorePageAdminResponse]:
    _require_feature(store, "pages_enabled", "Store pages")
    query = StorePage.find(StorePage.store == store.id)
    if status is not None:
        query = StorePage.find(
            StorePage.store == store.id, StorePage.status == status
        )
    pages = await query.sort("-updated_at").to_list()
    return [_page_response(page) for page in pages]


@router.get("/franchise-admin/stores/{store_id}/staff")
async def franchise_admin_store_staff(
    store: Store = Depends(_franchise_store),
) -> list[StaffResponse]:
    users = await get_store_staff(store.id)  # type: ignore[arg-type]
    return [_staff_response(user) for user in users]


@router.get("/franchise-admin/commissions")
async def franchise_admin_commissions(
    month: str | None = Query(None, description="Month in YYYY-MM"),
    store_id: str | None = Query(None),
    current_user: User = Depends(get_current_franchise_admin),
) -> dict[str, Any]:
    return await list_franchise_commissions(
        month=month,
        franchise_id=str(current_user.franchise_id),
        store_id=store_id,
    )
