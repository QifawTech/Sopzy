from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from beanie import PydanticObjectId
from httpx import AsyncClient

from app.core.security import get_password_hash
from app.models.database import Order, Store, TheatreScreen


async def _make_store(store_id: str, store_type: str) -> Store:
    store = Store(
        name=f"{store_type.title()} Store",
        store_id=store_id,
        email=f"{store_id}@store.com",
        address="1 Main St",
        phone="9000000000",
        gstin="GST111",
        type=store_type,
        admin_username=f"{store_id}_admin",
        admin_password=get_password_hash("testpass12345"),
        status=True,
    )
    await store.insert()
    return store


async def _make_screen(store_oid: str, name: str, status: bool = True) -> None:
    screen = TheatreScreen(store=PydanticObjectId(store_oid), name=name, status=status)
    await screen.insert()


@pytest_asyncio.fixture
async def theatre_store(client: AsyncClient) -> AsyncIterator[str]:
    store = await _make_store("theatre-one", "theatre")
    yield str(store.id)


@pytest_asyncio.fixture
async def generic_store(client: AsyncClient) -> AsyncIterator[str]:
    store = await _make_store("cafe-one", "cafe")
    yield str(store.id)


def _order_payload(
    store_oid: str, theatre_service: dict[str, str] | None = None
) -> dict[str, object]:
    payload: dict[str, object] = {
        "quote_id": "Q-1",
        "store": store_oid,
        "items": [
            {
                "item_id": "i1",
                "item_name": "Popcorn",
                "item_price": 100.0,
                "quantity": 2,
                "row_total": 200.0,
            }
        ],
        "order_total": 200.0,
        "payment_method": "cash",
    }
    if theatre_service is not None:
        payload["theatre_service"] = theatre_service
    return payload


class TestCreateOrderTheatreService:
    @pytest.mark.asyncio
    async def test_theatre_deliver_order_created(
        self, client: AsyncClient, theatre_store: str
    ) -> None:
        await _make_screen(theatre_store, "Screen 1")
        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(
                theatre_store,
                {"service": "deliver", "screen": "Screen 1", "seat_number": "J12"},
            ),
        )
        assert response.status_code == 200
        order_id = response.json()["order_id"]

        order = await Order.find_one(Order.order_id == order_id)
        assert order is not None
        assert order.theatre_service is not None
        assert (
            order.theatre_service.service,
            order.theatre_service.screen,
            order.theatre_service.seat_number,
        ) == ("deliver", "Screen 1", "J12")

    @pytest.mark.asyncio
    async def test_theatre_self_order_created(
        self, client: AsyncClient, theatre_store: str
    ) -> None:
        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(theatre_store, {"service": "self"}),
        )
        assert response.status_code == 200

    @pytest.mark.asyncio
    async def test_theatre_requires_service(
        self, client: AsyncClient, theatre_store: str
    ) -> None:
        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(theatre_store),
        )
        assert response.status_code == 400
        assert "required for theatre" in response.json()["detail"]

    @pytest.mark.asyncio
    async def test_theatre_deliver_missing_seat_rejected(
        self, client: AsyncClient, theatre_store: str
    ) -> None:
        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(
                theatre_store, {"service": "deliver", "screen": "Screen 1"}
            ),
        )
        assert response.status_code == 400
        assert "seat number" in response.json()["detail"].lower()

    @pytest.mark.asyncio
    async def test_theatre_deliver_unknown_screen_rejected(
        self, client: AsyncClient, theatre_store: str
    ) -> None:
        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(
                theatre_store,
                {"service": "deliver", "screen": "Screen 9", "seat_number": "J12"},
            ),
        )
        assert response.status_code == 400
        assert "not a configured screen" in response.json()["detail"]

    @pytest.mark.asyncio
    async def test_theatre_deliver_inactive_screen_rejected(
        self, client: AsyncClient, theatre_store: str
    ) -> None:
        await _make_screen(theatre_store, "Screen 2", status=False)
        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(
                theatre_store,
                {"service": "deliver", "screen": "Screen 2", "seat_number": "J12"},
            ),
        )
        assert response.status_code == 400
        assert "not a configured screen" in response.json()["detail"]

    @pytest.mark.asyncio
    async def test_non_theatre_rejects_theatre_service(
        self, client: AsyncClient, generic_store: str
    ) -> None:
        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(generic_store, {"service": "self"}),
        )
        assert response.status_code == 400
        assert "only allowed for theatre" in response.json()["detail"]

    @pytest.mark.asyncio
    async def test_non_theatre_order_created_without_service(
        self, client: AsyncClient, generic_store: str
    ) -> None:
        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(generic_store),
        )
        assert response.status_code == 200


async def _make_theatre_store_with_charges(store_id: str) -> Store:
    store = await _make_store(store_id, "theatre")
    store.delivery_fee_enabled = True
    store.delivery_fee = 30.0
    store.gst_enabled = True
    store.gst_percent = 5.0
    await store.save()
    return store


class TestOrderCharges:
    @pytest.mark.asyncio
    async def test_deliver_order_total_includes_fee_and_gst(
        self, client: AsyncClient
    ) -> None:
        store = await _make_theatre_store_with_charges("theatre-charges")
        await _make_screen(str(store.id), "Screen 1")

        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(
                str(store.id),
                {"service": "deliver", "screen": "Screen 1", "seat_number": "J12"},
            ),
        )
        assert response.status_code == 200

        order = await Order.find_one(Order.order_id == response.json()["order_id"])
        assert order is not None
        assert (
            order.subtotal,
            order.delivery_fee,
            order.gst_percent,
            order.gst_amount,
            order.order_total,
        ) == (200.0, 30.0, 5.0, 10.0, 240.0)

    @pytest.mark.asyncio
    async def test_self_pickup_order_excludes_delivery_fee(
        self, client: AsyncClient
    ) -> None:
        store = await _make_theatre_store_with_charges("theatre-selfpickup")

        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(str(store.id), {"service": "self"}),
        )
        assert response.status_code == 200

        order = await Order.find_one(Order.order_id == response.json()["order_id"])
        assert order is not None
        assert (order.delivery_fee, order.gst_amount, order.order_total) == (
            0.0,
            10.0,
            210.0,
        )

    @pytest.mark.asyncio
    async def test_inclusive_gst_keeps_total_and_splits_tax(
        self, client: AsyncClient
    ) -> None:
        store = await _make_store("theatre-inclusive", "theatre")
        store.gst_enabled = True
        store.gst_percent = 5.0
        store.gst_inclusive = True
        await store.save()

        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(str(store.id), {"service": "self"}),
        )
        assert response.status_code == 200

        order = await Order.find_one(Order.order_id == response.json()["order_id"])
        assert order is not None
        assert (
            order.subtotal,
            order.gst_amount,
            order.gst_inclusive,
            order.order_total,
        ) == (200.0, round(200.0 - 200.0 / 1.05, 2), True, 200.0)
