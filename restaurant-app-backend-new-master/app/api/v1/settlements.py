"""Settlement statements for super admin, store admin and riders."""

from __future__ import annotations

from datetime import datetime, time

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException, Query

from app.api.dependencies import get_current_super_admin, require_roles
from app.core.config import now_ist
from app.models.database import DeliveryPartner, Settlement, User
from app.models.schemas import SettlementPaidIn
from app.services.settlement_service import (
    backfill_missing,
    list_settlements,
    mark_paid,
)

router = APIRouter()


def _parse_date(value: str | None, *, end: bool = False) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Date must be YYYY-MM-DD") from exc
    tz = now_ist().tzinfo
    if parsed.tzinfo is None:
        if len(value) <= 10:
            parsed = datetime.combine(
                parsed.date(), time.max if end else time.min
            )
        parsed = parsed.replace(tzinfo=tz)
    return parsed


def _payload(items: list[Settlement], summary: dict) -> dict:
    return {
        "items": [item.model_dump(mode="json") for item in items],
        "summary": summary,
    }


@router.get("/admin/settlements")
async def admin_settlements(
    kind: str | None = Query(None, pattern="^(store|rider)$"),
    status: str | None = Query(None, pattern="^(pending|paid|cancelled)$"),
    store_id: str | None = None,
    partner_id: str | None = None,
    from_date: str | None = None,
    to_date: str | None = None,
    limit: int = Query(100, ge=1, le=500),
    skip: int = Query(0, ge=0),
    _current_user: User = Depends(get_current_super_admin),
) -> dict:
    await backfill_missing(200)
    store_oid = None
    if store_id:
        try:
            store_oid = PydanticObjectId(store_id)
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Bad store id") from exc
    partner_oid = None
    if partner_id:
        try:
            partner_oid = PydanticObjectId(partner_id)
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Bad partner id") from exc
    items, summary = await list_settlements(
        kind=kind,
        status=status,
        store_id=store_oid,
        partner_id=partner_oid,
        start=_parse_date(from_date),
        end=_parse_date(to_date, end=True),
        limit=limit,
        skip=skip,
    )
    return _payload(items, summary)


@router.patch("/admin/settlements/{settlement_id}/paid")
async def mark_settlement_paid(
    settlement_id: str,
    data: SettlementPaidIn,
    _current_user: User = Depends(get_current_super_admin),
) -> dict:
    try:
        rec = await mark_paid(settlement_id, data.transfer_ref, data.notes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return rec.model_dump(mode="json")


@router.get("/store/settlements")
async def store_settlements(
    status: str | None = Query(None, pattern="^(pending|paid|cancelled)$"),
    from_date: str | None = None,
    to_date: str | None = None,
    limit: int = Query(100, ge=1, le=500),
    skip: int = Query(0, ge=0),
    current_user: User = Depends(require_roles("store_admin")),
) -> dict:
    if not current_user.store:
        raise HTTPException(status_code=400, detail="Store profile not found")
    items, summary = await list_settlements(
        kind="store",
        status=status,
        store_id=current_user.store,
        start=_parse_date(from_date),
        end=_parse_date(to_date, end=True),
        limit=limit,
        skip=skip,
    )
    return _payload(items, summary)


@router.get("/delivery/settlements")
async def rider_settlements(
    status: str | None = Query(None, pattern="^(pending|paid|cancelled)$"),
    from_date: str | None = None,
    to_date: str | None = None,
    limit: int = Query(100, ge=1, le=500),
    skip: int = Query(0, ge=0),
    current_user: User = Depends(require_roles("delivery_partner")),
) -> dict:
    partner = await DeliveryPartner.find_one(
        DeliveryPartner.user_id == current_user.id
    )
    if partner is None:
        raise HTTPException(status_code=404, detail="Delivery profile not found")
    items, summary = await list_settlements(
        kind="rider",
        status=status,
        partner_id=partner.id,
        start=_parse_date(from_date),
        end=_parse_date(to_date, end=True),
        limit=limit,
        skip=skip,
    )
    return _payload(items, summary)
