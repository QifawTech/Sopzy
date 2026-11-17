import random
from datetime import UTC, datetime, timedelta

from beanie import PydanticObjectId
from fastapi import HTTPException

from app.models.database import Order, ScratchCard, User, WalletTxn

# Weighted 1-10. 1 comes most, 10 rarest. Avg burn ~Rs 2.8 per card.
SCRATCH_WEIGHTS: list[tuple[float, int]] = [
    (1.0, 30),
    (2.0, 22),
    (3.0, 16),
    (4.0, 11),
    (5.0, 8),
    (6.0, 5),
    (7.0, 3),
    (8.0, 2),
    (9.0, 2),
    (10.0, 1),
]

SCRATCH_WINDOW_DAYS = 7
WALLET_EXPIRY_DAYS = 30


def roll_scratch_amount(rng: random.Random | None = None) -> float:
    rng = rng or random.Random()
    total = sum(w for _, w in SCRATCH_WEIGHTS)
    pick = rng.uniform(0, total)
    running = 0.0
    for amount, weight in SCRATCH_WEIGHTS:
        running += weight
        if pick < running:
            return amount
    return 1.0


def _customer_oid(customer: User) -> PydanticObjectId:
    assert customer.id is not None
    return customer.id


def _aware(dt: datetime | None) -> datetime | None:
    # Mongo returns naive datetimes. Treat them as UTC for safe compare.
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt


async def sweep_expired_lots(customer_oid: PydanticObjectId, now: datetime) -> float:
    """Expire credit lots past 30 days. Returns expired total."""
    candidates = await WalletTxn.find(
        WalletTxn.customer == customer_oid,
        WalletTxn.remaining > 0,
        WalletTxn.expires_at != None,  # noqa: E711
    ).to_list()
    lots = [
        l
        for l in candidates
        if l.kind in ("credit", "refund_in")
        and _aware(l.expires_at) is not None
        and _aware(l.expires_at) < now  # type: ignore[operator]
    ]
    expired = 0.0
    for lot in lots:
        expired += float(lot.remaining or 0.0)
        lot.remaining = 0.0
        await lot.save()
    if expired > 0:
        await WalletTxn(
            customer=customer_oid,
            kind="expire",
            amount=round(expired, 2),
            remaining=0.0,
            created_at=now,
        ).insert()
    return round(expired, 2)


async def wallet_balance(customer: User, now: datetime | None = None) -> float:
    now = now or datetime.now(UTC)
    oid = _customer_oid(customer)
    await sweep_expired_lots(oid, now)
    candidates = await WalletTxn.find(
        WalletTxn.customer == oid,
        WalletTxn.remaining > 0,
    ).to_list()
    lots = [l for l in candidates if l.kind in ("credit", "refund_in")]
    return round(sum(float(l.remaining or 0.0) for l in lots), 2)


async def issue_for_order(order: Order, now: datetime | None = None) -> ScratchCard | None:
    """One card per paid order with a customer. Idempotent."""
    now = now or datetime.now(UTC)
    if order.payment_status != "paid":
        return None
    if not order.user_id:
        return None
    try:
        customer_oid = PydanticObjectId(order.user_id)
    except Exception:
        return None
    existing = await ScratchCard.find_one(ScratchCard.order == order.id)
    if existing is not None:
        return existing
    card = ScratchCard(
        order=order.id,
        order_id=order.order_id or "",
        customer=customer_oid,
        amount=roll_scratch_amount(),
        status="locked",
        expires_at=now + timedelta(days=SCRATCH_WINDOW_DAYS),
        created_at=now,
    )
    await card.insert()
    return card


async def scratch_card(card_id: str, customer: User) -> dict:
    now = datetime.now(UTC)
    oid = _customer_oid(customer)
    try:
        card = await ScratchCard.get(PydanticObjectId(card_id))
    except Exception:
        card = None
    if card is None or card.customer != oid:
        raise HTTPException(status_code=404, detail="Scratch card not found")
    if card.status == "scratched":
        raise HTTPException(status_code=400, detail="Already scratched")
    exp = _aware(card.expires_at)
    if card.status == "expired" or (exp is not None and exp < now):
        card.status = "expired"
        await card.save()
        raise HTTPException(status_code=400, detail="Card expired")

    # Reward roll at scratch time so store quota is checked live.
    # 88% coins, 8% free delivery, 4% Rs 200 meal. Quota gaps fall to coins.
    from app.services import coupon_service as _coupons

    reward = "coins"
    coupon_code: str | None = None
    order_store = None
    if card.order is not None:
        order = await Order.find_one(Order.id == card.order)
        order_store = order.store if order is not None else None
    rng = random.Random()
    if order_store is not None and rng.random() >= 0.88:
        try:
            if rng.random() < 0.67:
                coupon = await _coupons.issue_coupon(order_store, customer, "delivery", now)
            else:
                coupon = await _coupons.issue_coupon(order_store, customer, "meal", now)
            reward = coupon.kind
            coupon_code = coupon.code
        except HTTPException:
            reward = "coins"
    card.status = "scratched"
    card.scratched_at = now
    card.reward_kind = reward
    card.coupon_code = coupon_code
    await card.save()
    if reward != "coins":
        return {
            "reward": reward,
            "coupon_code": coupon_code,
            "balance": await wallet_balance(customer, now),
        }
    credit = WalletTxn(
        customer=oid,
        kind="credit",
        amount=round(float(card.amount), 2),
        remaining=round(float(card.amount), 2),
        order=card.order,
        order_id=card.order_id,
        expires_at=now + timedelta(days=WALLET_EXPIRY_DAYS),
        created_at=now,
    )
    await credit.insert()
    return {
        "reward": "coins",
        "amount": credit.amount,
        "balance": await wallet_balance(customer, now),
        "expires_at": credit.expires_at.isoformat() if credit.expires_at else None,
    }


async def apply_wallet(customer: User, amount: float, order: Order) -> float:
    """Debit oldest lots first (FIFO). Returns applied amount."""
    now = datetime.now(UTC)
    oid = _customer_oid(customer)
    await sweep_expired_lots(oid, now)
    want = round(max(0.0, float(amount or 0.0)), 2)
    if want <= 0:
        return 0.0
    lots = await WalletTxn.find(
        WalletTxn.customer == oid,
        WalletTxn.remaining > 0,
    ).sort("+created_at").to_list()
    lots = [l for l in lots if l.kind in ("credit", "refund_in")]
    available = round(sum(float(l.remaining or 0.0) for l in lots), 2)
    use = min(want, available)
    if use <= 0:
        return 0.0
    left = use
    for lot in lots:
        if left <= 0:
            break
        take = min(float(lot.remaining or 0.0), left)
        lot.remaining = round(float(lot.remaining or 0.0) - take, 2)
        await lot.save()
        left = round(left - take, 2)
    await WalletTxn(
        customer=oid,
        kind="debit",
        amount=use,
        remaining=0.0,
        order=order.id,
        order_id=order.order_id or "",
        created_at=now,
    ).insert()
    return use


async def apply_wallet_to_group(
    customer: User, amount: float, group_id: str, group_oid: PydanticObjectId
) -> float:
    """Debit wallet once for a whole multi-store group."""
    now = datetime.now(UTC)
    oid = _customer_oid(customer)
    await sweep_expired_lots(oid, now)
    want = round(max(0.0, float(amount or 0.0)), 2)
    if want <= 0:
        return 0.0
    lots = await WalletTxn.find(
        WalletTxn.customer == oid,
        WalletTxn.remaining > 0,
    ).sort("+created_at").to_list()
    lots = [l for l in lots if l.kind in ("credit", "refund_in")]
    available = round(sum(float(l.remaining or 0.0) for l in lots), 2)
    use = min(want, available)
    if use <= 0:
        return 0.0
    left = use
    for lot in lots:
        if left <= 0:
            break
        take = min(float(lot.remaining or 0.0), left)
        lot.remaining = round(float(lot.remaining or 0.0) - take, 2)
        await lot.save()
        left = round(left - take, 2)
    await WalletTxn(
        customer=oid,
        kind="debit",
        amount=use,
        remaining=0.0,
        order=group_oid,
        order_id=group_id,
        created_at=now,
    ).insert()
    return use


async def return_wallet_on_refund(order: Order, refund_total: float) -> float:
    """Auto-return wallet share on refund. Full cancel returns full
    wallet_amount. Partial returns wallet share by refund ratio."""
    now = datetime.now(UTC)
    wallet_used = round(float(order.wallet_amount or 0.0), 2)
    if wallet_used <= 0 or not order.user_id:
        return 0.0
    try:
        oid = PydanticObjectId(order.user_id)
    except Exception:
        return 0.0
    before_total = round(float(order.order_total) + float(refund_total), 2)
    if before_total <= 0:
        share = wallet_used
    else:
        share = round(wallet_used * float(refund_total) / before_total, 2)
    share = min(share, wallet_used)
    if share <= 0:
        return 0.0
    await WalletTxn(
        customer=oid,
        kind="refund_in",
        amount=share,
        remaining=share,
        order=order.id,
        order_id=order.order_id or "",
        expires_at=now + timedelta(days=WALLET_EXPIRY_DAYS),
        created_at=now,
    ).insert()
    order.wallet_amount = round(wallet_used - share, 2)
    return share


async def wallet_stats() -> dict[str, float]:
    cards = await ScratchCard.find().to_list()
    issued = round(sum(float(c.amount) for c in cards), 2)
    scratched = round(sum(float(c.amount) for c in cards if c.status == "scratched"), 2)
    txns = await WalletTxn.find().to_list()
    redeemed = round(sum(float(t.amount) for t in txns if t.kind == "debit"), 2)
    expired = round(sum(float(t.amount) for t in txns if t.kind == "expire"), 2)
    return {
        "issued": issued,
        "scratched": scratched,
        "redeemed": redeemed,
        "expired": expired,
    }
