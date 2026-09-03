import pytest
from httpx import AsyncClient


class TestPublicPlans:
    @pytest.mark.asyncio
    async def test_list_plans_empty(self, client: AsyncClient) -> None:
        response = await client.get("/api/v1/plans")
        assert response.status_code == 200
        assert response.json() == []

    @pytest.mark.asyncio
    async def test_list_plans_returns_only_active(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        headers = {"Authorization": f"Bearer {super_admin_token}"}
        await client.post(
            "/api/v1/admin/plans",
            json={"name": "Free", "slug": "free", "is_active": True},
            headers=headers,
        )
        await client.post(
            "/api/v1/admin/plans",
            json={"name": "Hidden", "slug": "hidden", "is_active": False},
            headers=headers,
        )
        response = await client.get("/api/v1/plans")
        assert response.status_code == 200
        plans = response.json()
        assert len(plans) == 1
        assert plans[0]["slug"] == "free"

    @pytest.mark.asyncio
    async def test_list_plans_no_auth_required(self, client: AsyncClient) -> None:
        response = await client.get("/api/v1/plans")
        assert response.status_code == 200


class TestAdminPlans:
    @pytest.mark.asyncio
    async def test_create_plan(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        headers = {"Authorization": f"Bearer {super_admin_token}"}
        response = await client.post(
            "/api/v1/admin/plans",
            json={
                "name": "Pro",
                "slug": "pro",
                "monthly_price": 999,
                "annual_price": 9999,
                "display_order": 1,
                "highlighted": True,
                "features_display": ["Unlimited items"],
            },
            headers=headers,
        )
        assert response.status_code == 200
        data = response.json()
        assert "id" in data
        assert data["message"] == "Subscription plan created successfully"

    @pytest.mark.asyncio
    async def test_create_plan_duplicate_slug(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        headers = {"Authorization": f"Bearer {super_admin_token}"}
        await client.post(
            "/api/v1/admin/plans",
            json={"name": "Free", "slug": "free"},
            headers=headers,
        )
        response = await client.post(
            "/api/v1/admin/plans",
            json={"name": "Free 2", "slug": "free"},
            headers=headers,
        )
        assert response.status_code == 400
        assert "already exists" in response.json()["detail"]

    @pytest.mark.asyncio
    async def test_create_plan_invalid_slug(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        headers = {"Authorization": f"Bearer {super_admin_token}"}
        response = await client.post(
            "/api/v1/admin/plans",
            json={"name": "Bad Slug", "slug": "Has Spaces!"},
            headers=headers,
        )
        assert response.status_code == 422

    @pytest.mark.asyncio
    async def test_list_admin_plans_requires_auth(self, client: AsyncClient) -> None:
        response = await client.get("/api/v1/admin/plans")
        assert response.status_code == 401

    @pytest.mark.asyncio
    async def test_list_admin_plans_paginated(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        headers = {"Authorization": f"Bearer {super_admin_token}"}
        for i in range(3):
            await client.post(
                "/api/v1/admin/plans",
                json={
                    "name": f"Plan {i}",
                    "slug": f"plan-{i}",
                    "display_order": i,
                },
                headers=headers,
            )
        response = await client.get(
            "/api/v1/admin/plans",
            params={"page": 1, "limit": 2},
            headers=headers,
        )
        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 3
        assert len(data["items"]) == 2
        assert data["page"] == 1

    @pytest.mark.asyncio
    async def test_get_admin_plan_by_id(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        headers = {"Authorization": f"Bearer {super_admin_token}"}
        create_resp = await client.post(
            "/api/v1/admin/plans",
            json={"name": "Free", "slug": "free", "monthly_price": 0},
            headers=headers,
        )
        plan_id = create_resp.json()["id"]
        response = await client.get(
            f"/api/v1/admin/plans/{plan_id}",
            headers=headers,
        )
        assert response.status_code == 200
        assert response.json()["name"] == "Free"
        assert response.json()["slug"] == "free"

    @pytest.mark.asyncio
    async def test_patch_plan(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        headers = {"Authorization": f"Bearer {super_admin_token}"}
        create_resp = await client.post(
            "/api/v1/admin/plans",
            json={"name": "Free", "slug": "free", "monthly_price": 0},
            headers=headers,
        )
        plan_id = create_resp.json()["id"]
        response = await client.patch(
            f"/api/v1/admin/plans/{plan_id}",
            json={"monthly_price": 499, "name": "Starter"},
            headers=headers,
        )
        assert response.status_code == 200
        assert "monthly_price" in response.json()["updated_fields"]
        assert "name" in response.json()["updated_fields"]

    @pytest.mark.asyncio
    async def test_patch_plan_set_limit_to_unlimited(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        headers = {"Authorization": f"Bearer {super_admin_token}"}
        create_resp = await client.post(
            "/api/v1/admin/plans",
            json={"name": "Limited", "slug": "limited", "max_menu_items": 20},
            headers=headers,
        )
        plan_id = create_resp.json()["id"]
        response = await client.patch(
            f"/api/v1/admin/plans/{plan_id}",
            json={"max_menu_items": None},
            headers=headers,
        )
        assert response.status_code == 200
        get_resp = await client.get(
            f"/api/v1/admin/plans/{plan_id}",
            headers=headers,
        )
        assert get_resp.json()["max_menu_items"] is None

    @pytest.mark.asyncio
    async def test_delete_plan(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        headers = {"Authorization": f"Bearer {super_admin_token}"}
        create_resp = await client.post(
            "/api/v1/admin/plans",
            json={"name": "Temp", "slug": "temp"},
            headers=headers,
        )
        plan_id = create_resp.json()["id"]
        response = await client.delete(
            f"/api/v1/admin/plans/{plan_id}",
            headers=headers,
        )
        assert response.status_code == 200
        get_resp = await client.get(
            f"/api/v1/admin/plans/{plan_id}",
            headers=headers,
        )
        assert get_resp.status_code == 404

    @pytest.mark.asyncio
    async def test_seed_plans(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        headers = {"Authorization": f"Bearer {super_admin_token}"}
        response = await client.post(
            "/api/v1/admin/plans/seed",
            headers=headers,
        )
        assert response.status_code == 200
        assert response.json()["count"] == 3

    @pytest.mark.asyncio
    async def test_seed_plans_idempotent(
        self, client: AsyncClient, super_admin_token: str
    ) -> None:
        headers = {"Authorization": f"Bearer {super_admin_token}"}
        await client.post("/api/v1/admin/plans/seed", headers=headers)
        response = await client.post("/api/v1/admin/plans/seed", headers=headers)
        assert response.status_code == 200
        assert response.json()["count"] == 3
