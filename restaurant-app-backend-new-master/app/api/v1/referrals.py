"""Rider refer-and-earn: rider summary plus super-admin control."""

from fastapi import APIRouter, Depends, HTTPException

from app.api.dependencies import get_current_super_admin, require_roles
from app.models.database import DeliveryPartner, User
from app.models.schemas import ReferralSettingsIn, SettlementPaidIn
from app.services.referral_service import (
    admin_referral_payload,
    mark_referral_paid,
    referral_payload,
    save_referral_settings,
)

router = APIRouter()


@router.get("/delivery/referral")
async def my_referral(
    current_user: User = Depends(require_roles("delivery_partner")),
) -> dict:
    partner = await DeliveryPartner.find_one(
        DeliveryPartner.user_id == current_user.id
    )
    if partner is None:
        raise HTTPException(status_code=404, detail="Delivery profile not found")
    return await referral_payload(partner)


@router.get("/admin/referrals")
async def admin_referrals(
    _current_user: User = Depends(get_current_super_admin),
) -> dict:
    return await admin_referral_payload()


@router.patch("/admin/referrals/settings")
async def update_referral_settings(
    payload: ReferralSettingsIn,
    _current_user: User = Depends(get_current_super_admin),
) -> dict:
    return await save_referral_settings(
        payload.bonus_amount, payload.required_deliveries
    )


@router.patch("/admin/referrals/{record_id}/paid")
async def mark_referral_record_paid(
    record_id: str,
    payload: SettlementPaidIn,
    _current_user: User = Depends(get_current_super_admin),
) -> dict:
    record = await mark_referral_paid(
        record_id, payload.transfer_ref, payload.notes
    )
    return record.model_dump(mode="json")
