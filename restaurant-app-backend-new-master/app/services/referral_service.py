"""Rider referral codes, progress and payout records."""

from __future__ import annotations

import secrets

from beanie import PydanticObjectId
from fastapi import HTTPException

from app.core.config import now_ist
from app.models.database import DeliveryPartner, PlatformSettings, RiderReferral

SETTINGS_KEY = "referral"
REFERRAL_LINK = "https://www.sopzy.in/rider/join?ref={code}"


async def get_referral_settings() -> dict[str, float | int]:
    doc = await PlatformSettings.find_one(PlatformSettings.key == SETTINGS_KEY)
    if doc is None:
        return {"bonus_amount": 100.0, "required_deliveries": 1}
    return {
        "bonus_amount": round(float(doc.referral_bonus_amount or 0.0), 2),
        "required_deliveries": max(1, int(doc.referral_required_deliveries or 1)),
    }


async def save_referral_settings(
    bonus_amount: float, required_deliveries: int
) -> dict[str, float | int]:
    doc = await PlatformSettings.find_one(PlatformSettings.key == SETTINGS_KEY)
    if doc is None:
        doc = PlatformSettings(key=SETTINGS_KEY)
    doc.referral_bonus_amount = round(max(0.0, float(bonus_amount)), 2)
    doc.referral_required_deliveries = max(1, int(required_deliveries))
    doc.updated_at = now_ist()
    await doc.save()
    return await get_referral_settings()


def _candidate_code(name: str) -> str:
    base = "".join(ch for ch in (name or "").upper() if ch.isalnum())[:6]
    base = base or "RIDER"
    return f"{base}{secrets.randbelow(9000) + 1000}"


async def ensure_referral_code(partner: DeliveryPartner) -> str:
    if partner.referral_code:
        return partner.referral_code
    for _ in range(30):
        code = _candidate_code(partner.name)
        existing = await DeliveryPartner.find_one(
            DeliveryPartner.referral_code == code
        )
        if existing is None:
            partner.referral_code = code
            partner.updated_at = now_ist()
            await partner.save()
            return code
    raise HTTPException(status_code=500, detail="Could not create referral code")


async def find_referrer(code: str) -> DeliveryPartner | None:
    clean = (code or "").strip().upper()
    if not clean:
        return None
    return await DeliveryPartner.find_one(
        DeliveryPartner.referral_code == clean,
        DeliveryPartner.is_approved == True,  # noqa: E712
    )


async def create_referral(
    referrer: DeliveryPartner, referred: DeliveryPartner
) -> RiderReferral | None:
    if referrer.id == referred.id:
        return None
    existing = await RiderReferral.find_one(RiderReferral.referred == referred.id)
    if existing is not None:
        return existing
    settings = await get_referral_settings()
    now = now_ist()
    record = RiderReferral(
        referrer=referrer.id,
        referrer_user_id=str(referrer.user_id),
        referrer_name=referrer.name,
        referred=referred.id,
        referred_user_id=str(referred.user_id),
        referred_name=referred.name,
        code=referrer.referral_code or "",
        amount=float(settings["bonus_amount"]),
        required_deliveries=int(settings["required_deliveries"]),
        completed_deliveries=0,
        status="pending",
        created_at=now,
        updated_at=now,
    )
    await record.insert()
    return record


async def record_referral_delivery(
    partner: DeliveryPartner, count: int = 1
) -> RiderReferral | None:
    if count <= 0:
        return None
    record = await RiderReferral.find_one(RiderReferral.referred == partner.id)
    if record is None or record.status != "pending":
        return record
    record.completed_deliveries = min(
        int(record.required_deliveries),
        int(record.completed_deliveries or 0) + int(count),
    )
    if record.completed_deliveries >= int(record.required_deliveries):
        record.status = "qualified"
        record.qualified_at = now_ist()
    record.updated_at = now_ist()
    await record.save()
    return record


async def referral_payload(partner: DeliveryPartner) -> dict:
    code = await ensure_referral_code(partner)
    settings = await get_referral_settings()
    records = (
        await RiderReferral.find(RiderReferral.referrer == partner.id)
        .sort("-created_at")
        .to_list()
    )
    qualified = [r for r in records if r.status in ("qualified", "paid")]
    paid = [r for r in records if r.status == "paid"]
    return {
        "code": code,
        "share_url": REFERRAL_LINK.format(code=code),
        "bonus_amount": settings["bonus_amount"],
        "required_deliveries": settings["required_deliveries"],
        "invited": len(records),
        "qualified": len(qualified),
        "paid_count": len(paid),
        "earned_amount": round(sum(float(r.amount or 0.0) for r in qualified), 2),
        "pending_amount": round(
            sum(float(r.amount or 0.0) for r in qualified if r.status == "qualified"),
            2,
        ),
        "paid_amount": round(sum(float(r.amount or 0.0) for r in paid), 2),
        "referrals": [
            {
                "id": str(r.id),
                "referred_name": r.referred_name,
                "status": r.status,
                "amount": r.amount,
                "required_deliveries": r.required_deliveries,
                "completed_deliveries": r.completed_deliveries,
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "qualified_at": r.qualified_at.isoformat() if r.qualified_at else None,
                "paid_at": r.paid_at.isoformat() if r.paid_at else None,
            }
            for r in records
        ],
    }


async def admin_referral_payload() -> dict:
    settings = await get_referral_settings()
    records = await RiderReferral.find().sort("-created_at").to_list()
    qualified = [r for r in records if r.status in ("qualified", "paid")]
    paid = [r for r in records if r.status == "paid"]
    return {
        "settings": settings,
        "summary": {
            "invited": len(records),
            "qualified": len(qualified),
            "paid_count": len(paid),
            "pending_amount": round(
                sum(float(r.amount or 0.0) for r in qualified if r.status == "qualified"),
                2,
            ),
            "paid_amount": round(sum(float(r.amount or 0.0) for r in paid), 2),
        },
        "items": [
            {
                "id": str(r.id),
                "referrer_name": r.referrer_name,
                "referrer_user_id": r.referrer_user_id,
                "referred_name": r.referred_name,
                "referred_user_id": r.referred_user_id,
                "code": r.code,
                "amount": r.amount,
                "required_deliveries": r.required_deliveries,
                "completed_deliveries": r.completed_deliveries,
                "status": r.status,
                "transfer_ref": r.transfer_ref,
                "notes": r.notes,
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "qualified_at": r.qualified_at.isoformat() if r.qualified_at else None,
                "paid_at": r.paid_at.isoformat() if r.paid_at else None,
            }
            for r in records
        ],
    }


async def mark_referral_paid(
    record_id: str, transfer_ref: str | None, notes: str | None
) -> RiderReferral:
    try:
        oid = PydanticObjectId(record_id)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Bad referral id") from exc
    record = await RiderReferral.get(oid)
    if record is None:
        raise HTTPException(status_code=404, detail="Referral not found")
    if record.status == "paid":
        return record
    if record.status != "qualified":
        raise HTTPException(
            status_code=400,
            detail="Referral has not completed the required deliveries",
        )
    record.status = "paid"
    record.transfer_ref = (transfer_ref or "").strip() or None
    record.notes = (notes or "").strip() or None
    record.paid_at = now_ist()
    record.updated_at = now_ist()
    await record.save()
    return record
