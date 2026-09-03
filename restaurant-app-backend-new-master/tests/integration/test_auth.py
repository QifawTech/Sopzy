import pytest
from httpx import AsyncClient

TEST_USER = {
    "email": "testuser@example.com",
    "username": "testuser",
    "password": "securepassword123",
}


class TestRegister:
    @pytest.mark.asyncio
    async def test_register_new_user(self, client: AsyncClient) -> None:
        response = await client.post("/api/v1/auth/register", json=TEST_USER)
        assert response.status_code == 201
        data = response.json()
        assert data["email"] == TEST_USER["email"]
        assert data["username"] == TEST_USER["username"]
        assert data["is_active"] is True

    @pytest.mark.asyncio
    async def test_register_duplicate_email(self, client: AsyncClient) -> None:
        await client.post("/api/v1/auth/register", json=TEST_USER)
        second = {
            "email": TEST_USER["email"],
            "username": "different",
            "password": "securepassword123",
        }
        response = await client.post("/api/v1/auth/register", json=second)
        assert response.status_code == 400
        assert "Email already registered" in response.json()["detail"]

    @pytest.mark.asyncio
    async def test_register_duplicate_username(self, client: AsyncClient) -> None:
        await client.post("/api/v1/auth/register", json=TEST_USER)
        second = {
            "email": "other@example.com",
            "username": TEST_USER["username"],
            "password": "securepassword123",
        }
        response = await client.post("/api/v1/auth/register", json=second)
        assert response.status_code == 400
        assert "Username already taken" in response.json()["detail"]


class TestLogin:
    @pytest.mark.asyncio
    async def test_login_success(self, client: AsyncClient) -> None:
        await client.post("/api/v1/auth/register", json=TEST_USER)
        login_data = {
            "username": TEST_USER["username"],
            "password": TEST_USER["password"],
        }
        response = await client.post("/api/v1/auth/login", json=login_data)
        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data
        assert "refresh_token" in data
        assert data["token_type"] == "bearer"
        assert data["user"]["username"] == TEST_USER["username"]

    @pytest.mark.asyncio
    async def test_login_wrong_password(self, client: AsyncClient) -> None:
        await client.post("/api/v1/auth/register", json=TEST_USER)
        login_data = {
            "username": TEST_USER["username"],
            "password": "wrongpassword",
        }
        response = await client.post("/api/v1/auth/login", json=login_data)
        assert response.status_code == 401

    @pytest.mark.asyncio
    async def test_login_nonexistent_user(self, client: AsyncClient) -> None:
        login_data = {"username": "ghost", "password": "nope12345678"}
        response = await client.post("/api/v1/auth/login", json=login_data)
        assert response.status_code == 401


class TestAuthFlow:
    @pytest.mark.asyncio
    async def test_full_auth_flow(self, client: AsyncClient) -> None:
        await client.post("/api/v1/auth/register", json=TEST_USER)

        login_resp = await client.post(
            "/api/v1/auth/login",
            json={
                "username": TEST_USER["username"],
                "password": TEST_USER["password"],
            },
        )
        tokens = login_resp.json()
        access_token = tokens["access_token"]
        refresh_token = tokens["refresh_token"]

        me_resp = await client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        assert me_resp.status_code == 200
        assert me_resp.json()["username"] == TEST_USER["username"]

        refresh_resp = await client.post(
            "/api/v1/auth/refresh",
            json={"refresh_token": refresh_token},
        )
        assert refresh_resp.status_code == 200
        new_tokens = refresh_resp.json()
        assert "access_token" in new_tokens
        assert new_tokens["refresh_token"] != refresh_token

        logout_resp = await client.post(
            "/api/v1/auth/logout",
            headers={"Authorization": f"Bearer {new_tokens['access_token']}"},
        )
        assert logout_resp.status_code == 200

    @pytest.mark.asyncio
    async def test_me_without_token(self, client: AsyncClient) -> None:
        response = await client.get("/api/v1/auth/me")
        assert response.status_code == 403

    @pytest.mark.asyncio
    async def test_refresh_invalid_token(self, client: AsyncClient) -> None:
        response = await client.post(
            "/api/v1/auth/refresh",
            json={"refresh_token": "invalid-token"},
        )
        assert response.status_code == 401
