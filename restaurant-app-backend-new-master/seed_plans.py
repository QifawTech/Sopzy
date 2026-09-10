import asyncio
from datetime import UTC, datetime
from beanie import init_beanie
from motor.motor_asyncio import AsyncIOMotorClient
from app.models.database import SubscriptionPlan

async def main():
    client = AsyncIOMotorClient("mongodb://localhost:27017")
    await init_beanie(database=client["restaurant_application"], document_models=[SubscriptionPlan])

    plans = await SubscriptionPlan.find_all().to_list()
    print(f"Found {len(plans)} plans")
    for p in plans:
        print(f"  - {p.name} ({p.slug})")

    basic = await SubscriptionPlan.find_one(SubscriptionPlan.slug == "basic")
    if not basic:
        basic = SubscriptionPlan(
            name="Basic",
            slug="basic",
            monthly_price=0,
            annual_price=0,
            description="Free forever",
            is_custom_pricing=False,
            highlighted=False,
            cta_text="Get Started",
            is_active=True,
            features_display=["Digital menu", "QR ordering"],
            created_at=datetime.now(UTC),
            updated_at=datetime.now(UTC),
        )
        await basic.insert()
        print("Created 'basic' plan")

    starter = await SubscriptionPlan.find_one(SubscriptionPlan.slug == "starter")
    if not starter:
        starter = SubscriptionPlan(
            name="Starter",
            slug="starter",
            monthly_price=499,
            annual_price=4999,
            description="For growing stores",
            is_custom_pricing=False,
            highlighted=False,
            cta_text="Get Started",
            is_active=True,
            features_display=["Digital menu", "QR ordering", "UPI payments", "Analytics"],
            created_at=datetime.now(UTC),
            updated_at=datetime.now(UTC),
        )
        await starter.insert()
        print("Created 'starter' plan")

    pro = await SubscriptionPlan.find_one(SubscriptionPlan.slug == "pro")
    if not pro:
        pro = SubscriptionPlan(
            name="Pro",
            slug="pro",
            monthly_price=999,
            annual_price=9999,
            description="For serious businesses",
            is_custom_pricing=False,
            highlighted=True,
            cta_text="Get Started",
            is_active=True,
            has_analytics=True,
            has_export_reports=True,
            has_priority_support=True,
            has_custom_branding=True,
            has_api_access=True,
            features_display=["Digital menu", "QR ordering", "UPI payments", "Analytics", "Export reports", "Priority support", "Custom branding", "API access"],
            created_at=datetime.now(UTC),
            updated_at=datetime.now(UTC),
        )
        await pro.insert()
        print("Created 'pro' plan")

    all_plans = await SubscriptionPlan.find_all().to_list()
    print(f"\nTotal plans: {len(all_plans)}")
    for p in all_plans:
        print(f"  - {p.name} ({p.slug})")

asyncio.run(main())
