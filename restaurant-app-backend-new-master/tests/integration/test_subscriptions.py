import pytest
from httpx import AsyncClient


def _store_payload(
    name: str = "Test Store",
    email: str = "test@store.com",
    plan_slug: str = "basic",
    billing_cycle: str = "monthly",
) -> dict:
    return {
        "name": name,
        "email": email,
        "address": "123 Main St",
        "phone": "1234567890",
        "gstin": "GST123",
        "type": "restaurant",
        "admin_username": f"admin_{name.lower().replace(' ', '_')}",
        "admin_password": "testpass12345",
        "subscription": {
            "plan_slug": plan_slug,
            "billing_cycle": billing_cycle,
        },
    }


class TestStoreSubscriptionCreation:
    @pytest.mark.asyncio
    async def test_store_creation_fails_without_plan(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        headers = {"Authorization": f"Bearer {super_admin_token}"}
        payload = _store_payload(name="No Plan Store", email="noplan@store.com")
        response = await client.post(
            "/api/v1/store",
            json=payload,
            headers=headers,
        )
        assert response.status_code == 400
        assert "not found" in response.json()["detail"]

    @pytest.mark.asyncio
    async def test_basic_plan_creates_trial_subscription(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        headers = {"Authorization": f"Bearer {super_admin_token}"}
        await client.post("/api/v1/admin/plans/seed", headers=headers)

        payload = _store_payload(
            name="Basic Store",
            email="basic@store.com",
            plan_slug="basic",
        )
        response = await client.post("/api/v1/store", json=payload, headers=headers)
        assert response.status_code == 200
        store_id = response.json()["id"]

        sub_response = await client.get(
            f"/api/v1/store/{store_id}/subscription",
            headers=headers,
        )
        assert sub_response.status_code == 200
        sub = sub_response.json()
        assert sub["subscribed"] is True
        assert sub["plan_slug"] == "basic"
        assert sub["status"] == "trial"
        assert sub["started_at"] is not None
        assert sub["expires_at"] is not None

    @pytest.mark.asyncio
    async def test_pro_plan_creates_active_subscription(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        headers = {"Authorization": f"Bearer {super_admin_token}"}
        await client.post("/api/v1/admin/plans/seed", headers=headers)

        payload = _store_payload(
            name="Pro Store",
            email="pro@store.com",
            plan_slug="pro",
            billing_cycle="monthly",
        )
        response = await client.post("/api/v1/store", json=payload, headers=headers)
        assert response.status_code == 200
        store_id = response.json()["id"]

        sub_response = await client.get(
            f"/api/v1/store/{store_id}/subscription",
            headers=headers,
        )
        assert sub_response.status_code == 200
        sub = sub_response.json()
        assert sub["subscribed"] is True
        assert sub["plan_slug"] == "pro"
        assert sub["status"] == "active"
        assert sub["billing_cycle"] == "monthly"

    @pytest.mark.asyncio
    async def test_annual_billing_cycle(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        headers = {"Authorization": f"Bearer {super_admin_token}"}
        await client.post("/api/v1/admin/plans/seed", headers=headers)

        payload = _store_payload(
            name="Annual Store",
            email="annual@store.com",
            plan_slug="pro",
            billing_cycle="annually",
        )
        response = await client.post("/api/v1/store", json=payload, headers=headers)
        assert response.status_code == 200
        store_id = response.json()["id"]

        sub_response = await client.get(
            f"/api/v1/store/{store_id}/subscription",
            headers=headers,
        )
        sub = sub_response.json()
        assert sub["billing_cycle"] == "annually"

    @pytest.mark.asyncio
    async def test_no_subscription_returns_not_subscribed(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        headers = {"Authorization": f"Bearer {super_admin_token}"}
        response = await client.get(
            "/api/v1/store/000000000000000000000000/subscription",
            headers=headers,
        )
        assert response.status_code == 200
        assert response.json()["subscribed"] is False


class TestStoreSubscriptionAuth:
    @pytest.mark.asyncio
    async def test_subscription_requires_auth(self, client: AsyncClient) -> None:
        response = await client.get(
            "/api/v1/store/000000000000000000000000/subscription"
        )
        assert response.status_code in (401, 403)
