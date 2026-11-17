from datetime import date, datetime, time
from typing import Any

from beanie import PydanticObjectId
from fastapi import HTTPException

from app.models.database import Order, Store

EXCLUDED_STATUSES = {"cancelled", "rejected"}


def _money(value: Any) -> float:
    return round(float(value or 0.0), 2)


def _store_info(store: Store) -> dict[str, Any]:
    return {
        "id": str(store.id),
        "name": store.name,
        "gstin": store.gstin,
        "address": store.address,
        "phone": store.phone,
    }


def _snapshot(order: Order) -> dict[str, Any]:
    subtotal = _money(order.subtotal)
    gst = _money(order.gst_amount)
    inclusive = bool(order.gst_inclusive)
    exempt = bool(order.gst_exempt)

    if order.taxable_value is not None:
        taxable = _money(order.taxable_value)
    elif exempt:
        taxable = 0.0
    elif inclusive:
        taxable = _money(subtotal - gst)
    else:
        taxable = subtotal

    if order.exempt_amount is not None:
        exempt_amount = _money(order.exempt_amount)
    else:
        exempt_amount = subtotal if exempt else 0.0

    cgst = (
        _money(order.cgst_amount) if order.cgst_amount is not None else _money(gst / 2)
    )
    sgst = (
        _money(order.sgst_amount)
        if order.sgst_amount is not None
        else _money(gst - cgst)
    )

    return {
        "invoice_number": order.order_id or str(order.id),
        "invoice_date": order.created_at.date().isoformat() if order.created_at else "",
        "customer_name": order.customer_phone or "B2C",
        "customer_gstin": "",
        "order_type": order.order_type,
        "invoice_value": _money(order.order_total),
        "taxable_value": taxable,
        "gst_rate": _money(order.gst_percent),
        "cgst_amount": cgst,
        "sgst_amount": sgst,
        "igst_amount": 0.0,
        "exempt_amount": exempt_amount,
        "gst_inclusive": inclusive,
        "gst_exempt": exempt,
        "payment_status": order.payment_status,
    }


async def _load(
    store_id: str, start_date: date, end_date: date
) -> tuple[Store, list[Order]]:
    if start_date > end_date:
        raise HTTPException(
            status_code=400, detail="Start date must be before end date"
        )
    try:
        oid = PydanticObjectId(store_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid store id") from None
    store = await Store.get(oid)
    if store is None:
        raise HTTPException(status_code=404, detail="Store not found")

    start_dt = datetime.combine(start_date, time.min)
    end_dt = datetime.combine(end_date, time.max)
    orders = (
        await Order.find(
            Order.store == oid,
            Order.created_at >= start_dt,
            Order.created_at <= end_dt,
        )
        .sort("+created_at")
        .to_list()
    )
    return store, [o for o in orders if (o.status or "") not in EXCLUDED_STATUSES]


def _period(start_date: date, end_date: date) -> dict[str, str]:
    return {"start_date": start_date.isoformat(), "end_date": end_date.isoformat()}


async def build_gstr1(
    store_id: str, start_date: date, end_date: date
) -> dict[str, Any]:
    store, orders = await _load(store_id, start_date, end_date)
    rows = [_snapshot(order) for order in orders]
    totals = {
        "invoices": len(rows),
        "invoice_value": _money(sum(r["invoice_value"] for r in rows)),
        "taxable_value": _money(sum(r["taxable_value"] for r in rows)),
        "cgst_amount": _money(sum(r["cgst_amount"] for r in rows)),
        "sgst_amount": _money(sum(r["sgst_amount"] for r in rows)),
        "igst_amount": 0.0,
        "exempt_amount": _money(sum(r["exempt_amount"] for r in rows)),
    }
    return {
        "report": "GSTR-1",
        "store": _store_info(store),
        "period": _period(start_date, end_date),
        "rows": rows,
        "totals": totals,
    }


async def build_gstr3b(
    store_id: str, start_date: date, end_date: date
) -> dict[str, Any]:
    store, orders = await _load(store_id, start_date, end_date)
    rows = [_snapshot(order) for order in orders]

    grouped: dict[tuple[float, bool], dict[str, Any]] = {}
    for row in rows:
        key = (row["gst_rate"], row["gst_exempt"])
        bucket = grouped.setdefault(
            key,
            {
                "gst_rate": row["gst_rate"],
                "gst_exempt": row["gst_exempt"],
                "invoices": 0,
                "invoice_value": 0.0,
                "taxable_value": 0.0,
                "cgst_amount": 0.0,
                "sgst_amount": 0.0,
                "exempt_amount": 0.0,
            },
        )
        bucket["invoices"] += 1
        for field in (
            "invoice_value",
            "taxable_value",
            "cgst_amount",
            "sgst_amount",
            "exempt_amount",
        ):
            bucket[field] = _money(bucket[field] + row[field])

    rate_wise = sorted(grouped.values(), key=lambda r: (r["gst_exempt"], r["gst_rate"]))
    summary = {
        "invoices": len(rows),
        "invoice_value": _money(sum(r["invoice_value"] for r in rows)),
        "taxable_value": _money(sum(r["taxable_value"] for r in rows)),
        "cgst_amount": _money(sum(r["cgst_amount"] for r in rows)),
        "sgst_amount": _money(sum(r["sgst_amount"] for r in rows)),
        "igst_amount": 0.0,
        "exempt_amount": _money(sum(r["exempt_amount"] for r in rows)),
    }
    summary["tax_payable"] = _money(summary["cgst_amount"] + summary["sgst_amount"])

    return {
        "report": "GSTR-3B",
        "store": _store_info(store),
        "period": _period(start_date, end_date),
        "summary": summary,
        "rate_wise": rate_wise,
    }
