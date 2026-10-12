import secrets
from datetime import UTC, datetime

from beanie import PydanticObjectId
from fastapi import HTTPException

from app.models.database import Coupon, Order, Store, User
from app.services.wallet_service import _aware

# Monthly quota per store. Exhausted stores drop from scratch pool.
MONTHLY_DELIVERY_QUOTA = 5
MONTHLY_MEAL_QUOTA = 1
MEAL_VALUE = 200.0
COUPON_EXPIRY_DAYS = 30


def _month_start(now: datetime) -> datetime:
    return now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def _gen_code() -> str:
    return "SZ-" + secrets.token_hex(4).upper()


async def month_issued_count(store_oid: PydanticObjectId, kind: str, now: datetime) -> int:
    start = _month_start(now)
    return await Coupon.find(
        Coupon.store == store_oid,
        Coupon.kind == kind,
        Coupon.created_at >= start,
    ).count()


async def quota_left(store_oid: PydanticObjectId, kind: str, now: datetime | None = None) -> int:
    now = now or datetime.now(UTC)
    quota = MONTHLY_DELIVERY_QUOTA if kind == "delivery" else MONTHLY_MEAL_QUOTA
    used = await month_issued_count(store_oid, kind, now)
    return max(0, quota - used)


async def issue_coupon(
    store_oid: PydanticObjectId,
    customer: User,
    kind: str,
    now: datetime | None = None,
) -> Coupon:
    """Scratch win for a store coupon. Enforces monthly quota."""
    from datetime import timedelta

    now = now or datetime.now(UTC)
    if kind not in ("meal", "delivery"):
        raise HTTPException(status_code=400, detail="Invalid coupon kind")
    if await quota_left(store_oid, kind, now) <= 0:
        raise HTTPException(status_code=400, detail="Store quota over for this month")
    assert customer.id is not None
    coupon = Coupon(
        code=_gen_code(),
        kind=kind,
        value=MEAL_VALUE if kind == "meal" else 0.0,
        store=store_oid,
        customer=customer.id,
        customer_name=customer.name or customer.username,
        status="unused",
        expires_at=now + timedelta(days=COUPON_EXPIRY_DAYS),
        created_at=now,
    )
    await coupon.insert()
    return coupon


async def validate_coupon(code: str, store_oid: PydanticObjectId) -> Coupon:
    """POS + checkout check: same store, unused, not expired."""
    now = datetime.now(UTC)
    coupon = await Coupon.find_one(Coupon.code == code.strip().upper())
    if coupon is None or coupon.store != store_oid:
        raise HTTPException(status_code=400, detail="Coupon not valid for this store")
    if coupon.status != "unused":
        raise HTTPException(status_code=400, detail="Coupon already used")
    exp = _aware(coupon.expires_at)
    if exp is not None and exp < now:
        coupon.status = "expired"
        await coupon.save()
        raise HTTPException(status_code=400, detail="Coupon expired")
    return coupon


async def burn_coupon(coupon: Coupon, order: Order) -> None:
    now = datetime.now(UTC)
    coupon.status = "used"
    coupon.order = order.id
    coupon.order_id = order.order_id or ""
    coupon.used_at = now
    await coupon.save()


async def return_coupon_on_full_refund(order: Order) -> None:
    """Full cancel reactivates both coupons with same expiry."""
    for code in (order.coupon_code, order.delivery_coupon_code):
        if not code:
            continue
        coupon = await Coupon.find_one(Coupon.code == code)
        if coupon is None or coupon.status != "used":
            continue
        if str(coupon.order) != str(order.id):
            continue
        coupon.status = "unused"
        coupon.order = None
        coupon.order_id = None
        coupon.used_at = None
        await coupon.save()
    order.coupon_code = None
    order.coupon_amount = 0.0
    order.delivery_coupon_code = None
    order.delivery_coupon_amount = 0.0


async def my_coupons(customer: User) -> list[Coupon]:
    assert customer.id is not None
    now = datetime.now(UTC)
    coupons = (
        await Coupon.find(Coupon.customer == customer.id)
        .sort("-created_at")
        .limit(50)
        .to_list()
    )
    for coupon in coupons:
        exp = _aware(coupon.expires_at)
        if coupon.status == "unused" and exp is not None and exp < now:
            coupon.status = "expired"
            await coupon.save()
    return coupons


async def store_coupon_summary(store_oid: PydanticObjectId) -> dict:
    now = datetime.now(UTC)
    start = _month_start(now)
    coupons = await Coupon.find(Coupon.store == store_oid).to_list()
    this_month = [
        c
        for c in coupons
        if c.created_at is not None
        and _aware(c.created_at) is not None
        and _aware(c.created_at) >= start  # type: ignore[operator]
    ]
    used_value = round(sum(float(c.value or 0.0) for c in coupons if c.status == "used" and c.kind == "meal"), 2)
    return {
        "month_delivery_issued": len([c for c in this_month if c.kind == "delivery"]),
        "month_delivery_quota": MONTHLY_DELIVERY_QUOTA,
        "month_meal_issued": len([c for c in this_month if c.kind == "meal"]),
        "month_meal_quota": MONTHLY_MEAL_QUOTA,
        "meal_value_burn": used_value,
    }


async def month_coupon_stats() -> dict:
    now = datetime.now(UTC)
    start = _month_start(now)
    coupons = await Coupon.find(Coupon.created_at >= start).to_list()
    return {
        "issued": len(coupons),
        "meal_issued": len([c for c in coupons if c.kind == "meal"]),
        "delivery_issued": len([c for c in coupons if c.kind == "delivery"]),
        "used": len([c for c in coupons if c.status == "used"]),
    }


def _store_name(store: Store | None) -> str | None:
    return store.name if store is not None else None


async def coupon_public_dict(coupon: Coupon) -> dict:
    store = await Store.find_one(Store.id == coupon.store) if coupon.store else None
    return {
        "code": coupon.code,
        "kind": coupon.kind,
        "value": coupon.value,
        "store": str(coupon.store) if coupon.store else None,
        "store_name": _store_name(store),
        "status": coupon.status,
        "expires_at": coupon.expires_at.isoformat() if coupon.expires_at else None,
    }
