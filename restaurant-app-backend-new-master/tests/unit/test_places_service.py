from app.services import route_service
from app.services.places_service import _geocode_row, _place_rows


def test_place_rows_maps_google_places_response() -> None:
    rows = _place_rows(
        {
            "places": [
                {
                    "displayName": {"text": "Sopzy Cafe"},
                    "formattedAddress": "Road No 12, Banjara Hills, Hyderabad",
                    "location": {"latitude": 17.4123, "longitude": 78.4385},
                }
            ]
        }
    )
    assert rows == [
        {
            "label": "Sopzy Cafe",
            "subtitle": "Road No 12, Banjara Hills, Hyderabad",
            "lat": 17.4123,
            "lng": 78.4385,
        }
    ]


def test_geocode_row_uses_neighbourhood_and_full_address() -> None:
    row = _geocode_row(
        {
            "results": [
                {
                    "formatted_address": (
                        "Road No 12, Banjara Hills, Hyderabad, Telangana, India"
                    ),
                    "address_components": [
                        {
                            "long_name": "Banjara Hills",
                            "types": ["sublocality_level_1", "sublocality"],
                        },
                        {"long_name": "Hyderabad", "types": ["locality"]},
                    ],
                }
            ]
        }
    )
    assert row == {
        "label": "Banjara Hills",
        "subtitle": "Road No 12, Banjara Hills, Hyderabad, Telangana, India",
    }


async def test_point_eta_falls_back_to_haversine(monkeypatch) -> None:
    async def fail(*args, **kwargs):
        raise RuntimeError("provider down")

    monkeypatch.setattr(route_service, "_google_point_route", fail)
    monkeypatch.setattr(route_service, "_osrm_point_route", fail)

    result = await route_service.point_eta(12.9716, 77.5946, 12.9716, 77.6046)

    assert result.provider == "haversine"
    assert result.distance_km > 1.0
    assert result.duration_min > 0
