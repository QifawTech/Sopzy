import pytest
import pytest_asyncio
from beanie import PydanticObjectId
from httpx import AsyncClient

from app.core.config import get_settings
from app.core.security import create_access_token, get_password_hash
from app.models.database import Store, User


async def _make_store(store_id: str) -> Store:
    store = Store(
        name=f"Store {store_id}",
        store_id=store_id,
        email=f"{store_id}@store.com",
        address="1 Main St",
        phone="9000000000",
        gstin="GST111",
        type="restaurant",
        admin_username=f"{store_id}_admin",
        admin_password=get_password_hash("testpass12345"),
        status=True,
    )
    await store.insert()
    return store


def _token_for(user: User) -> str:
    settings = get_settings()
    return create_access_token(
        subject=str(user.id),
        secret=settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
        expires_minutes=settings.access_token_expire_minutes,
    )


async def _make_store_admin(username: str, store: Store) -> tuple[str, User]:
    user = User(
        email=f"{username}@admin.com",
        username=username,
        password_hash=get_password_hash("testpass12345"),
        is_active=True,
        is_store_admin=True,
        store=store.id,
    )
    await user.insert()
    return _token_for(user), user


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest_asyncio.fixture
async def store_admin(client: AsyncClient) -> tuple[str, str]:
    """Returns (token, store_oid) for a store admin of a fresh restaurant store."""
    store = await _make_store("store-a")
    token, _ = await _make_store_admin("admin_a", store)
    return token, str(store.id)


class TestCreateStaff:
    @pytest.mark.asyncio
    async def test_store_admin_creates_captain(
        self, client: AsyncClient, store_admin: tuple[str, str]
    ) -> None:
        token, store_oid = store_admin
        response = await client.post(
            "/api/v1/store-admin/staff",
            json={
                "username": "captain_1",
                "password": "captainpass1",
                "role": "captain",
            },
            headers=_auth(token),
        )
        assert response.status_code == 201
        body = response.json()
        assert (body["username"], body["role"], body["is_active"], body["store"]) == (
            "captain_1",
            "captain",
            True,
            store_oid,
        )

    @pytest.mark.asyncio
    async def test_created_staff_persisted_with_synthetic_email_and_no_admin_flags(
        self, client: AsyncClient, store_admin: tuple[str, str]
    ) -> None:
        token, _ = store_admin
        await client.post(
            "/api/v1/store-admin/staff",
            json={"username": "kot_1", "password": "kotpass12345", "role": "kot"},
            headers=_auth(token),
        )
        user = await User.find_one(User.username == "kot_1")
        assert user is not None
        assert (
            user.email,
            user.role,
            user.is_store_admin,
            user.is_super_admin,
        ) == ("kot_1@staff.internal", "kot", False, False)

    @pytest.mark.asyncio
    async def test_rejects_privileged_role(
        self, client: AsyncClient, store_admin: tuple[str, str]
    ) -> None:
        token, _ = store_admin
        response = await client.post(
            "/api/v1/store-admin/staff",
            json={
                "username": "sneaky",
                "password": "sneakypass1",
                "role": "store_admin",
            },
            headers=_auth(token),
        )
        assert response.status_code == 422

    @pytest.mark.asyncio
    async def test_rejects_duplicate_username(
        self, client: AsyncClient, store_admin: tuple[str, str]
    ) -> None:
        token, _ = store_admin
        payload = {
            "username": "dupe_user",
            "password": "dupepass12345",
            "role": "captain",
        }
        await client.post(
            "/api/v1/store-admin/staff", json=payload, headers=_auth(token)
        )
        response = await client.post(
            "/api/v1/store-admin/staff", json=payload, headers=_auth(token)
        )
        assert response.status_code == 400
        assert "already taken" in response.json()["detail"]

    @pytest.mark.asyncio
    async def test_store_admin_cannot_target_another_store(
        self, client: AsyncClient, store_admin: tuple[str, str]
    ) -> None:
        token, _ = store_admin
        other = await _make_store("store-b")
        response = await client.post(
            "/api/v1/store-admin/staff",
            json={
                "username": "cross_captain",
                "password": "crosspass123",
                "role": "captain",
                "store_id": str(other.id),
            },
            headers=_auth(token),
        )
        assert response.status_code == 403

    @pytest.mark.asyncio
    async def test_captain_cannot_create_staff(
        self, client: AsyncClient, store_admin: tuple[str, str]
    ) -> None:
        token, _ = store_admin
        create = await client.post(
            "/api/v1/store-admin/staff",
            json={"username": "cap_x", "password": "capxpass123", "role": "captain"},
            headers=_auth(token),
        )
        cap_user = await User.find_one(User.username == "cap_x")
        assert create.status_code == 201 and cap_user is not None
        cap_token = _token_for(cap_user)
        response = await client.post(
            "/api/v1/store-admin/staff",
            json={"username": "cap_y", "password": "capypass123", "role": "kot"},
            headers=_auth(cap_token),
        )
        assert response.status_code == 403


class TestSuperAdminScope:
    @pytest.mark.asyncio
    async def test_super_admin_requires_store_id(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        response = await client.post(
            "/api/v1/store-admin/staff",
            json={
                "username": "sa_captain",
                "password": "sapass12345",
                "role": "captain",
            },
            headers=_auth(super_admin_token),
        )
        assert response.status_code == 400
        assert "store_id is required" in response.json()["detail"]

    @pytest.mark.asyncio
    async def test_super_admin_creates_for_named_store(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        store = await _make_store("store-sa")
        response = await client.post(
            "/api/v1/store-admin/staff",
            json={
                "username": "sa_kot",
                "password": "sakotpass12",
                "role": "kot",
                "store_id": str(store.id),
            },
            headers=_auth(super_admin_token),
        )
        assert response.status_code == 201
        assert response.json()["store"] == str(store.id)


class TestListStaff:
    @pytest.mark.asyncio
    async def test_list_returns_only_own_store_staff(
        self, client: AsyncClient, store_admin: tuple[str, str]
    ) -> None:
        token, _ = store_admin
        for name, role in [("l_cap", "captain"), ("l_kot", "kot")]:
            await client.post(
                "/api/v1/store-admin/staff",
                json={"username": name, "password": "listpass123", "role": role},
                headers=_auth(token),
            )
        # a staff member on a different store must not appear
        other = await _make_store("store-c")
        other_token, _ = await _make_store_admin("admin_c", other)
        await client.post(
            "/api/v1/store-admin/staff",
            json={
                "username": "other_cap",
                "password": "otherpass12",
                "role": "captain",
            },
            headers=_auth(other_token),
        )

        response = await client.get("/api/v1/store-admin/staff", headers=_auth(token))
        assert response.status_code == 200
        usernames = sorted(u["username"] for u in response.json())
        assert usernames == ["l_cap", "l_kot"]


class TestUpdateAndDeleteStaff:
    @pytest.mark.asyncio
    async def test_deactivate_then_delete(
        self, client: AsyncClient, store_admin: tuple[str, str]
    ) -> None:
        token, _ = store_admin
        created = await client.post(
            "/api/v1/store-admin/staff",
            json={"username": "mgmt_cap", "password": "mgmtpass123", "role": "captain"},
            headers=_auth(token),
        )
        staff_id = created.json()["id"]

        deactivated = await client.patch(
            f"/api/v1/store-admin/staff/{staff_id}",
            json={"is_active": False},
            headers=_auth(token),
        )
        assert deactivated.status_code == 200
        assert deactivated.json()["is_active"] is False

        deleted = await client.delete(
            f"/api/v1/store-admin/staff/{staff_id}", headers=_auth(token)
        )
        assert deleted.status_code == 200
        assert await User.find_one(User.username == "mgmt_cap") is None

    @pytest.mark.asyncio
    async def test_cannot_manage_non_staff_user(
        self, client: AsyncClient, store_admin: tuple[str, str]
    ) -> None:
        token, store_oid = store_admin
        store = await Store.get(PydanticObjectId(store_oid))
        assert store is not None
        _, other_admin = await _make_store_admin("admin_target", store)
        response = await client.patch(
            f"/api/v1/store-admin/staff/{other_admin.id}",
            json={"is_active": False},
            headers=_auth(token),
        )
        assert response.status_code == 403

    @pytest.mark.asyncio
    async def test_cannot_delete_other_store_staff(
        self, client: AsyncClient, store_admin: tuple[str, str]
    ) -> None:
        token, _ = store_admin
        other = await _make_store("store-d")
        other_token, _ = await _make_store_admin("admin_d", other)
        created = await client.post(
            "/api/v1/store-admin/staff",
            json={
                "username": "victim_cap",
                "password": "victimpass1",
                "role": "captain",
            },
            headers=_auth(other_token),
        )
        victim_id = created.json()["id"]
        response = await client.delete(
            f"/api/v1/store-admin/staff/{victim_id}", headers=_auth(token)
        )
        assert response.status_code == 403
