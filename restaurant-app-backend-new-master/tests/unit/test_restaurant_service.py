import pytest
from fastapi import HTTPException

from app.models.database import RestaurantLocation, RestaurantService
from app.services.order_service import validate_restaurant_service


class TestValidateRestaurantService:
    def test_non_restaurant_without_service_passes(self) -> None:
        validate_restaurant_service("theatre", None)

    def test_non_restaurant_rejects_service(self) -> None:
        with pytest.raises(HTTPException) as exc:
            validate_restaurant_service("theatre", RestaurantService(method="takeaway"))
        assert exc.value.status_code == 400

    def test_restaurant_requires_service(self) -> None:
        with pytest.raises(HTTPException) as exc:
            validate_restaurant_service("restaurant", None)
        assert exc.value.status_code == 400

    def test_dine_in_requires_table_number(self) -> None:
        with pytest.raises(HTTPException) as exc:
            validate_restaurant_service(
                "restaurant", RestaurantService(method="dine_in")
            )
        assert exc.value.status_code == 400

    def test_dine_in_with_table_passes(self) -> None:
        validate_restaurant_service(
            "restaurant", RestaurantService(method="dine_in", table_number="12")
        )

    def test_takeaway_needs_no_extra_fields(self) -> None:
        validate_restaurant_service("restaurant", RestaurantService(method="takeaway"))

    def test_delivery_requires_location(self) -> None:
        with pytest.raises(HTTPException) as exc:
            validate_restaurant_service(
                "restaurant", RestaurantService(method="delivery")
            )
        assert exc.value.status_code == 400

    def test_delivery_with_location_passes(self) -> None:
        validate_restaurant_service(
            "restaurant",
            RestaurantService(
                method="delivery",
                location=RestaurantLocation(lat=12.9, lng=77.6, address="MG Road"),
            ),
        )


class TestRestaurantServiceModel:
    def test_rejects_unknown_method(self) -> None:
        with pytest.raises(ValueError):
            RestaurantService(method="drive_through")
