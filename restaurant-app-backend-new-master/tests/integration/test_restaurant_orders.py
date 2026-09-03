from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from httpx import AsyncClient

from app.core.config import get_settings
from app.core.security import create_access_token, get_password_hash
from app.models.database import Order, Store, User, UserRole


async def _make_store(store_id: str, store_type: str) -> Store:
    store = Store(
        name=f"{store_type.title()} {store_id}",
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


async def _make_staff(username: str, role: UserRole, store: Store) -> str:
    settings = get_settings()
    user = User(
        email=f"{username}@staff.internal",
        username=username,
        password_hash=get_password_hash("testpass12345"),
        is_active=True,
        role=role,
        store=store.id,
    )
    await user.insert()
    return create_access_token(
        subject=str(user.id),
        secret=settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
        expires_minutes=settings.access_token_expire_minutes,
    )


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _order_payload(
    store_oid: str,
    restaurant_service: dict[str, object] | None = None,
    customer_phone: str | None = None,
) -> dict[str, object]:
    payload: dict[str, object] = {
        "quote_id": "Q-1",
        "store": store_oid,
        "items": [
            {
                "item_id": "i1",
                "item_name": "Biryani",
                "item_price": 150.0,
                "quantity": 2,
                "row_total": 300.0,
            }
        ],
        "order_total": 300.0,
        "payment_method": "cash",
    }
    if restaurant_service is not None:
        payload["restaurant_service"] = restaurant_service
    if customer_phone is not None:
        payload["customer_phone"] = customer_phone
    return payload


@pytest_asyncio.fixture
async def restaurant_store(client: AsyncClient) -> AsyncIterator[str]:
    store = await _make_store("resto-one", "restaurant")
    yield str(store.id)


class TestCreateRestaurantOrder:
    @pytest.mark.asyncio
    async def test_dine_in_order_persists_service_and_phone(
        self, client: AsyncClient, restaurant_store: str
    ) -> None:
        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(
                restaurant_store,
                {"method": "dine_in", "table_number": "7"},
                customer_phone="9876543210",
            ),
        )
        assert response.status_code == 200

        order = await Order.find_one(Order.order_id == response.json()["order_id"])
        assert order is not None
        assert order.restaurant_service is not None
        assert (
            order.restaurant_service.method,
            order.restaurant_service.table_number,
            order.customer_phone,
        ) == ("dine_in", "7", "9876543210")

    @pytest.mark.asyncio
    async def test_takeaway_order_created(
        self, client: AsyncClient, restaurant_store: str
    ) -> None:
        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(restaurant_store, {"method": "takeaway"}),
        )
        assert response.status_code == 200

    @pytest.mark.asyncio
    async def test_dine_in_without_table_rejected(
        self, client: AsyncClient, restaurant_store: str
    ) -> None:
        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(restaurant_store, {"method": "dine_in"}),
        )
        assert response.status_code == 400
        assert "table number" in response.json()["detail"].lower()

    @pytest.mark.asyncio
    async def test_delivery_without_location_rejected(
        self, client: AsyncClient, restaurant_store: str
    ) -> None:
        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(restaurant_store, {"method": "delivery"}),
        )
        assert response.status_code == 400
        assert "location" in response.json()["detail"].lower()

    @pytest.mark.asyncio
    async def test_restaurant_requires_service(
        self, client: AsyncClient, restaurant_store: str
    ) -> None:
        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(restaurant_store),
        )
        assert response.status_code == 400
        assert "required for restaurant" in response.json()["detail"]

    @pytest.mark.asyncio
    async def test_restaurant_rejects_theatre_service(
        self, client: AsyncClient, restaurant_store: str
    ) -> None:
        payload = _order_payload(restaurant_store, {"method": "takeaway"})
        payload["theatre_service"] = {"service": "self"}
        response = await client.post("/api/v1/orders/create", json=payload)
        assert response.status_code == 400
        assert "only allowed for theatre" in response.json()["detail"]

    @pytest.mark.asyncio
    async def test_theatre_store_rejects_restaurant_service(
        self, client: AsyncClient
    ) -> None:
        theatre = await _make_store("theatre-x", "theatre")
        # supply a valid theatre_service so the restaurant validator is what rejects
        payload = _order_payload(str(theatre.id), {"method": "takeaway"})
        payload["theatre_service"] = {"service": "self"}
        response = await client.post("/api/v1/orders/create", json=payload)
        assert response.status_code == 400
        assert "only allowed for restaurant" in response.json()["detail"]


class TestStatusTransitionAuth:
    async def _place_dine_in_order(self, client: AsyncClient, store_oid: str) -> str:
        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(store_oid, {"method": "dine_in", "table_number": "3"}),
        )
        assert response.status_code == 200
        return response.json()["order_id"]

    @pytest.mark.asyncio
    async def test_kot_can_advance_own_store_order(self, client: AsyncClient) -> None:
        store = await _make_store("resto-kot", "restaurant")
        kot_token = await _make_staff("kot_user", "kot", store)
        order_id = await self._place_dine_in_order(client, str(store.id))

        response = await client.patch(
            f"/api/v1/orders/{order_id}/status",
            json={"status": "preparing"},
            headers=_auth(kot_token),
        )
        assert response.status_code == 200

        order = await Order.find_one(Order.order_id == order_id)
        assert order is not None and order.status == "preparing"

    @pytest.mark.asyncio
    async def test_kot_cannot_touch_other_store_order(
        self, client: AsyncClient
    ) -> None:
        store_a = await _make_store("resto-a", "restaurant")
        store_b = await _make_store("resto-b", "restaurant")
        kot_b_token = await _make_staff("kot_b", "kot", store_b)
        order_id = await self._place_dine_in_order(client, str(store_a.id))

        response = await client.patch(
            f"/api/v1/orders/{order_id}/status",
            json={"status": "preparing"},
            headers=_auth(kot_b_token),
        )
        assert response.status_code == 403

    @pytest.mark.asyncio
    async def test_reject_status_accepted(self, client: AsyncClient) -> None:
        store = await _make_store("resto-reject", "restaurant")
        kot_token = await _make_staff("kot_reject", "kot", store)
        order_id = await self._place_dine_in_order(client, str(store.id))

        response = await client.patch(
            f"/api/v1/orders/{order_id}/status",
            json={"status": "rejected"},
            headers=_auth(kot_token),
        )
        assert response.status_code == 200
        order = await Order.find_one(Order.order_id == order_id)
        assert order is not None and order.status == "rejected"

    @pytest.mark.asyncio
    async def test_invalid_status_value_rejected(self, client: AsyncClient) -> None:
        store = await _make_store("resto-badstatus", "restaurant")
        kot_token = await _make_staff("kot_bad", "kot", store)
        order_id = await self._place_dine_in_order(client, str(store.id))

        response = await client.patch(
            f"/api/v1/orders/{order_id}/status",
            json={"status": "teleported"},
            headers=_auth(kot_token),
        )
        assert response.status_code == 422

    @pytest.mark.asyncio
    async def test_unauthenticated_status_update_rejected(
        self, client: AsyncClient
    ) -> None:
        store = await _make_store("resto-noauth", "restaurant")
        order_id = await self._place_dine_in_order(client, str(store.id))

        response = await client.patch(
            f"/api/v1/orders/{order_id}/status",
            json={"status": "preparing"},
        )
        assert response.status_code == 401


class TestStoreScopedOrderReads:
    async def _place_takeaway_order(self, client: AsyncClient, store_oid: str) -> str:
        response = await client.post(
            "/api/v1/orders/create",
            json=_order_payload(store_oid, {"method": "takeaway"}),
        )
        assert response.status_code == 200
        return response.json()["order_id"]

    @pytest.mark.asyncio
    async def test_kot_can_read_today_orders_for_own_store(
        self, client: AsyncClient
    ) -> None:
        store = await _make_store("resto-read-kot", "restaurant")
        kot_token = await _make_staff("kot_reader", "kot", store)
        order_id = await self._place_takeaway_order(client, str(store.id))

        response = await client.get(
            f"/api/v1/orders/store/{store.id}/today",
            headers=_auth(kot_token),
        )
        assert response.status_code == 200
        assert [o["order_id"] for o in response.json()] == [order_id]

    @pytest.mark.asyncio
    async def test_captain_can_read_order_list_for_own_store(
        self, client: AsyncClient
    ) -> None:
        store = await _make_store("resto-read-cap", "restaurant")
        captain_token = await _make_staff("cap_reader", "captain", store)
        await self._place_takeaway_order(client, str(store.id))

        response = await client.get(
            f"/api/v1/orders/store/{store.id}",
            headers=_auth(captain_token),
        )
        assert response.status_code == 200
        assert response.json()["total"] == 1

    @pytest.mark.asyncio
    async def test_kot_cannot_read_other_store_today_orders(
        self, client: AsyncClient
    ) -> None:
        store_a = await _make_store("resto-read-a", "restaurant")
        store_b = await _make_store("resto-read-b", "restaurant")
        kot_b_token = await _make_staff("kot_read_b", "kot", store_b)
        await self._place_takeaway_order(client, str(store_a.id))

        response = await client.get(
            f"/api/v1/orders/store/{store_a.id}/today",
            headers=_auth(kot_b_token),
        )
        assert response.status_code == 403
