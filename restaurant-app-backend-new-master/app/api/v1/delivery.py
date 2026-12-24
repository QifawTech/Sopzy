from fastapi import APIRouter, Depends

from app.api.dependencies import get_current_super_admin, require_roles
from app.models.database import DeliveryPartner, DeliveryTrip, Order, Store, User
from app.models.schemas import (
    CompleteDeliveryRequest,
    DeliveryPartnerSelfUpdate,
    DeliveryPaySettings,
    PartnerLocationUpdate,
)
from app.services.media_service import cleanup_media_url
from app.services.order_service import (
    accept_delivery_request,
    complete_delivery,
    get_delivery_pay,
    reject_delivery_request,
    rider_pay_breakdown,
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


@router.get("/delivery/orders")
async def my_deliveries(
    current_user: User = Depends(require_roles("delivery_partner")),
) -> list[dict]:
    partner = await _get_my_partner(current_user)
    pay = await get_delivery_pay()
    orders = (
        await Order.find(
            Order.delivery_partner_id == partner.id,
            Order.group_id == None,  # noqa: E711
        )
        .sort("-created_at")
        .limit(100)
        .to_list()
    )
    result = []
    store_names: dict = {}
    for order in orders:
        data = order.model_dump(mode="json")
        if order.store not in store_names:
            store = await Store.get(order.store)
            store_names[order.store] = store.name if store is not None else "Store"
        data["store_name"] = store_names[order.store]
        data["rider_pay"] = rider_pay_breakdown(
            order.delivery_fee,
            pay,
            commission=order.sopzy_commission,
            net=order.rider_payout,
        )
        result.append(data)
    return result


@router.get("/delivery/trips")
async def my_trips(
    current_user: User = Depends(require_roles("delivery_partner")),
) -> list[dict]:
    partner = await _get_my_partner(current_user)
    pay = await get_delivery_pay()
    trips = (
        await DeliveryTrip.find(DeliveryTrip.delivery_partner_id == partner.id)
        .sort("-created_at")
        .limit(50)
        .to_list()
    )
    result = []
    for trip in trips:
        data = trip.model_dump(mode="json")
        data["rider_pay"] = rider_pay_breakdown(
            trip.delivery_fee,
            pay,
            commission=trip.sopzy_commission,
            net=trip.rider_payout,
        )
        result.append(data)
    return result


@router.post("/delivery/trips/{trip_id}/accept", response_model=dict)
async def accept_trip(
    trip_id: str,
    current_user: User = Depends(require_roles("delivery_partner")),
) -> dict:
    from app.services.multi_store_service import accept_trip_request

    trip = await accept_trip_request(trip_id, current_user)
    return trip.model_dump(mode="json")


@router.post("/delivery/trips/{trip_id}/reject", response_model=dict)
async def reject_trip(
    trip_id: str,
    current_user: User = Depends(require_roles("delivery_partner")),
) -> dict:
    from app.services.multi_store_service import reject_trip_request

    await reject_trip_request(trip_id, current_user)
    return {"message": "Passed to next rider"}


@router.post("/delivery/trips/{trip_id}/stops/{stop_id}/pickup", response_model=dict)
async def pickup_trip(
    trip_id: str,
    stop_id: str,
    current_user: User = Depends(require_roles("delivery_partner")),
) -> dict:
    from app.services.multi_store_service import pickup_trip_stop

    trip = await pickup_trip_stop(trip_id, stop_id, current_user)
    return trip.model_dump(mode="json")


@router.post("/delivery/trips/{trip_id}/complete", response_model=dict)
async def complete_trip_endpoint(
    trip_id: str,
    payload: CompleteDeliveryRequest,
    current_user: User = Depends(require_roles("delivery_partner")),
) -> dict:
    from app.services.multi_store_service import complete_trip

    trip = await complete_trip(trip_id, payload.otp, current_user)
    return trip.model_dump(mode="json")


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
    old_profile_image = partner.profile_image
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
    if old_profile_image != partner.profile_image:
        await cleanup_media_url(old_profile_image)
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
    pay = await save_delivery_pay(
        data.base_pay,
        data.per_km_rate,
        data.free_km,
        data.commission_percent,
        data.cust_base,
        data.cust_per_km,
        data.cust_free_km,
        data.delivery_gst_percent,
        data.multi_store_enabled,
        data.max_stores_per_order,
        data.multi_store_radius_km,
        data.multi_store_max_gap_km,
        data.route_optimize_by,
        data.store_commission_percent,
        data.commission_gst_percent,
        data.pg_fee_percent,
        data.gateway_gst_percent,
        data.transfer_fee,
        data.transfer_fee_gst_percent,
        data.rider_tds_percent,
    )
    return DeliveryPaySettings(**pay)
