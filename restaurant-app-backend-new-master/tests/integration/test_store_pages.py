from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from httpx import AsyncClient

from app.core.config import get_settings
from app.core.security import create_access_token, get_password_hash
from app.models.database import Store, User


@pytest_asyncio.fixture
async def store_with_admin(client: AsyncClient) -> AsyncIterator[dict[str, str]]:
    settings = get_settings()
    store = Store(
        name="Pages Store",
        store_id="pages-store",
        email="pages@store.com",
        address="1 Main St",
        phone="9000000000",
        gstin="GST111",
        type="restaurant",
        admin_username="pages_admin",
        admin_password=get_password_hash("testpass12345"),
        status=True,
    )
    await store.insert()

    admin = User(
        email="pages_admin@store.com",
        username="pages_admin",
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
    yield {
        "store_oid": str(store.id),
        "store_slug": store.store_id,
        "token": token,
    }


@pytest_asyncio.fixture
async def other_store_admin_token(client: AsyncClient) -> str:
    settings = get_settings()
    other_store = Store(
        name="Other Store",
        store_id="other-store",
        email="other@store.com",
        address="2 Side St",
        phone="9111111111",
        gstin="GST222",
        type="restaurant",
        admin_username="other_admin",
        admin_password=get_password_hash("testpass12345"),
        status=True,
    )
    await other_store.insert()

    other_admin = User(
        email="other_admin@store.com",
        username="other_admin",
        password_hash=get_password_hash("testpass12345"),
        is_active=True,
        is_store_admin=True,
        store=other_store.id,
    )
    await other_admin.insert()

    return create_access_token(
        subject=str(other_admin.id),
        secret=settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
        expires_minutes=settings.access_token_expire_minutes,
    )


def _page_payload(
    title: str = "About Us",
    slug: str | None = None,
    content: str = "<p>Hello world</p>",
    status: bool = True,
) -> dict[str, object]:
    payload: dict[str, object] = {
        "title": title,
        "content": content,
        "status": status,
    }
    if slug is not None:
        payload["slug"] = slug
    return payload


class TestCreateStorePage:
    @pytest.mark.asyncio
    async def test_create_with_auto_slug(
        self, client: AsyncClient, store_with_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {store_with_admin['token']}"}
        response = await client.post(
            f"/api/v1/store-pages/store/{store_with_admin['store_oid']}",
            json=_page_payload(title="About Us"),
            headers=headers,
        )
        assert response.status_code == 200
        page_id = response.json()["id"]

        get_resp = await client.get(
            f"/api/v1/store-pages/store/{store_with_admin['store_slug']}/page/about-us"
        )
        assert get_resp.status_code == 200
        assert get_resp.json()["slug"] == "about-us"
        assert get_resp.json()["_id"] == page_id

    @pytest.mark.asyncio
    async def test_create_sanitizes_content(
        self, client: AsyncClient, store_with_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {store_with_admin['token']}"}
        response = await client.post(
            f"/api/v1/store-pages/store/{store_with_admin['store_oid']}",
            json=_page_payload(
                title="Refund",
                content='<p>ok</p><script>alert(1)</script><p onclick="x()">click</p>',
            ),
            headers=headers,
        )
        assert response.status_code == 200
        get_resp = await client.get(
            f"/api/v1/store-pages/store/{store_with_admin['store_slug']}/page/refund"
        )
        body = get_resp.json()["content"]
        assert "<script" not in body
        assert "onclick" not in body
        assert "alert(1)" not in body

    @pytest.mark.asyncio
    async def test_create_rejects_reserved_slug(
        self, client: AsyncClient, store_with_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {store_with_admin['token']}"}
        response = await client.post(
            f"/api/v1/store-pages/store/{store_with_admin['store_oid']}",
            json=_page_payload(title="Cart Override", slug="cart"),
            headers=headers,
        )
        assert response.status_code == 400
        assert "reserved" in response.json()["detail"]

    @pytest.mark.asyncio
    async def test_create_rejects_duplicate_slug_per_store(
        self, client: AsyncClient, store_with_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {store_with_admin['token']}"}
        first = await client.post(
            f"/api/v1/store-pages/store/{store_with_admin['store_oid']}",
            json=_page_payload(title="FAQ"),
            headers=headers,
        )
        assert first.status_code == 200
        second = await client.post(
            f"/api/v1/store-pages/store/{store_with_admin['store_oid']}",
            json=_page_payload(title="FAQ"),
            headers=headers,
        )
        assert second.status_code == 400
        assert "already exists" in second.json()["detail"]

    @pytest.mark.asyncio
    async def test_create_rejects_invalid_slug_pattern(
        self, client: AsyncClient, store_with_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {store_with_admin['token']}"}
        response = await client.post(
            f"/api/v1/store-pages/store/{store_with_admin['store_oid']}",
            json=_page_payload(title="Bad", slug="Has Spaces!"),
            headers=headers,
        )
        assert response.status_code == 422

    @pytest.mark.asyncio
    async def test_create_requires_auth(
        self, client: AsyncClient, store_with_admin: dict[str, str]
    ) -> None:
        response = await client.post(
            f"/api/v1/store-pages/store/{store_with_admin['store_oid']}",
            json=_page_payload(),
        )
        assert response.status_code in (401, 403)

    @pytest.mark.asyncio
    async def test_create_blocked_for_other_store_admin(
        self,
        client: AsyncClient,
        store_with_admin: dict[str, str],
        other_store_admin_token: str,
    ) -> None:
        headers = {"Authorization": f"Bearer {other_store_admin_token}"}
        response = await client.post(
            f"/api/v1/store-pages/store/{store_with_admin['store_oid']}",
            json=_page_payload(title="Sneaky"),
            headers=headers,
        )
        assert response.status_code == 403


class TestListStorePages:
    @pytest.mark.asyncio
    async def test_admin_list_paginated(
        self, client: AsyncClient, store_with_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {store_with_admin['token']}"}
        for i in range(3):
            await client.post(
                f"/api/v1/store-pages/store/{store_with_admin['store_oid']}",
                json=_page_payload(title=f"Page {i}"),
                headers=headers,
            )
        response = await client.get(
            f"/api/v1/store-pages/store/{store_with_admin['store_oid']}/admin",
            params={"page": 1, "limit": 2},
            headers=headers,
        )
        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 3
        assert len(data["items"]) == 2

    @pytest.mark.asyncio
    async def test_public_list_excludes_drafts(
        self, client: AsyncClient, store_with_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {store_with_admin['token']}"}
        await client.post(
            f"/api/v1/store-pages/store/{store_with_admin['store_oid']}",
            json=_page_payload(title="Published", status=True),
            headers=headers,
        )
        await client.post(
            f"/api/v1/store-pages/store/{store_with_admin['store_oid']}",
            json=_page_payload(title="Draft", status=False),
            headers=headers,
        )
        response = await client.get(
            f"/api/v1/store-pages/store/{store_with_admin['store_slug']}/public"
        )
        assert response.status_code == 200
        slugs = [p["slug"] for p in response.json()]
        assert slugs == ["published"]

    @pytest.mark.asyncio
    async def test_public_get_by_slug_returns_404_for_draft(
        self, client: AsyncClient, store_with_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {store_with_admin['token']}"}
        await client.post(
            f"/api/v1/store-pages/store/{store_with_admin['store_oid']}",
            json=_page_payload(title="Hidden", status=False),
            headers=headers,
        )
        response = await client.get(
            f"/api/v1/store-pages/store/{store_with_admin['store_slug']}/page/hidden"
        )
        assert response.status_code == 404


class TestPatchStorePage:
    @pytest.mark.asyncio
    async def test_patch_updates_status(
        self, client: AsyncClient, store_with_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {store_with_admin['token']}"}
        create_resp = await client.post(
            f"/api/v1/store-pages/store/{store_with_admin['store_oid']}",
            json=_page_payload(title="Toggle", status=False),
            headers=headers,
        )
        page_id = create_resp.json()["id"]
        response = await client.patch(
            f"/api/v1/store-pages/{page_id}",
            json={"status": True},
            headers=headers,
        )
        assert response.status_code == 200
        assert response.json()["updated_fields"] == ["status"]

    @pytest.mark.asyncio
    async def test_patch_blocked_for_other_store_admin(
        self,
        client: AsyncClient,
        store_with_admin: dict[str, str],
        other_store_admin_token: str,
    ) -> None:
        headers = {"Authorization": f"Bearer {store_with_admin['token']}"}
        create_resp = await client.post(
            f"/api/v1/store-pages/store/{store_with_admin['store_oid']}",
            json=_page_payload(title="Locked"),
            headers=headers,
        )
        page_id = create_resp.json()["id"]
        other_headers = {"Authorization": f"Bearer {other_store_admin_token}"}
        response = await client.patch(
            f"/api/v1/store-pages/{page_id}",
            json={"title": "Stolen"},
            headers=other_headers,
        )
        assert response.status_code == 403


class TestDeleteStorePage:
    @pytest.mark.asyncio
    async def test_delete_removes_page(
        self, client: AsyncClient, store_with_admin: dict[str, str]
    ) -> None:
        headers = {"Authorization": f"Bearer {store_with_admin['token']}"}
        create_resp = await client.post(
            f"/api/v1/store-pages/store/{store_with_admin['store_oid']}",
            json=_page_payload(title="Goodbye"),
            headers=headers,
        )
        page_id = create_resp.json()["id"]
        response = await client.delete(
            f"/api/v1/store-pages/{page_id}", headers=headers
        )
        assert response.status_code == 200

        get_resp = await client.get(
            f"/api/v1/store-pages/store/{store_with_admin['store_slug']}/page/goodbye"
        )
        assert get_resp.status_code == 404
