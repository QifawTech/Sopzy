import pytest
from pydantic import ValidationError

from app.models.schemas import SubscriptionPlanCreate, SubscriptionPlanUpdate


class TestSubscriptionPlanCreate:
    def test_minimal_valid(self) -> None:
        plan = SubscriptionPlanCreate(name="Free", slug="free")
        assert plan.name == "Free"
        assert plan.slug == "free"
        assert plan.monthly_price == 0
        assert plan.is_active is True
        assert plan.features_display == []

    def test_slug_rejects_spaces(self) -> None:
        with pytest.raises(ValidationError):
            SubscriptionPlanCreate(name="Bad", slug="has spaces")

    def test_slug_rejects_uppercase(self) -> None:
        with pytest.raises(ValidationError):
            SubscriptionPlanCreate(name="Bad", slug="HasUpper")

    def test_slug_accepts_hyphens(self) -> None:
        plan = SubscriptionPlanCreate(name="My Plan", slug="my-plan")
        assert plan.slug == "my-plan"

    def test_negative_price_rejected(self) -> None:
        with pytest.raises(ValidationError):
            SubscriptionPlanCreate(name="Bad", slug="bad", monthly_price=-1)

    def test_max_items_must_be_positive_if_set(self) -> None:
        with pytest.raises(ValidationError):
            SubscriptionPlanCreate(name="Bad", slug="bad", max_menu_items=0)

    def test_max_items_none_means_unlimited(self) -> None:
        plan = SubscriptionPlanCreate(name="Pro", slug="pro", max_menu_items=None)
        assert plan.max_menu_items is None

    def test_full_plan_creation(self) -> None:
        plan = SubscriptionPlanCreate(
            name="Pro",
            slug="pro",
            display_order=1,
            monthly_price=999,
            annual_price=9999,
            description="For growing businesses",
            highlighted=True,
            max_menu_items=None,
            has_bulk_import=True,
            has_analytics=True,
            features_display=["Unlimited items", "Analytics"],
        )
        assert plan.monthly_price == 999
        assert plan.highlighted is True
        assert plan.has_bulk_import is True
        assert plan.features_display == ["Unlimited items", "Analytics"]


class TestSubscriptionPlanUpdate:
    def test_all_none_by_default(self) -> None:
        update = SubscriptionPlanUpdate()
        dumped = update.model_dump(exclude_unset=True)
        assert dumped == {}

    def test_partial_update(self) -> None:
        update = SubscriptionPlanUpdate(name="New Name", monthly_price=499)
        dumped = update.model_dump(exclude_unset=True)
        assert dumped == {"name": "New Name", "monthly_price": 499}

    def test_can_set_limit_to_none(self) -> None:
        update = SubscriptionPlanUpdate(max_menu_items=None)
        dumped = update.model_dump(exclude_unset=True)
        assert "max_menu_items" in dumped
        assert dumped["max_menu_items"] is None

    def test_slug_validation_on_update(self) -> None:
        with pytest.raises(ValidationError):
            SubscriptionPlanUpdate(slug="Has Spaces!")
