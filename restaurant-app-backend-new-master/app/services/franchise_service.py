from __future__ import annotations

import re
from datetime import UTC, datetime
from typing import Any

from beanie import PydanticObjectId
from cryptography.fernet import Fernet
from fastapi import HTTPException

from app.core.config import Settings, now_ist
from app.core.security import get_password_hash
from app.models.database import (
    Franchise,
    FranchiseCommission,
    FranchiseCommissionSlab,
    Order,
    Store,
    User,
)
from app.models.schemas import FranchiseCreate, FranchiseUpdate
from app.services.media_service import cleanup_media_url

_MONTH_RE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")
_INELIGIBLE_ORDER_STATUSES = {"cancelled", "rejected", "held"}


def _fernet() -> Fernet:
    return Fernet(Settings().fernet_key.encode())


def _encrypt(value: str) -> str:
    return _fernet().encrypt(value.encode()).decode()


def _decrypt(value: str) -> str:
    try:
        return _fernet().decrypt(value.encode()).decode()
    except Exception:
        return value


def _clean(value: str | None) -> str | None:
    cleaned = (value or "").strip()
    return cleaned or None


def _oid(value: str, label: str) -> PydanticObjectId:
    try:
        return PydanticObjectId(value)
    except Exception:
        raise HTTPException(status_code=400, detail=f"Invalid {label} id") from None


def _franchise_payload(franchise: Franchise, store_count: int | None = None) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "id": str(franchise.id),
        "name": franchise.name,
        "owner_name": franchise.owner_name,
        "phone": franchise.phone,
        "email": franchise.email,
        "address": franchise.address,
        "logo": franchise.logo,
        "status": franchise.status,
        "admin_username": franchise.admin_username,
        "created_at": franchise.created_at.isoformat() if franchise.created_at else None,
        "updated_at": franchise.updated_at.isoformat() if franchise.updated_at else None,
    }
    if store_count is not None:
        payload["store_count"] = store_count
    return payload


def store_commission_payload(store: Store) -> dict[str, Any]:
    return {
        "franchise_id": str(store.franchise_id) if store.franchise_id else None,
        "franchise_commission_type": store.franchise_commission_type,
        "franchise_commission_percent": float(store.franchise_commission_percent or 0.0),
        "franchise_commission_slabs": [
            s.model_dump() if hasattr(s, "model_dump") else s
            for s in (store.franchise_commission_slabs or [])
        ],
    }


def franchise_store_payload(store: Store, franchise_name: str | None = None) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "id": str(store.id),
        "_id": str(store.id),
        "name": store.name,
        "store_id": store.store_id,
        "logo": store.logo,
        "type": store.type,
        "email": store.email,
        "phone": store.phone,
        "address": store.address,
        "status": store.status,
        "gstin": store.gstin,
        "fssai_number": store.fssai_number,
        "pos_enabled": store.pos_enabled,
        "gst_reports_enabled": store.gst_reports_enabled,
        "settlements_enabled": store.settlements_enabled,
        "sopzy_orders_enabled": store.sopzy_orders_enabled,
        "pages_enabled": store.pages_enabled,
        "franchise_name": franchise_name,
        "created_at": store.created_at.isoformat() if store.created_at else None,
    }
    payload.update(store_commission_payload(store))
    return payload


def commission_payload(
    record: FranchiseCommission, store_logo: str | None = None
) -> dict[str, Any]:
    return {
        "id": str(record.id),
        "franchise_id": str(record.franchise_id),
        "store_id": str(record.store_id),
        "store_name": record.store_name,
        "store_logo": store_logo,
        "month": record.month,
        "commission_type": record.commission_type,
        "percent": float(record.percent or 0.0),
        "slabs_snapshot": [
            s.model_dump() if hasattr(s, "model_dump") else s
            for s in (record.slabs_snapshot or [])
        ],
        "net_food_sales": float(record.net_food_sales or 0.0),
        "pos_net_food_sales": float(record.pos_net_food_sales or 0.0),
        "sopzy_net_food_sales": float(record.sopzy_net_food_sales or 0.0),
        "order_count": int(record.order_count or 0),
        "pos_order_count": int(record.pos_order_count or 0),
        "sopzy_order_count": int(record.sopzy_order_count or 0),
        "commission_amount": float(record.commission_amount or 0.0),
        "computed_at": record.computed_at.isoformat() if record.computed_at else None,
        "created_at": record.created_at.isoformat() if record.created_at else None,
        "updated_at": record.updated_at.isoformat() if record.updated_at else None,
    }


async def get_franchise(franchise_id: str) -> Franchise:
    franchise = await Franchise.get(_oid(franchise_id, "franchise"))
    if franchise is None:
        raise HTTPException(status_code=404, detail="Franchise not found")
    return franchise


async def list_franchises(
    limit: int = 50, skip: int = 0, search: str | None = None
) -> tuple[list[dict[str, Any]], int]:
    docs = await Franchise.find_all().sort("+name").to_list()
    query = (search or "").strip().lower()
    if query:
        docs = [
            f
            for f in docs
            if query in (f.name or "").lower()
            or query in (f.admin_username or "").lower()
            or query in (f.owner_name or "").lower()
        ]
    total = len(docs)
    page_docs = docs[skip : skip + limit]
    items: list[dict[str, Any]] = []
    for franchise in page_docs:
        store_count = await Store.find(Store.franchise_id == franchise.id).count()
        items.append(_franchise_payload(franchise, store_count))
    return items, total


async def create_franchise(data: FranchiseCreate) -> dict[str, Any]:
    admin_username = data.admin_username.strip()
    if await User.find_one(User.username == admin_username):
        raise HTTPException(status_code=400, detail="Admin username already taken")
    if await Franchise.find_one(Franchise.admin_username == admin_username):
        raise HTTPException(status_code=400, detail="Admin username already taken")

    now = datetime.now(UTC)
    encrypted_password = _encrypt(data.admin_password)
    franchise = Franchise(
        name=data.name.strip(),
        owner_name=_clean(data.owner_name),
        phone=_clean(data.phone),
        email=_clean(data.email),
        address=_clean(data.address),
        logo=_clean(data.logo),
        status=data.status,
        admin_username=admin_username,
        admin_password=encrypted_password,
        created_at=now,
        updated_at=now,
    )
    await franchise.insert()

    user = User(
        email=f"{admin_username}@franchise.internal",
        username=admin_username,
        name=franchise.owner_name or franchise.name,
        phone=franchise.phone,
        password_hash=get_password_hash(data.admin_password),
        is_active=franchise.status,
        is_store_admin=False,
        is_super_admin=False,
        is_franchise_admin=True,
        role="franchise_admin",
        franchise_id=franchise.id,
        created_at=now,
        updated_at=now,
    )
    await user.insert()
    return _franchise_payload(franchise, 0)


async def update_franchise(franchise_id: str, data: FranchiseUpdate) -> dict[str, Any]:
    franchise = await get_franchise(franchise_id)
    old_logo = franchise.logo
    updates = data.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=400, detail="No valid fields to update")
    if "name" in updates and updates["name"] is not None:
        updates["name"] = updates["name"].strip()
    for key in ("owner_name", "phone", "email", "address", "logo"):
        if key in updates:
            updates[key] = _clean(updates[key])
    for key, value in updates.items():
        setattr(franchise, key, value)
    franchise.updated_at = datetime.now(UTC)
    await franchise.save()

    if "status" in updates and updates["status"] is not None:
        await User.find(
            User.franchise_id == franchise.id,
            User.is_franchise_admin == True,  # noqa: E712
        ).update({"$set": {"is_active": bool(updates["status"])}})

    if old_logo != franchise.logo:
        await cleanup_media_url(old_logo)

    store_count = await Store.find(Store.franchise_id == franchise.id).count()
    return _franchise_payload(franchise, store_count)


async def delete_franchise(franchise_id: str) -> dict[str, str]:
    franchise = await get_franchise(franchise_id)
    logo = franchise.logo
    store_count = await Store.find(Store.franchise_id == franchise.id).count()
    if store_count > 0:
        raise HTTPException(
            status_code=400,
            detail="Franchise has stores. Move or delete its stores first.",
        )
    await User.find(User.franchise_id == franchise.id).delete()
    await franchise.delete()
    await cleanup_media_url(logo)
    return {"message": "Franchise deleted", "id": str(franchise.id)}


async def get_franchise_credentials(franchise_id: str) -> dict[str, str]:
    franchise = await get_franchise(franchise_id)
    return {
        "admin_username": franchise.admin_username,
        "admin_password": _decrypt(franchise.admin_password),
    }


async def reset_franchise_password(franchise_id: str, new_password: str) -> dict[str, str]:
    franchise = await get_franchise(franchise_id)
    admins = await User.find(
        User.franchise_id == franchise.id,
        User.is_franchise_admin == True,  # noqa: E712
    ).to_list()
    if not admins:
        raise HTTPException(status_code=404, detail="Franchise admin user not found")
    hashed = get_password_hash(new_password)
    now = datetime.now(UTC)
    for admin in admins:
        admin.password_hash = hashed
        admin.refresh_token_hash = None
        admin.refresh_token_expires = None
        admin.updated_at = now
        await admin.save()
    franchise.admin_password = _encrypt(new_password)
    franchise.updated_at = now
    await franchise.save()
    return {"message": "Franchise admin password reset successfully"}


async def get_franchise_detail(franchise_id: str) -> dict[str, Any]:
    franchise = await get_franchise(franchise_id)
    stores = await Store.find(Store.franchise_id == franchise.id).sort("+name").to_list()
    payload = _franchise_payload(franchise, len(stores))
    payload["stores"] = [franchise_store_payload(s, franchise.name) for s in stores]
    return payload


async def get_franchise_admin_profile(current_user: User) -> dict[str, Any]:
    franchise = await get_franchise_by_user(current_user)
    store_count = await Store.find(Store.franchise_id == franchise.id).count()
    payload = _franchise_payload(franchise, store_count)
    payload["id"] = str(franchise.id)
    payload["franchise_id"] = str(franchise.id)
    return payload


async def get_franchise_stores(franchise_id: PydanticObjectId) -> list[Store]:
    return await Store.find(Store.franchise_id == franchise_id).sort("+name").to_list()


async def get_franchise_by_user(current_user: User) -> Franchise:
    if not current_user.franchise_id:
        raise HTTPException(status_code=403, detail="Franchise access required")
    franchise = await Franchise.get(current_user.franchise_id)
    if franchise is None:
        raise HTTPException(status_code=404, detail="Franchise not found")
    return franchise


async def resolve_franchise_store(current_user: User, store_id: str) -> Store:
    store: Store | None = None
    try:
        store = await Store.get(PydanticObjectId(store_id))
    except Exception:
        store = None
    if store is None:
        store = await Store.find_one(Store.store_id == store_id)
    if store is None:
        raise HTTPException(status_code=404, detail="Store not found")
    if not current_user.franchise_id or store.franchise_id != current_user.franchise_id:
        raise HTTPException(
            status_code=403, detail="You do not have access to this store"
        )
    return store


async def validate_store_franchise_config(
    franchise_id: str | None,
    commission_type: str | None,
    commission_percent: float | None,
    slabs: list[FranchiseCommissionSlab] | None,
) -> tuple[PydanticObjectId | None, str | None, float, list[FranchiseCommissionSlab]]:
    normalized_id = (franchise_id or "").strip() or None
    if normalized_id is None:
        return None, None, 0.0, []

    franchise_oid = _oid(normalized_id, "franchise")
    if await Franchise.get(franchise_oid) is None:
        raise HTTPException(status_code=404, detail="Franchise not found")

    if commission_type not in ("fixed", "slab"):
        raise HTTPException(
            status_code=400,
            detail="Commission type is required for franchise stores",
        )

    clean_slabs: list[FranchiseCommissionSlab] = []
    if commission_type == "fixed":
        if commission_percent is None:
            raise HTTPException(
                status_code=400, detail="Commission percent is required"
            )
        if commission_percent < 0 or commission_percent > 100:
            raise HTTPException(
                status_code=400, detail="Commission percent must be between 0 and 100"
            )
        return franchise_oid, "fixed", float(commission_percent), []

    raw_slabs = slabs or []
    if not raw_slabs:
        raise HTTPException(
            status_code=400, detail="At least one commission slab is required"
        )
    for raw in raw_slabs:
        slab = raw if isinstance(raw, FranchiseCommissionSlab) else FranchiseCommissionSlab(**raw)
        if slab.max_amount is not None and slab.max_amount <= slab.min_amount:
            raise HTTPException(
                status_code=400,
                detail="Each slab max amount must be greater than its min amount",
            )
        clean_slabs.append(slab)
    clean_slabs.sort(key=lambda s: s.min_amount)
    if clean_slabs[0].min_amount != 0:
        raise HTTPException(
            status_code=400, detail="First commission slab must start from 0"
        )
    for idx, slab in enumerate(clean_slabs):
        is_last = idx == len(clean_slabs) - 1
        if is_last:
            if slab.max_amount is not None:
                raise HTTPException(
                    status_code=400,
                    detail="Last commission slab must have no upper limit",
                )
        else:
            if slab.max_amount is None:
                raise HTTPException(
                    status_code=400,
                    detail="Only the last commission slab can have no upper limit",
                )
            next_slab = clean_slabs[idx + 1]
            if next_slab.min_amount < slab.max_amount:
                raise HTTPException(
                    status_code=400, detail="Commission slabs cannot overlap"
                )
    return franchise_oid, "slab", 0.0, clean_slabs


def _month_bounds(month: str) -> tuple[datetime, datetime]:
    if not _MONTH_RE.match(month or ""):
        raise HTTPException(status_code=400, detail="Month must be YYYY-MM")
    year, mon = int(month[:4]), int(month[5:7])
    start = datetime(year, mon, 1)
    if mon == 12:
        end = datetime(year + 1, 1, 1)
    else:
        end = datetime(year, mon + 1, 1)
    return start, end


def current_month() -> str:
    return now_ist().strftime("%Y-%m")


def order_net_food_sales(order: Order) -> float:
    subtotal = order.subtotal
    if subtotal is None:
        subtotal = sum(float(i.row_total or 0.0) for i in (order.items or []))
    base = float(subtotal or 0.0)
    if order.gst_inclusive:
        base -= float(order.gst_amount or 0.0)
    base -= float(order.discount_amount or 0.0)
    base -= float(order.coupon_amount or 0.0)
    base -= float(order.refunded_amount or 0.0)
    return round(max(0.0, base), 2)


def _slab_rate(total: float, slabs: list[Any]) -> float:
    for raw in slabs or []:
        slab = raw if isinstance(raw, FranchiseCommissionSlab) else FranchiseCommissionSlab(**raw)
        if total < slab.min_amount:
            continue
        if slab.max_amount is None or total < slab.max_amount:
            return float(slab.percent or 0.0)
    return 0.0


async def compute_store_month_commission(
    store: Store, month: str
) -> FranchiseCommission:
    start, end = _month_bounds(month)
    orders = (
        await Order.find(
            Order.store == store.id,
            Order.created_at >= start,
            Order.created_at < end,
            Order.payment_status == "paid",
        )
        .sort("+created_at")
        .to_list()
    )

    pos_net = 0.0
    sopzy_net = 0.0
    pos_orders = 0
    sopzy_orders = 0
    fixed_total = 0.0
    fixed_percent = float(store.franchise_commission_percent or 0.0)
    eligible: list[tuple[float, str]] = []
    for order in orders:
        if (order.status or "") in _INELIGIBLE_ORDER_STATUSES:
            continue
        net = order_net_food_sales(order)
        kind = "app" if order.order_type == "app" else "pos"
        eligible.append((net, kind))
        if kind == "app":
            sopzy_net += net
            sopzy_orders += 1
        else:
            pos_net += net
            pos_orders += 1
        fixed_total += round(net * fixed_percent / 100.0, 2)

    net_food_sales = round(pos_net + sopzy_net, 2)
    commission_type = store.franchise_commission_type or "fixed"
    slabs = [
        s if isinstance(s, FranchiseCommissionSlab) else FranchiseCommissionSlab(**s)
        for s in (store.franchise_commission_slabs or [])
    ]
    if commission_type == "slab":
        applied_percent = _slab_rate(net_food_sales, slabs)
        commission_amount = round(net_food_sales * applied_percent / 100.0, 2)
    else:
        applied_percent = fixed_percent
        commission_amount = round(fixed_total, 2)

    now = now_ist()
    record = await FranchiseCommission.find_one(
        FranchiseCommission.store_id == store.id,
        FranchiseCommission.month == month,
    )
    if record is None:
        record = FranchiseCommission(
            franchise_id=store.franchise_id,
            store_id=store.id,
            store_name=store.name,
            month=month,
            commission_type=commission_type,
            created_at=now,
        )
    record.franchise_id = store.franchise_id  # type: ignore[assignment]
    record.store_name = store.name
    record.commission_type = commission_type
    record.percent = round(applied_percent, 4)
    record.slabs_snapshot = slabs if commission_type == "slab" else []
    record.net_food_sales = net_food_sales
    record.pos_net_food_sales = round(pos_net, 2)
    record.sopzy_net_food_sales = round(sopzy_net, 2)
    record.order_count = len(eligible)
    record.pos_order_count = pos_orders
    record.sopzy_order_count = sopzy_orders
    record.commission_amount = commission_amount
    record.computed_at = now
    record.updated_at = now
    await record.save()
    return record


async def list_franchise_commissions(
    month: str | None = None,
    franchise_id: str | None = None,
    store_id: str | None = None,
) -> dict[str, Any]:
    selected_month = (month or current_month()).strip()
    _month_bounds(selected_month)

    stores = await Store.find_all().to_list()
    stores = [
        s for s in stores if s.franchise_id is not None and s.franchise_commission_type
    ]
    target_franchise: PydanticObjectId | None = None
    if franchise_id:
        target_franchise = _oid(franchise_id, "franchise")
        stores = [s for s in stores if s.franchise_id == target_franchise]
    if store_id:
        target_store = _oid(store_id, "store")
        stores = [s for s in stores if s.id == target_store]
        if not stores:
            raise HTTPException(status_code=404, detail="Franchise store not found")

    records: list[FranchiseCommission] = []
    for store in stores:
        records.append(await compute_store_month_commission(store, selected_month))
    records.sort(key=lambda r: (-float(r.net_food_sales or 0.0), r.store_name.lower()))

    store_logos = {str(store.id): store.logo for store in stores}
    items = [
        commission_payload(r, store_logos.get(str(r.store_id))) for r in records
    ]
    summary = {
        "month": selected_month,
        "stores_count": len(items),
        "net_food_sales": round(sum(float(r.net_food_sales or 0.0) for r in records), 2),
        "pos_net_food_sales": round(
            sum(float(r.pos_net_food_sales or 0.0) for r in records), 2
        ),
        "sopzy_net_food_sales": round(
            sum(float(r.sopzy_net_food_sales or 0.0) for r in records), 2
        ),
        "order_count": sum(int(r.order_count or 0) for r in records),
        "commission_amount": round(
            sum(float(r.commission_amount or 0.0) for r in records), 2
        ),
    }
    return {"items": items, "summary": summary}
