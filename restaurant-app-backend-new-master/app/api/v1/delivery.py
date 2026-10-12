from fastapi import APIRouter, Depends

from app.api.dependencies import get_current_super_admin, require_roles
from app.models.database import DeliveryPartner, Order, User
from app.models.schemas import (
    CompleteDeliveryRequest,
    DeliveryPartnerSelfUpdate,
    DeliveryPaySettings,
    PartnerLocationUpdate,
)
from app.services.order_service import (
    accept_delivery_request,
    complete_delivery,
    get_delivery_pay,
    reject_delivery_request,
    save_delivery_pay,
    update_partner_location,
)

router = APIRouter()


async def _get_my_partner(current_user: User) -> DeliveryPartner:
    from fastapi import HTTPException

    partner = await DeliveryPartner.find_one(
        DeliveryPartner.user_id == current_user.id
    )
    if partner is None:
        raise HTTPException(status_code=404, detail="Delivery profile not found")
    return partner


@router.get("/delivery/orders", response_model=list[Order])
async def my_deliveries(
    current_user: User = Depends(require_roles("delivery_partner")),
) -> list[Order]:
    partner = await _get_my_partner(current_user)
    return (
        await Order.find(Order.delivery_partner_id == partner.id)
        .sort("-created_at")
        .limit(100)
        .to_list()
    )


@router.get("/delivery/partners", response_model=list[dict])
async def approved_partners(
    _current_user: User = Depends(require_roles("store_admin", "captain")),
) -> list[dict]:
    """Approved riders for the captain's Assign dropdown (pilot: all stores)."""
    partners = await DeliveryPartner.find(
        DeliveryPartner.is_approved == True  # noqa: E712
    ).to_list()
    return [
        {
            "id": str(p.id),
            "name": p.name,
            "phone": p.phone,
            "vehicle": p.vehicle_name or p.vehicle_type,
            "is_available": p.is_available,
        }
        for p in partners
    ]


@router.post("/delivery/location", response_model=dict)
async def share_location(
    payload: PartnerLocationUpdate,
    current_user: User = Depends(require_roles("delivery_partner")),
) -> dict:
    partner = await update_partner_location(current_user, payload)
    return {
        "message": "Location updated",
        "is_available": partner.is_available,
        "last_lat": partner.last_lat,
        "last_lng": partner.last_lng,
    }


@router.post("/delivery/orders/{order_id}/complete", response_model=Order)
async def complete_order(
    order_id: str,
    payload: CompleteDeliveryRequest,
    current_user: User = Depends(require_roles("delivery_partner")),
) -> Order:
    return await complete_delivery(order_id, payload, current_user)


@router.post("/delivery/orders/{order_id}/accept", response_model=Order)
async def accept_order(
    order_id: str,
    current_user: User = Depends(require_roles("delivery_partner")),
) -> Order:
    return await accept_delivery_request(order_id, current_user)


@router.post("/delivery/orders/{order_id}/reject", response_model=dict)
async def reject_order(
    order_id: str,
    current_user: User = Depends(require_roles("delivery_partner")),
) -> dict:
    await reject_delivery_request(order_id, current_user)
    return {"message": "Passed to next rider"}


@router.patch("/delivery/me")
async def update_my_delivery_profile(
    data: DeliveryPartnerSelfUpdate,
    current_user: User = Depends(require_roles("delivery_partner")),
) -> dict:
    partner = await _get_my_partner(current_user)
    if data.name is not None:
        partner.name = data.name
    if data.phone is not None:
        partner.phone = data.phone
    if data.vehicle_type is not None:
        partner.vehicle_type = data.vehicle_type
    if data.vehicle_name is not None:
        partner.vehicle_name = data.vehicle_name
    if data.profile_image is not None:
        partner.profile_image = data.profile_image or None
    from datetime import UTC, datetime

    partner.updated_at = datetime.now(UTC)
    await partner.save()
    return {"message": "Profile updated"}


@router.get("/admin/settings/delivery-pay", response_model=DeliveryPaySettings)
async def get_delivery_pay_settings(
    _current_user: User = Depends(get_current_super_admin),
) -> DeliveryPaySettings:
    pay = await get_delivery_pay()
    return DeliveryPaySettings(**pay)


@router.patch("/admin/settings/delivery-pay", response_model=DeliveryPaySettings)
async def update_delivery_pay_settings(
    data: DeliveryPaySettings,
    _current_user: User = Depends(get_current_super_admin),
) -> DeliveryPaySettings:
    pay = await save_delivery_pay(data.base_pay, data.per_km_rate, data.free_km, data.commission_percent, data.cust_base, data.cust_per_km, data.cust_free_km)
    return DeliveryPaySettings(**pay)
