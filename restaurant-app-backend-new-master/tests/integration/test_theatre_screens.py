from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from httpx import AsyncClient

from app.core.config import get_settings
from app.core.security import create_access_token, get_password_hash
from app.models.database import Store, User


async def _store_with_admin(store_id: str, store_type: str) -> tuple[Store, str]:
    settings = get_settings()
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
    admin = User(
        email=f"{store_id}_admin@store.com",
        username=f"{store_id}_admin",
        password_hash=get_password_hash("testpass12345"),
        is_active=True,
        is_store_admin=True,
        store=store.id,
    )
    await admin.insert()
    token = create_access_token(
        subject=str(admin.id),
        secret=settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
        expires_minutes=settings.access_token_expire_minutes,
    )
    return store, token


@pytest_asyncio.fixture
async def theatre_admin(client: AsyncClient) -> AsyncIterator[dict[str, str]]:
    store, token = await _store_with_admin("theatre-screens", "theatre")
    yield {"store_oid": str(store.id), "token": token}


@pytest_asyncio.fixture
async def restaurant_admin(client: AsyncClient) -> AsyncIterator[dict[str, str]]:
    store, token = await _store_with_admin("resto-screens", "restaurant")
    yield {"store_oid": str(store.id), "token": token}


@pytest_asyncio.fixture
async def other_admin_token(client: AsyncClient) -> str:
    _, token = await _store_with_admin("other-screens", "theatre")
    return token


class TestCreateTheatreScreen:
    @pytest.mark.asyncio
    async def test_create_screen(
        self, client: AsyncClient, theatre_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {theatre_admin['token']}"}
        response = await client.post(
            f"/api/v1/theatre-screens/store/{theatre_admin['store_oid']}",
            json={"name": "Screen 1"},
            headers=headers,
        )
        assert response.status_code == 200

        public = await client.get(
            f"/api/v1/theatre-screens/store/{theatre_admin['store_oid']}/public"
        )
        assert [s["name"] for s in public.json()] == ["Screen 1"]

    @pytest.mark.asyncio
    async def test_create_trims_name(
        self, client: AsyncClient, theatre_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {theatre_admin['token']}"}
        await client.post(
            f"/api/v1/theatre-screens/store/{theatre_admin['store_oid']}",
            json={"name": "  Screen 1  "},
            headers=headers,
        )
        public = await client.get(
            f"/api/v1/theatre-screens/store/{theatre_admin['store_oid']}/public"
        )
        assert public.json()[0]["name"] == "Screen 1"

    @pytest.mark.asyncio
    async def test_create_rejects_non_theatre_store(
        self, client: AsyncClient, restaurant_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {restaurant_admin['token']}"}
        response = await client.post(
            f"/api/v1/theatre-screens/store/{restaurant_admin['store_oid']}",
            json={"name": "Screen 1"},
            headers=headers,
        )
        assert response.status_code == 400
        assert "theatre stores" in response.json()["detail"]

    @pytest.mark.asyncio
    async def test_create_rejects_duplicate_name(
        self, client: AsyncClient, theatre_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {theatre_admin['token']}"}
        first = await client.post(
            f"/api/v1/theatre-screens/store/{theatre_admin['store_oid']}",
            json={"name": "Screen 1"},
            headers=headers,
        )
        assert first.status_code == 200
        second = await client.post(
            f"/api/v1/theatre-screens/store/{theatre_admin['store_oid']}",
            json={"name": "Screen 1"},
            headers=headers,
        )
        assert second.status_code == 400
        assert "already exists" in second.json()["detail"]

    @pytest.mark.asyncio
    async def test_create_requires_auth(
        self, client: AsyncClient, theatre_admin: dict[str, str]
    ) -> None:
        response = await client.post(
            f"/api/v1/theatre-screens/store/{theatre_admin['store_oid']}",
            json={"name": "Screen 1"},
        )
        assert response.status_code in (401, 403)

    @pytest.mark.asyncio
    async def test_create_blocked_for_other_store_admin(
        self,
        client: AsyncClient,
        theatre_admin: dict[str, str],
        other_admin_token: str,
    ) -> None:
        headers = {"Authorization": f"Bearer {other_admin_token}"}
        response = await client.post(
            f"/api/v1/theatre-screens/store/{theatre_admin['store_oid']}",
            json={"name": "Sneaky"},
            headers=headers,
        )
        assert response.status_code == 403


class TestListTheatreScreens:
    @pytest.mark.asyncio
    async def test_public_list_excludes_inactive(
        self, client: AsyncClient, theatre_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {theatre_admin['token']}"}
        await client.post(
            f"/api/v1/theatre-screens/store/{theatre_admin['store_oid']}",
            json={"name": "Active", "status": True},
            headers=headers,
        )
        await client.post(
            f"/api/v1/theatre-screens/store/{theatre_admin['store_oid']}",
            json={"name": "Hidden", "status": False},
            headers=headers,
        )
        public = await client.get(
            f"/api/v1/theatre-screens/store/{theatre_admin['store_oid']}/public"
        )
        assert [s["name"] for s in public.json()] == ["Active"]

    @pytest.mark.asyncio
    async def test_admin_list_paginated(
        self, client: AsyncClient, theatre_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {theatre_admin['token']}"}
        for i in range(3):
            await client.post(
                f"/api/v1/theatre-screens/store/{theatre_admin['store_oid']}",
                json={"name": f"Screen {i}"},
                headers=headers,
            )
        response = await client.get(
            f"/api/v1/theatre-screens/store/{theatre_admin['store_oid']}/admin",
            params={"page": 1, "limit": 2},
            headers=headers,
        )
        data = response.json()
        assert (data["total"], len(data["items"])) == (3, 2)


class TestPatchTheatreScreen:
    @pytest.mark.asyncio
    async def test_patch_toggles_status(
        self, client: AsyncClient, theatre_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {theatre_admin['token']}"}
        create = await client.post(
            f"/api/v1/theatre-screens/store/{theatre_admin['store_oid']}",
            json={"name": "Screen 1"},
            headers=headers,
        )
        screen_id = create.json()["id"]
        response = await client.patch(
            f"/api/v1/theatre-screens/{screen_id}",
            json={"status": False},
            headers=headers,
        )
        assert response.status_code == 200
        assert response.json()["updated_fields"] == ["status"]


class TestDeleteTheatreScreen:
    @pytest.mark.asyncio
    async def test_delete_removes_screen(
        self, client: AsyncClient, theatre_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {theatre_admin['token']}"}
        create = await client.post(
            f"/api/v1/theatre-screens/store/{theatre_admin['store_oid']}",
            json={"name": "Screen 1"},
            headers=headers,
        )
        screen_id = create.json()["id"]
        response = await client.delete(
            f"/api/v1/theatre-screens/{screen_id}", headers=headers
        )
        assert response.status_code == 200

        public = await client.get(
            f"/api/v1/theatre-screens/store/{theatre_admin['store_oid']}/public"
        )
        assert public.json() == []
