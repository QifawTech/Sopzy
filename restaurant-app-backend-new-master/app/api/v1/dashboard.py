from datetime import date, datetime
from typing import Any

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import get_current_store_admin, get_current_super_admin
from app.core.config import now_ist
from app.models.database import DeliveryPartner, Order, Store, User
from app.models.schemas import DashboardAnalytics, DashboardStats
from app.services.dashboard_service import get_dashboard_analytics, get_dashboard_stats
from app.services.gst_report_service import build_gstr1, build_gstr3b

router = APIRouter()


@router.get("/dashboard/store/{store_id}/today")
async def dashboard_today(
    store_id: str,
    _current_user: User = Depends(get_current_store_admin),
) -> DashboardStats:
    today = now_ist().date()
    return await get_dashboard_stats(store_id, today, today)


@router.get("/dashboard/store/{store_id}/date/{target_date}")
async def dashboard_by_date(
    store_id: str,
    target_date: date,
    _current_user: User = Depends(get_current_store_admin),
) -> DashboardStats:
    return await get_dashboard_stats(store_id, target_date, target_date)


@router.get("/dashboard/store/{store_id}/date-range/{start_date}/{end_date}")
async def dashboard_by_date_range(
    store_id: str,
    start_date: date,
    end_date: date,
    _current_user: User = Depends(get_current_store_admin),
) -> DashboardStats:
    return await get_dashboard_stats(store_id, start_date, end_date)


@router.get("/dashboard/store/{store_id}/analytics")
async def dashboard_analytics(
    store_id: str,
    start_date: date = Query(..., description="Start date (YYYY-MM-DD)"),
    end_date: date = Query(..., description="End date (YYYY-MM-DD)"),
    _current_user: User = Depends(get_current_store_admin),
) -> DashboardAnalytics:
    return await get_dashboard_analytics(store_id, start_date, end_date)


@router.get("/dashboard/store/{store_id}/gst/gstr1")
async def gst_gstr1(
    store_id: str,
    start_date: date = Query(..., description="Start date (YYYY-MM-DD)"),
    end_date: date = Query(..., description="End date (YYYY-MM-DD)"),
    _current_user: User = Depends(get_current_store_admin),
) -> dict:
    return await build_gstr1(store_id, start_date, end_date)


@router.get("/dashboard/store/{store_id}/gst/gstr3b")
async def gst_gstr3b(
    store_id: str,
    start_date: date = Query(..., description="Start date (YYYY-MM-DD)"),
    end_date: date = Query(..., description="End date (YYYY-MM-DD)"),
    _current_user: User = Depends(get_current_store_admin),
) -> dict:
    return await build_gstr3b(store_id, start_date, end_date)


@router.get("/dashboard/super-admin/overview")
async def super_admin_overview(
    _current_user: User = Depends(get_current_super_admin),
) -> dict:
    today = now_ist().date()
    start_dt = datetime.combine(today, datetime.min.time())
    end_dt = datetime.combine(today, datetime.max.time())

    collection = Order.get_motor_collection()

    pipeline: list[dict[str, Any]] = [
        {"$match": {"created_at": {"$gte": start_dt, "$lte": end_dt}}},
        {
            "$group": {
                "_id": None,
                "orders_count": {"$sum": 1},
                "total_sales": {"$sum": "$order_total"},
            }
        },
    ]
    result = await collection.aggregate(pipeline).to_list(length=1)

    orders_count = result[0]["orders_count"] if result else 0
    total_sales = result[0]["total_sales"] if result else 0

    total_stores = await Store.find_all().count()
    active_stores = await Store.find(Store.status == True).count()

    users_collection = User.get_motor_collection()
    total_customers = await users_collection.count_documents({"role": "customer"})

    total_delivery_partners = await DeliveryPartner.find_all().count()

    return {
        "orders_count": orders_count,
        "total_sales": float(total_sales) if total_sales else 0,
        "total_stores": total_stores,
        "active_stores": active_stores,
        "total_customers": total_customers,
        "total_delivery_partners": total_delivery_partners,
    }
