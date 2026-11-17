"""Store and rider settlement records.

Rules (locked):
- Customer pays items + GST + delivery plus the payment gateway fee and GST
  on that fee. The fee is grossed up so the gateway settles the order amount.
- Store pays commission, GST on commission, its own payout transfer fee
  (+ GST) and refunds. No payment gateway fee is deducted from new statements.
- Rider gets delivery fee minus rider commission and TDS. No gateway or
  transfer fee is deducted from the rider; Sopzy absorbs those.
- Rates are snapshotted per record so a later super-admin change never
  rewrites an existing statement. Legacy PG columns remain for history only.
"""

from __future__ import annotations

from datetime import datetime

from beanie import PydanticObjectId
from beanie.operators import In

from app.core.config import now_ist
from app.models.database import (
    DeliveryPartner,
    DeliveryTrip,
    Order,
    OrderGroup,
    Settlement,
    Store,
)
from app.services.order_service import get_delivery_pay


def _r2(value: float | int | None) -> float:
    return round(float(value or 0.0), 2)


def _rates(pay: dict) -> dict[str, float]:
    return {
        "store_commission_percent": float(pay["store_commission_percent"]),
        "commission_gst_percent": float(pay["commission_gst_percent"]),
        "gateway_gst_percent": float(pay["gateway_gst_percent"]),
        "transfer_fee": float(pay["transfer_fee"]),
        "transfer_fee_gst_percent": float(pay["transfer_fee_gst_percent"]),
        "rider_commission_percent": float(pay["commission_percent"]),
        "rider_tds_percent": float(pay["rider_tds_percent"]),
    }


def _store_math(order: Order, pay: dict) -> dict:
    subtotal = _r2(order.subtotal)
    gst = _r2(order.gst_amount)
    inclusive = bool(order.gst_inclusive)
    gross = _r2(subtotal + (0.0 if inclusive else gst))
    base = _r2(order.taxable_value)
    if base <= 0:
        base = _r2(subtotal - gst) if inclusive else subtotal
    base = max(0.0, base)
    commission = _r2(base * float(pay["store_commission_percent"]) / 100.0)
    commission_gst = _r2(commission * float(pay["commission_gst_percent"]) / 100.0)
    transfer = _r2(pay["transfer_fee"])
    transfer_gst = _r2(transfer * float(pay["transfer_fee_gst_percent"]) / 100.0)
    refund = _r2(order.refunded_amount)
    net = _r2(
        gross
        - commission
        - commission_gst
        - transfer
        - transfer_gst
        - refund
    )
    return {
        "items_value": subtotal,
        "gst_amount": gst,
        "gross": gross,
        "commission": commission,
        "commission_gst": commission_gst,
        "transfer_fee": transfer,
        "transfer_gst": transfer_gst,
        "refund_amount": refund,
        "net_amount": net,
    }


def _make_store_record(
    order: Order,
    pay: dict,
    *,
    store_name: str | None,
    group_id: str | None = None,
) -> Settlement:
    math = _store_math(order, pay)
    stamp = order.created_at or now_ist()
    return Settlement(
        key=f"store:{order.order_id}",
        kind="store",
        order_id=order.order_id,
        group_id=group_id or order.group_id,
        store=order.store,
        store_name=store_name,
        customer=_customer_id(order.user_id),
        payment_method=order.payment_method or "upi",
        payment_ref=order.transaction_id,
        order_total=_r2(order.order_total),
        rates=_rates(pay),
        created_at=stamp,
        updated_at=stamp,
        **math,
    )


def _make_rider_record(
    pay: dict,
    *,
    gross: float,
    order_id: str | None,
    group_id: str | None,
    trip_id: str | None,
    partner: PydanticObjectId | None,
    partner_name: str | None,
    customer: PydanticObjectId | None,
    payment_method: str,
    payment_ref: str | None,
    order_total: float,
    created_at: datetime | None = None,
) -> Settlement:
    gross = _r2(gross)
    commission = _r2(gross * float(pay["commission_percent"]) / 100.0)
    tds = _r2(gross * float(pay["rider_tds_percent"]) / 100.0)
    net = _r2(gross - commission - tds)
    key = f"rider:trip:{trip_id}" if trip_id else f"rider:order:{order_id}"
    stamp = created_at or now_ist()
    return Settlement(
        key=key,
        kind="rider",
        order_id=order_id,
        group_id=group_id,
        trip_id=trip_id,
        partner=partner,
        partner_name=partner_name,
        customer=customer,
        payment_method=payment_method or "upi",
        payment_ref=payment_ref,
        order_total=_r2(order_total),
        delivery_fee=gross,
        gross=gross,
        commission=commission,
        tds=tds,
        net_amount=net,
        rates=_rates(pay),
        created_at=stamp,
        updated_at=stamp,
    )


async def _store_name(store_id: PydanticObjectId | None) -> str | None:
    if not store_id:
        return None
    store = await Store.get(store_id)
    return store.name if store is not None else None


async def _partner_info(
    partner_id: PydanticObjectId | None,
) -> tuple[PydanticObjectId | None, str | None]:
    if not partner_id:
        return None, None
    partner = await DeliveryPartner.get(partner_id)
    return (partner.id, partner.name) if partner is not None else (partner_id, None)


def _customer_id(user_id: str | None) -> PydanticObjectId | None:
    if not user_id:
        return None
    try:
        return PydanticObjectId(user_id)
    except Exception:
        return None


async def _insert_once(record: Settlement) -> Settlement:
    existing = await Settlement.find_one(Settlement.key == record.key)
    if existing is not None:
        return existing
    try:
        await record.insert()
        return record
    except Exception:
        existing = await Settlement.find_one(Settlement.key == record.key)
        if existing is None:
            raise
        return existing


async def ensure_order_settlements(order: Order) -> list[Settlement]:
    """Create store + rider statements for one paid app order (idempotent)."""
    if order is None or order.payment_status != "paid":
        return []
    if order.order_type != "app" or not order.order_id:
        return []
    pay = await get_delivery_pay()
    made: list[Settlement] = []
    store = await _store_name(order.store)
    made.append(
        await _insert_once(
            _make_store_record(
                order,
                pay,
                store_name=store,
            )
        )
    )
    if _r2(order.delivery_fee) > 0:
        partner_id, partner_name = await _partner_info(order.delivery_partner_id)
        made.append(
            await _insert_once(
                _make_rider_record(
                    pay,
                    gross=order.delivery_fee,
                    order_id=order.order_id,
                    group_id=None,
                    trip_id=None,
                    partner=partner_id,
                    partner_name=partner_name,
                    customer=_customer_id(order.user_id),
                    payment_method=order.payment_method,
                    payment_ref=order.transaction_id,
                    order_total=order.order_total,
                    created_at=order.created_at,
                )
            )
        )
    return made


async def ensure_group_settlements(group: OrderGroup) -> list[Settlement]:
    """Create one store statement per child + one rider statement (idempotent)."""
    if group is None or group.payment_status != "paid" or not group.order_ids:
        return []
    pay = await get_delivery_pay()
    children = await Order.find(In(Order.order_id, group.order_ids)).to_list()
    if not children:
        return []
    store_names: dict[str, str | None] = {}
    made: list[Settlement] = []
    for child in children:
        key = str(child.store)
        if key not in store_names:
            store_names[key] = await _store_name(child.store)
        if group.payment_ref and not child.transaction_id:
            child.transaction_id = group.payment_ref
        made.append(
            await _insert_once(
                _make_store_record(
                    child,
                    pay,
                    store_name=store_names.get(str(child.store)),
                    group_id=group.group_id,
                )
            )
        )
    trip = await DeliveryTrip.find_one(DeliveryTrip.group_id == group.group_id)
    gross = trip.delivery_fee if trip is not None else group.delivery_fee
    if _r2(gross) > 0:
        partner_id, partner_name = await _partner_info(
            trip.delivery_partner_id if trip is not None else None
        )
        made.append(
            await _insert_once(
                _make_rider_record(
                    pay,
                    gross=gross,
                    order_id=None,
                    group_id=group.group_id,
                    trip_id=trip.trip_id if trip is not None else None,
                    partner=partner_id,
                    partner_name=partner_name,
                    customer=group.customer,
                    payment_method=group.payment_method,
                    payment_ref=group.payment_ref,
                    order_total=group.order_total,
                    created_at=group.created_at,
                )
            )
        )
    return made


async def refresh_settlement(rec: Settlement) -> Settlement:
    """Keep pending statements truthful after refunds, repricing or assignment."""
    if rec.status != "pending":
        return rec
    changed = False
    if rec.kind == "store" and rec.order_id:
        order = await Order.find_one(Order.order_id == rec.order_id)
        if order is not None:
            refund = _r2(order.refunded_amount)
            if refund != _r2(rec.refund_amount):
                rec.refund_amount = refund
                rec.net_amount = _r2(
                    rec.gross
                    - rec.commission
                    - rec.commission_gst
                    - rec.transfer_fee
                    - rec.transfer_gst
                    - refund
                )
                rec.updated_at = now_ist()
                changed = True
    elif rec.kind == "rider":
        gross: float | None = None
        partner: PydanticObjectId | None = None
        partner_name: str | None = None
        if rec.trip_id:
            trip = await DeliveryTrip.find_one(DeliveryTrip.trip_id == rec.trip_id)
            if trip is not None:
                gross = trip.delivery_fee
                partner, partner_name = await _partner_info(
                    trip.delivery_partner_id
                )
        elif rec.order_id:
            order = await Order.find_one(Order.order_id == rec.order_id)
            if order is not None:
                gross = order.delivery_fee
                partner, partner_name = await _partner_info(
                    order.delivery_partner_id
                )
        if gross is not None and _r2(gross) != _r2(rec.gross):
            rates = rec.rates or {}
            comm_pct = float(rates.get("rider_commission_percent", 10.0))
            tds_pct = float(rates.get("rider_tds_percent", 0.0))
            rec.gross = _r2(gross)
            rec.delivery_fee = rec.gross
            rec.commission = _r2(rec.gross * comm_pct / 100.0)
            rec.tds = _r2(rec.gross * tds_pct / 100.0)
            rec.net_amount = _r2(rec.gross - rec.commission - rec.tds)
            rec.updated_at = now_ist()
            changed = True
        if partner is not None and rec.partner != partner:
            rec.partner = partner
            rec.partner_name = partner_name
            rec.updated_at = now_ist()
            changed = True
    if changed:
        await rec.save()
    return rec


_last_backfill_at: datetime | None = None


async def backfill_missing(limit: int = 200) -> int:
    """Create records for paid orders made before settlements existed."""
    global _last_backfill_at
    stamp = now_ist()
    if _last_backfill_at is not None and (stamp - _last_backfill_at).total_seconds() < 30:
        return 0
    _last_backfill_at = stamp
    made = 0
    groups = (
        await OrderGroup.find(OrderGroup.payment_status == "paid")
        .sort("-created_at")
        .limit(limit)
        .to_list()
    )
    for group in groups:
        if not group.order_ids:
            continue
        exists = await Settlement.find_one(
            Settlement.key == f"store:{group.order_ids[0]}"
        )
        if exists is None:
            made += len(await ensure_group_settlements(group))
    singles = (
        await Order.find(
            Order.order_type == "app",
            Order.payment_status == "paid",
            Order.group_id == None,  # noqa: E711
        )
        .sort("-created_at")
        .limit(limit)
        .to_list()
    )
    for order in singles:
        if not order.order_id:
            continue
        exists = await Settlement.find_one(
            Settlement.key == f"store:{order.order_id}"
        )
        if exists is None:
            made += len(await ensure_order_settlements(order))
    return made


async def list_settlements(
    *,
    kind: str | None = None,
    status: str | None = None,
    store_id: PydanticObjectId | None = None,
    partner_id: PydanticObjectId | None = None,
    start: datetime | None = None,
    end: datetime | None = None,
    limit: int = 100,
    skip: int = 0,
) -> tuple[list[Settlement], dict]:
    filters = []
    if kind:
        filters.append(Settlement.kind == kind)
    if status:
        filters.append(Settlement.status == status)
    if store_id is not None:
        filters.append(Settlement.store == store_id)
    if partner_id is not None:
        filters.append(Settlement.partner == partner_id)
    if start is not None:
        filters.append(Settlement.created_at >= start)
    if end is not None:
        filters.append(Settlement.created_at <= end)
    query = Settlement.find(*filters) if filters else Settlement.find()
    items = await query.sort("-created_at").skip(skip).limit(limit).to_list()
    items = [await refresh_settlement(item) for item in items]

    all_rows = (
        await (Settlement.find(*filters) if filters else Settlement.find())
        .limit(5000)
        .to_list()
    )
    summary = {
        "records": len(all_rows),
        "store_payable": 0.0,
        "rider_payable": 0.0,
        "sopzy_commission": 0.0,
        "transfer_fees": 0.0,
        "tds": 0.0,
        "pending": 0,
        "paid": 0,
    }
    for row in all_rows:
        if row.status == "pending":
            summary["pending"] += 1
        elif row.status == "paid":
            summary["paid"] += 1
        if row.status == "cancelled":
            continue
        if row.kind == "store":
            summary["store_payable"] = _r2(summary["store_payable"] + row.net_amount)
            summary["sopzy_commission"] = _r2(
                summary["sopzy_commission"] + row.commission + row.commission_gst
            )
            summary["transfer_fees"] = _r2(
                summary["transfer_fees"] + row.transfer_fee + row.transfer_gst
            )
        else:
            summary["rider_payable"] = _r2(summary["rider_payable"] + row.net_amount)
            summary["sopzy_commission"] = _r2(
                summary["sopzy_commission"] + row.commission
            )
            summary["tds"] = _r2(summary["tds"] + row.tds)
    return items, summary


async def mark_paid(
    settlement_id: str, transfer_ref: str | None, notes: str | None
) -> Settlement:
    try:
        rec = await Settlement.get(settlement_id)
    except Exception as exc:
        raise ValueError("Settlement not found") from exc
    if rec is None:
        raise ValueError("Settlement not found")
    if rec.status == "cancelled":
        raise ValueError("Cancelled settlement cannot be paid")
    rec.status = "paid"
    rec.paid_at = now_ist()
    rec.transfer_ref = (transfer_ref or "").strip() or rec.transfer_ref
    if notes:
        rec.notes = notes
    rec.updated_at = now_ist()
    await rec.save()
    return rec
