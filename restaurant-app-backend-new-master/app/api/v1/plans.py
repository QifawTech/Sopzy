from typing import Any

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import get_current_super_admin
from app.models.database import SubscriptionPlan, User
from app.models.schemas import (
    PaginatedResponse,
    SubscriptionPlanCreate,
    SubscriptionPlanUpdate,
)
from app.services.plan_service import (
    create_plan,
    delete_plan,
    get_active_plans,
    get_plan,
    get_plans,
    patch_plan,
    seed_default_plans,
)

router = APIRouter()


def _plan_to_public_dict(plan: SubscriptionPlan) -> dict[str, Any]:
    return {
        "_id": str(plan.id),
        "name": plan.name,
        "slug": plan.slug,
        "display_order": plan.display_order,
        "monthly_price": plan.monthly_price,
        "annual_price": plan.annual_price,
        "description": plan.description,
        "is_custom_pricing": plan.is_custom_pricing,
        "highlighted": plan.highlighted,
        "cta_text": plan.cta_text,
        "max_menu_items": plan.max_menu_items,
        "max_categories": plan.max_categories,
        "max_orders_per_month": plan.max_orders_per_month,
        "has_bulk_import": plan.has_bulk_import,
        "has_analytics": plan.has_analytics,
        "has_export_reports": plan.has_export_reports,
        "has_priority_support": plan.has_priority_support,
        "has_custom_branding": plan.has_custom_branding,
        "has_api_access": plan.has_api_access,
        "features_display": plan.features_display,
    }


def _plan_to_admin_dict(plan: SubscriptionPlan) -> dict[str, Any]:
    result = _plan_to_public_dict(plan)
    result["is_active"] = plan.is_active
    result["created_at"] = str(plan.created_at) if plan.created_at else None
    result["updated_at"] = str(plan.updated_at) if plan.updated_at else None
    return result


@router.get("/plans")
async def list_public_plans() -> list[dict[str, Any]]:
    plans = await get_active_plans()
    return [_plan_to_public_dict(plan) for plan in plans]


@router.get("/admin/plans")
async def list_admin_plans(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    _current_user: User = Depends(get_current_super_admin),
) -> PaginatedResponse[dict[str, Any]]:
    skip = (page - 1) * limit
    plans, total = await get_plans(limit=limit, skip=skip)
    return PaginatedResponse(
        items=[_plan_to_admin_dict(plan) for plan in plans],
        total=total,
        page=page,
        limit=limit,
    )


@router.get("/admin/plans/{plan_id}")
async def get_admin_plan(
    plan_id: str,
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, Any]:
    plan = await get_plan(plan_id)
    return _plan_to_admin_dict(plan)


@router.post("/admin/plans")
async def create_admin_plan(
    plan_data: SubscriptionPlanCreate,
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, str]:
    plan = await create_plan(plan_data)
    return {
        "id": str(plan.id),
        "message": "Subscription plan created successfully",
    }


@router.patch("/admin/plans/{plan_id}")
async def patch_admin_plan(
    plan_id: str,
    updates: SubscriptionPlanUpdate,
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, Any]:
    plan = await patch_plan(plan_id, updates)
    update_data = updates.model_dump(exclude_unset=True)
    return {
        "message": "Subscription plan updated successfully",
        "plan_id": str(plan.id),
        "updated_fields": list(update_data.keys()),
    }


@router.delete("/admin/plans/{plan_id}")
async def delete_admin_plan(
    plan_id: str,
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, str]:
    await delete_plan(plan_id)
    return {"message": "Subscription plan deleted successfully"}


@router.post("/admin/plans/seed")
async def seed_plans(
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, Any]:
    plans = await seed_default_plans()
    return {
        "message": "Default plans seeded successfully",
        "count": len(plans),
    }
