from datetime import UTC, datetime, timedelta

from beanie import PydanticObjectId
from fastapi import HTTPException

from app.models.database import Store, StoreSubscription, SubscriptionPlan


async def create_subscription(
    store: Store,
    plan_slug: str,
    billing_cycle: str,
) -> StoreSubscription:
    plan = await SubscriptionPlan.find_one(SubscriptionPlan.slug == plan_slug)
    if not plan:
        raise HTTPException(
            status_code=400,
            detail=f"Subscription plan '{plan_slug}' not found",
        )

    now = datetime.now(UTC)

    if plan_slug == "basic":
        status = "trial"
        expires_at = now + timedelta(days=14)
    else:
        status = "active"
        if billing_cycle == "annually":
            expires_at = now + timedelta(days=365)
        else:
            expires_at = now + timedelta(days=30)

    subscription = StoreSubscription(
        store=store.id,
        plan=plan.id,
        plan_slug=plan_slug,
        billing_cycle=billing_cycle,
        status=status,
        started_at=now,
        expires_at=expires_at,
        created_at=now,
        updated_at=now,
    )
    await subscription.insert()
    return subscription


async def get_store_subscription(store_id: str) -> StoreSubscription | None:
    try:
        oid = PydanticObjectId(store_id)
    except Exception as e:
        raise HTTPException(status_code=400, detail="Invalid store ID") from e

    return await StoreSubscription.find_one(StoreSubscription.store == oid)


async def get_subscriptions(
    limit: int = 100, skip: int = 0
) -> tuple[list[StoreSubscription], int]:
    query = StoreSubscription.find()
    total = await query.count()
    items = await query.skip(skip).limit(limit).to_list()
    return items, total
