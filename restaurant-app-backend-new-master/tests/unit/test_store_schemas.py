import pytest
from pydantic import ValidationError

from app.models.schemas import StoreCreate, StoreSubscriptionCreate, StoreUpdate


class TestStoreUpdateCharges:
    def test_accepts_charge_fields(self) -> None:
        update = StoreUpdate(
            delivery_fee_enabled=True,
            delivery_fee=30.0,
            gst_enabled=True,
            gst_percent=5.0,
        )
        assert update.model_dump(exclude_unset=True) == {
            "delivery_fee_enabled": True,
            "delivery_fee": 30.0,
            "gst_enabled": True,
            "gst_percent": 5.0,
        }

    def test_charge_fields_omitted_by_default(self) -> None:
        assert StoreUpdate().model_dump(exclude_unset=True) == {}

    def test_negative_delivery_fee_rejected(self) -> None:
        with pytest.raises(ValidationError):
            StoreUpdate(delivery_fee=-1.0)

    def test_gst_percent_above_hundred_rejected(self) -> None:
        with pytest.raises(ValidationError):
            StoreUpdate(gst_percent=101.0)


class TestStoreSubscriptionCreate:
    def test_defaults(self) -> None:
        sub = StoreSubscriptionCreate()
        assert sub.plan_slug == "basic"
        assert sub.billing_cycle == "monthly"

    def test_custom_values(self) -> None:
        sub = StoreSubscriptionCreate(plan_slug="pro", billing_cycle="annually")
        assert sub.plan_slug == "pro"
        assert sub.billing_cycle == "annually"

    def test_invalid_billing_cycle_rejected(self) -> None:
        with pytest.raises(ValidationError):
            StoreSubscriptionCreate(billing_cycle="weekly")

    def test_empty_plan_slug_rejected(self) -> None:
        with pytest.raises(ValidationError):
            StoreSubscriptionCreate(plan_slug="")


class TestStoreCreateSubscription:
    def test_default_subscription(self) -> None:
        store = StoreCreate(
            name="Test",
            email="t@t.com",
            address="addr",
            phone="123",
            gstin="gst",
            type="restaurant",
            admin_username="admin",
            admin_password="pass1234",
        )
        assert store.subscription.plan_slug == "basic"
        assert store.subscription.billing_cycle == "monthly"

    def test_nested_subscription(self) -> None:
        store = StoreCreate(
            name="Test",
            email="t@t.com",
            address="addr",
            phone="123",
            gstin="gst",
            type="restaurant",
            admin_username="admin",
            admin_password="pass1234",
            subscription={"plan_slug": "pro", "billing_cycle": "annually"},
        )
        assert store.subscription.plan_slug == "pro"
        assert store.subscription.billing_cycle == "annually"
