from typing import Any

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile

from app.api.dependencies import (
    get_current_active_user,
    get_current_store_admin,
    get_current_super_admin,
)
from app.core.config import get_settings
from app.models.database import Franchise, Store, User
from app.models.schemas import (
    AdminPasswordReset,
    LocalFileImport,
    PaginatedResponse,
    PaymentConfigCreate,
    PaymentConfigUpdate,
    StoreCreate,
    StoreUpdate,
)
from app.services.store_service import (
    create_payment_config,
    create_store,
    delete_store,
    get_payment_config,
    get_store,
    get_store_credentials,
    get_stores,
    patch_store,
    reset_store_admin_password,
    update_payment_config,
    update_store,
)
from app.services.subscription_service import get_store_subscription
from app.utils.menu_import import import_menu_from_file, import_menu_from_local_path

router = APIRouter()


def _get_frontend_url(request: Request) -> str:
    # origin = request.headers.get("origin")
    # if origin:
    #     return origin
    settings = get_settings()
    return settings.frontend_app_url


@router.get("/stores")
async def list_stores(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    search: str | None = Query(None),
    _current_user: User = Depends(get_current_super_admin),
) -> PaginatedResponse[dict[str, Any]]:
    skip = (page - 1) * limit
    stores, total = await get_stores(limit=limit, skip=skip, search=search)
    franchises = await Franchise.find_all().to_list()
    franchise_names = {str(f.id): f.name for f in franchises}
    return PaginatedResponse(
        items=[
            {
                "_id": str(store.id),
                "name": store.name,
                "store_id": store.store_id,
                "logo": store.logo,
                "type": store.type,
                "phone": store.phone,
                "status": store.status,
                "fssai_number": store.fssai_number,
                "gst_reports_enabled": store.gst_reports_enabled,
                "settlements_enabled": store.settlements_enabled,
                "sopzy_orders_enabled": store.sopzy_orders_enabled,
                "pages_enabled": store.pages_enabled,
                "franchise_id": str(store.franchise_id) if store.franchise_id else None,
                "franchise_name": franchise_names.get(str(store.franchise_id))
                if store.franchise_id
                else None,
                "franchise_commission_type": store.franchise_commission_type,
                "franchise_commission_percent": store.franchise_commission_percent,
                "franchise_commission_slabs": [
                    s.model_dump() if hasattr(s, "model_dump") else s
                    for s in (store.franchise_commission_slabs or [])
                ],
            }
            for store in stores
        ],
        total=total,
        page=page,
        limit=limit,
    )


@router.get("/store/{store_id}")
async def get_store_public(store_id: str) -> dict[str, Any]:
    store = await get_store(store_id)
    from app.services.order_service import get_delivery_pay

    pay = await get_delivery_pay()
    return {
        "_id": str(store.id),
        "name": store.name,
        "store_id": store.store_id,
        "logo": store.logo,
        "type": store.type,
        "status": store.status,
        "delivery_fee_enabled": store.delivery_fee_enabled,
        "delivery_fee": store.delivery_fee,
        "lat": store.lat,
        "lng": store.lng,
        "cust_base": pay["cust_base"],
        "cust_per_km": pay["cust_per_km"],
        "cust_free_km": pay["cust_free_km"],
        "delivery_gst_percent": pay["delivery_gst_percent"],
        "pg_fee_percent": pay["pg_fee_percent"],
        "pg_fee_gst_percent": pay["gateway_gst_percent"],
        "gst_enabled": store.gst_enabled,
        "gst_percent": store.gst_percent,
        "gst_inclusive": store.gst_inclusive,
        "gst_exempt": store.gst_exempt,
        "allow_captain_print": store.allow_captain_print,
        "ask_before_print": store.ask_before_print,
        "allow_order_delete": store.allow_order_delete,
        "court_code": store.court_code,
        "auto_qr": store.auto_qr,
        "phonepe_mid": store.phonepe_mid,
        "food_court_id": str(store.food_court_id) if store.food_court_id else None,
        "revenue_percent": store.revenue_percent,
        "approval": store.approval,
        "gst_reports_enabled": store.gst_reports_enabled,
        "settlements_enabled": store.settlements_enabled,
        "sopzy_orders_enabled": store.sopzy_orders_enabled,
        "pages_enabled": store.pages_enabled,
    }


@router.get("/admin/store/{store_id}")
async def get_store_admin(
    store_id: str,
    _current_user: User = Depends(get_current_store_admin),
) -> Store:
    return await get_store(store_id)


@router.get("/super-admin/store/{store_id}")
async def get_store_super_admin(
    store_id: str,
    _current_user: User = Depends(get_current_super_admin),
) -> Store:
    return await get_store(store_id)


@router.get("/super-admin/store/{store_id}/credentials")
async def get_store_credentials_endpoint(
    store_id: str,
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, str]:
    return await get_store_credentials(store_id)


@router.post("/super-admin/store/{store_id}/reset-admin-password")
async def reset_store_admin_password_endpoint(
    store_id: str,
    payload: AdminPasswordReset,
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, str]:
    return await reset_store_admin_password(store_id, payload.new_password)


@router.post("/store/register")
async def register_store(
    item: StoreCreate,
    request: Request,
) -> dict[str, str]:
    frontend_url = _get_frontend_url(request)
    store, _admin_user, _subscription = await create_store(
        item,
        frontend_url,
        plan_slug=item.subscription.plan_slug,
        billing_cycle=item.subscription.billing_cycle,
        allow_franchise=False,
    )
    return {
        "id": str(store.id),
        "message": "Store and admin user created successfully",
    }


@router.post("/store")
async def add_new_store(
    item: StoreCreate,
    request: Request,
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, str]:
    frontend_url = _get_frontend_url(request)
    store, _admin_user, _subscription = await create_store(
        item,
        frontend_url,
        plan_slug=item.subscription.plan_slug,
        billing_cycle=item.subscription.billing_cycle,
    )
    return {
        "id": str(store.id),
        "message": "Store and admin user created successfully",
    }


@router.put("/store/{store_id}")
async def update_store_endpoint(
    store_id: str,
    item: Store,
    _current_user: User = Depends(get_current_store_admin),
) -> dict[str, str]:
    await update_store(store_id, item, allow_tax_ids=False)
    return {
        "message": "Store details updated successfully",
        "store_id": store_id,
    }


@router.put("/super-admin/store/{store_id}")
async def update_store_super_admin(
    store_id: str,
    item: Store,
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, str]:
    await update_store(store_id, item)
    return {
        "message": "Store details updated successfully",
        "store_id": store_id,
    }


@router.patch("/super-admin/store/{store_id}")
async def patch_store_super_admin(
    store_id: str,
    updates: StoreUpdate,
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, Any]:
    await patch_store(store_id, updates)
    update_data = updates.model_dump(exclude_unset=True, exclude_none=True)
    return {
        "message": "Store updated successfully",
        "store_id": store_id,
        "updated_fields": list(update_data.keys()),
    }


@router.delete("/super-admin/store/{store_id}")
async def delete_store_endpoint(
    store_id: str,
    _current_user: User = Depends(get_current_super_admin),
) -> dict[str, str]:
    return await delete_store(store_id)


@router.patch("/store/{store_id}")
async def patch_store_endpoint(
    store_id: str,
    updates: StoreUpdate,
    _current_user: User = Depends(get_current_store_admin),
) -> dict[str, Any]:
    await patch_store(store_id, updates, allow_tax_ids=False)
    update_data = updates.model_dump(exclude_unset=True, exclude_none=True)
    return {
        "message": "Store updated successfully",
        "store_id": store_id,
        "updated_fields": list(update_data.keys()),
    }


@router.get("/store/{store_id}/payment-config")
async def get_payment_config_endpoint(
    store_id: str,
    _current_user: User = Depends(get_current_store_admin),
) -> dict[str, Any]:
    config = await get_payment_config(store_id)
    if not config:
        return {"store_id": store_id, "configured": False}
    return {
        "store_id": store_id,
        "configured": True,
        "_id": str(config.id),
        "payment_gateway": config.payment_gateway,
        "phonepe_client_id": config.phonepe_client_id,
        "phonepe_client_secret": config.phonepe_client_secret,
        "phonepe_client_version": config.phonepe_client_version,
        "phonepe_env": config.phonepe_env,
        "phonepe_callback_username": config.phonepe_callback_username,
        "phonepe_callback_password": config.phonepe_callback_password,
    }


@router.post("/store/{store_id}/payment-config")
async def create_payment_config_endpoint(
    store_id: str,
    config: PaymentConfigCreate,
    _current_user: User = Depends(get_current_store_admin),
) -> dict[str, str]:
    await create_payment_config(store_id, config)
    return {
        "message": "Payment configuration created successfully",
        "store_id": store_id,
    }


@router.patch("/store/{store_id}/payment-config")
async def update_payment_config_endpoint(
    store_id: str,
    config: PaymentConfigUpdate,
    _current_user: User = Depends(get_current_store_admin),
) -> dict[str, str]:
    await update_payment_config(store_id, config)
    return {
        "message": "Payment configuration updated successfully",
        "store_id": store_id,
    }


@router.get("/store/{store_id}/subscription")
async def get_store_subscription_endpoint(
    store_id: str,
    _current_user: User = Depends(get_current_active_user),
) -> dict[str, Any]:
    subscription = await get_store_subscription(store_id)
    if not subscription:
        return {"store_id": store_id, "subscribed": False}
    return {
        "store_id": store_id,
        "subscribed": True,
        "_id": str(subscription.id),
        "plan": str(subscription.plan),
        "plan_slug": subscription.plan_slug,
        "billing_cycle": subscription.billing_cycle,
        "status": subscription.status,
        "started_at": subscription.started_at.isoformat()
        if subscription.started_at
        else None,
        "expires_at": subscription.expires_at.isoformat()
        if subscription.expires_at
        else None,
    }


def _require_menu_import_access(store: Store, user: User) -> None:
    if user.is_super_admin:
        return
    if not user.is_store_admin or user.store != store.id:
        raise HTTPException(status_code=403, detail="Store admin access required")


async def _get_store_or_404(store_id: str) -> Store:
    try:
        store = await Store.find_one(Store.id == PydanticObjectId(store_id))
    except Exception:
        store = None
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")
    return store


@router.post("/store/{store_id}/import-menu-file")
async def import_menu_uploaded_file(
    store_id: str,
    file: UploadFile = File(...),
    _current_user: User = Depends(get_current_active_user),
) -> dict[str, Any]:
    store = await _get_store_or_404(store_id)
    _require_menu_import_access(store, _current_user)

    result = await import_menu_from_file(store_id, file)
    return {
        "message": "Menu import completed",
        "store_id": store_id,
        "results": result,
    }


@router.post("/store/{store_id}/import-menu-local")
async def import_menu_local_file(
    store_id: str,
    file_data: LocalFileImport,
    _current_user: User = Depends(get_current_active_user),
) -> dict[str, Any]:
    store = await _get_store_or_404(store_id)
    _require_menu_import_access(store, _current_user)

    result = await import_menu_from_local_path(store_id, file_data.file_path)
    return {
        "message": "Menu import completed",
        "store_id": store_id,
        "results": result,
    }
