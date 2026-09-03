from datetime import UTC, datetime

from beanie import PydanticObjectId
from fastapi import HTTPException

from app.models.database import SubscriptionPlan
from app.models.schemas import SubscriptionPlanCreate, SubscriptionPlanUpdate


async def get_plans(
    limit: int = 100, skip: int = 0
) -> tuple[list[SubscriptionPlan], int]:
    query = SubscriptionPlan.find()
    total = await query.count()
    items = await query.sort("+display_order").skip(skip).limit(limit).to_list()
    return items, total


async def get_active_plans() -> list[SubscriptionPlan]:
    return (
        await SubscriptionPlan.find(SubscriptionPlan.is_active == True)  # noqa: E712
        .sort("+display_order")
        .to_list()
    )


async def get_plan(plan_id: str) -> SubscriptionPlan:
    plan: SubscriptionPlan | None = None
    try:
        oid = PydanticObjectId(plan_id)
        plan = await SubscriptionPlan.find_one(SubscriptionPlan.id == oid)
    except Exception:
        pass

    if not plan:
        plan = await SubscriptionPlan.find_one(SubscriptionPlan.slug == plan_id)

    if not plan:
        raise HTTPException(status_code=404, detail="Subscription plan not found")
    return plan


async def create_plan(plan_data: SubscriptionPlanCreate) -> SubscriptionPlan:
    existing = await SubscriptionPlan.find_one(SubscriptionPlan.slug == plan_data.slug)
    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"A plan with slug '{plan_data.slug}' already exists",
        )

    now = datetime.now(UTC)
    plan = SubscriptionPlan(
        **plan_data.model_dump(),
        created_at=now,
        updated_at=now,
    )
    await plan.insert()
    return plan


async def patch_plan(plan_id: str, updates: SubscriptionPlanUpdate) -> SubscriptionPlan:
    existing = await SubscriptionPlan.find_one(
        SubscriptionPlan.id == PydanticObjectId(plan_id)
    )
    if not existing:
        raise HTTPException(status_code=404, detail="Subscription plan not found")

    update_data = updates.model_dump(exclude_unset=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No valid fields to update")

    if "slug" in update_data and update_data["slug"] != existing.slug:
        slug_conflict = await SubscriptionPlan.find_one(
            SubscriptionPlan.slug == update_data["slug"]
        )
        if slug_conflict:
            raise HTTPException(
                status_code=400,
                detail=f"A plan with slug '{update_data['slug']}' already exists",
            )

    for key, value in update_data.items():
        setattr(existing, key, value)
    existing.updated_at = datetime.now(UTC)
    await existing.save()
    return existing


async def delete_plan(plan_id: str) -> None:
    existing = await SubscriptionPlan.find_one(
        SubscriptionPlan.id == PydanticObjectId(plan_id)
    )
    if not existing:
        raise HTTPException(status_code=404, detail="Subscription plan not found")
    await existing.delete()


async def seed_default_plans() -> list[SubscriptionPlan]:
    existing_count = await SubscriptionPlan.find().count()
    if existing_count > 0:
        return await SubscriptionPlan.find().sort("+display_order").to_list()

    now = datetime.now(UTC)
    plans_data = [
        SubscriptionPlan(
            name="Basic",
            slug="basic",
            display_order=0,
            monthly_price=0,
            annual_price=0,
            description="For small stores just getting started with 14-day free trial",
            is_custom_pricing=False,
            highlighted=False,
            cta_text="Start Free Trial",
            is_active=True,
            max_menu_items=20,
            max_categories=3,
            max_orders_per_month=3000,
            has_bulk_import=False,
            has_analytics=False,
            has_export_reports=False,
            has_priority_support=False,
            has_custom_branding=False,
            has_api_access=False,
            features_display=[
                "14-day free trial",
                "Up to 20 menu items",
                "Up to 3 categories",
                "Up to 3,000 orders/month",
                "Order management + create orders",
                "Online store with payment gateway",
                "Email support",
            ],
            created_at=now,
            updated_at=now,
        ),
        SubscriptionPlan(
            name="Pro",
            slug="pro",
            display_order=1,
            monthly_price=999,
            annual_price=9999,
            description="For growing businesses",
            is_custom_pricing=False,
            highlighted=True,
            cta_text="Get Started",
            is_active=True,
            max_menu_items=None,
            max_categories=None,
            max_orders_per_month=None,
            has_bulk_import=True,
            has_analytics=True,
            has_export_reports=True,
            has_priority_support=True,
            has_custom_branding=False,
            has_api_access=False,
            features_display=[
                "Unlimited menu items",
                "Unlimited categories",
                "Unlimited orders",
                "Order management + create orders",
                "Online store with payment gateway",
                "Bulk menu import",
                "Analytics dashboard",
                "Export sales reports",
                "Priority support",
            ],
            created_at=now,
            updated_at=now,
        ),
        SubscriptionPlan(
            name="Enterprise",
            slug="enterprise",
            display_order=2,
            monthly_price=0,
            annual_price=0,
            description="For large businesses and chains",
            is_custom_pricing=True,
            highlighted=False,
            cta_text="Contact Us",
            is_active=True,
            max_menu_items=None,
            max_categories=None,
            max_orders_per_month=None,
            has_bulk_import=True,
            has_analytics=True,
            has_export_reports=True,
            has_priority_support=True,
            has_custom_branding=True,
            has_api_access=True,
            features_display=[
                "Everything in Pro",
                "Custom branding",
                "API access",
                "Custom integrations",
                "Dedicated account manager",
            ],
            created_at=now,
            updated_at=now,
        ),
    ]

    for plan in plans_data:
        await plan.insert()
    return plans_data
