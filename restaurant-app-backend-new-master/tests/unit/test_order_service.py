import pytest
from fastapi import HTTPException

from app.models.database import TheatreService
from app.services.order_service import (
    StoreChargeConfig,
    compute_order_charges,
    validate_theatre_service,
)


def _make_config(
    *,
    store_type: str = "theatre",
    delivery_fee_enabled: bool = False,
    delivery_fee: float = 0.0,
    gst_enabled: bool = False,
    gst_percent: float = 0.0,
    gst_inclusive: bool = False,
    gst_exempt: bool = False,
) -> StoreChargeConfig:
    return StoreChargeConfig(
        type=store_type,
        delivery_fee_enabled=delivery_fee_enabled,
        delivery_fee=delivery_fee,
        gst_enabled=gst_enabled,
        gst_percent=gst_percent,
        gst_inclusive=gst_inclusive,
        gst_exempt=gst_exempt,
    )


class TestValidateTheatreService:
    def test_non_theatre_without_service_passes(self) -> None:
        validate_theatre_service("restaurant", None)

    def test_non_theatre_rejects_service(self) -> None:
        with pytest.raises(HTTPException) as exc:
            validate_theatre_service("restaurant", TheatreService(service="self"))
        assert exc.value.status_code == 400

    def test_theatre_requires_service(self) -> None:
        with pytest.raises(HTTPException) as exc:
            validate_theatre_service("theatre", None)
        assert exc.value.status_code == 400

    def test_theatre_self_without_seat_passes(self) -> None:
        validate_theatre_service("theatre", TheatreService(service="self"))

    def test_theatre_deliver_requires_screen_and_seat(self) -> None:
        with pytest.raises(HTTPException) as exc:
            validate_theatre_service(
                "theatre", TheatreService(service="deliver", screen="A")
            )
        assert exc.value.status_code == 400

    def test_theatre_deliver_with_screen_and_seat_passes(self) -> None:
        validate_theatre_service(
            "theatre",
            TheatreService(service="deliver", screen="Screen 1", seat_number="J12"),
        )


class TestTheatreServiceModel:
    def test_rejects_unknown_service_value(self) -> None:
        with pytest.raises(ValueError):
            TheatreService(service="takeaway")


class TestComputeOrderCharges:
    def test_no_charges_when_all_disabled(self) -> None:
        charges = compute_order_charges(
            200.0, _make_config(), TheatreService(service="self")
        )
        assert (
            charges.subtotal,
            charges.delivery_fee,
            charges.gst_percent,
            charges.gst_amount,
            charges.order_total,
        ) == (200.0, 0.0, 0.0, 0.0, 200.0)

    def test_delivery_fee_applied_for_theatre_deliver(self) -> None:
        config = _make_config(delivery_fee_enabled=True, delivery_fee=30.0)
        charges = compute_order_charges(
            200.0,
            config,
            TheatreService(service="deliver", screen="Screen 1", seat_number="J12"),
        )
        assert (charges.delivery_fee, charges.order_total) == (30.0, 230.0)

    def test_delivery_fee_skipped_for_self_pickup(self) -> None:
        config = _make_config(delivery_fee_enabled=True, delivery_fee=30.0)
        charges = compute_order_charges(200.0, config, TheatreService(service="self"))
        assert (charges.delivery_fee, charges.order_total) == (0.0, 200.0)

    def test_delivery_fee_skipped_when_disabled(self) -> None:
        config = _make_config(delivery_fee_enabled=False, delivery_fee=30.0)
        charges = compute_order_charges(
            200.0,
            config,
            TheatreService(service="deliver", screen="Screen 1", seat_number="J12"),
        )
        assert (charges.delivery_fee, charges.order_total) == (0.0, 200.0)

    def test_delivery_fee_skipped_for_non_theatre_store(self) -> None:
        config = _make_config(
            store_type="restaurant", delivery_fee_enabled=True, delivery_fee=30.0
        )
        charges = compute_order_charges(200.0, config, None)
        assert (charges.delivery_fee, charges.order_total) == (0.0, 200.0)

    def test_gst_applied_on_subtotal_only(self) -> None:
        config = _make_config(gst_enabled=True, gst_percent=5.0)
        charges = compute_order_charges(200.0, config, TheatreService(service="self"))
        assert (charges.gst_percent, charges.gst_amount, charges.order_total) == (
            5.0,
            10.0,
            210.0,
        )

    def test_gst_ignored_when_disabled(self) -> None:
        config = _make_config(gst_enabled=False, gst_percent=5.0)
        charges = compute_order_charges(200.0, config, TheatreService(service="self"))
        assert (charges.gst_percent, charges.gst_amount, charges.order_total) == (
            0.0,
            0.0,
            200.0,
        )

    def test_gst_excludes_delivery_fee_from_base(self) -> None:
        config = _make_config(
            delivery_fee_enabled=True,
            delivery_fee=30.0,
            gst_enabled=True,
            gst_percent=5.0,
        )
        charges = compute_order_charges(
            200.0,
            config,
            TheatreService(service="deliver", screen="Screen 1", seat_number="J12"),
        )
        assert (
            charges.delivery_fee,
            charges.gst_amount,
            charges.order_total,
        ) == (30.0, 10.0, 240.0)

    def test_gst_amount_rounded_to_two_decimals(self) -> None:
        config = _make_config(gst_enabled=True, gst_percent=2.5)
        charges = compute_order_charges(99.99, config, TheatreService(service="self"))
        assert charges.gst_amount == round(99.99 * 2.5 / 100, 2)

    def test_inclusive_gst_splits_out_without_changing_total(self) -> None:
        config = _make_config(gst_enabled=True, gst_percent=5.0, gst_inclusive=True)
        charges = compute_order_charges(210.0, config, TheatreService(service="self"))
        assert (
            charges.subtotal,
            charges.gst_amount,
            charges.gst_inclusive,
            charges.order_total,
        ) == (210.0, 10.0, True, 210.0)

    def test_inclusive_gst_adds_delivery_fee_untaxed(self) -> None:
        config = _make_config(
            delivery_fee_enabled=True,
            delivery_fee=30.0,
            gst_enabled=True,
            gst_percent=5.0,
            gst_inclusive=True,
        )
        charges = compute_order_charges(
            210.0,
            config,
            TheatreService(service="deliver", screen="Screen 1", seat_number="J12"),
        )
        assert (
            charges.delivery_fee,
            charges.gst_amount,
            charges.order_total,
        ) == (30.0, 10.0, 240.0)

    def test_exclusive_is_default_mode(self) -> None:
        config = _make_config(gst_enabled=True, gst_percent=5.0)
        charges = compute_order_charges(200.0, config, TheatreService(service="self"))
        assert (charges.gst_inclusive, charges.gst_amount, charges.order_total) == (
            False,
            10.0,
            210.0,
        )

    def test_gst_splits_into_cgst_and_sgst(self) -> None:
        config = _make_config(gst_enabled=True, gst_percent=5.0)
        charges = compute_order_charges(200.0, config, TheatreService(service="self"))
        assert (charges.cgst_amount, charges.sgst_amount) == (5.0, 5.0)

    def test_inclusive_taxable_value_excludes_gst(self) -> None:
        config = _make_config(gst_enabled=True, gst_percent=5.0, gst_inclusive=True)
        charges = compute_order_charges(210.0, config, TheatreService(service="self"))
        assert (charges.taxable_value, charges.exempt_amount) == (200.0, 0.0)

    def test_exempt_gst_has_no_tax_and_marks_exempt(self) -> None:
        config = _make_config(gst_enabled=True, gst_percent=5.0, gst_exempt=True)
        charges = compute_order_charges(200.0, config, TheatreService(service="self"))
        assert (
            charges.gst_percent,
            charges.gst_amount,
            charges.gst_exempt,
            charges.taxable_value,
            charges.exempt_amount,
            charges.order_total,
        ) == (0.0, 0.0, True, 0.0, 200.0, 200.0)

    def test_exempt_flag_ignored_when_gst_disabled(self) -> None:
        config = _make_config(gst_enabled=False, gst_percent=5.0, gst_exempt=True)
        charges = compute_order_charges(200.0, config, TheatreService(service="self"))
        assert (
            charges.gst_exempt,
            charges.gst_amount,
            charges.taxable_value,
            charges.exempt_amount,
        ) == (False, 0.0, 200.0, 0.0)
