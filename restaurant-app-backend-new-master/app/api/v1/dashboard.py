from datetime import date

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import get_current_store_admin
from app.core.config import now_ist
from app.models.database import User
from app.models.schemas import DashboardAnalytics, DashboardStats
from app.services.dashboard_service import get_dashboard_analytics, get_dashboard_stats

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
