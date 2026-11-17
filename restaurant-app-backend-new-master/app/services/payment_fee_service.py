"""Customer-facing payment gateway fee gross-up.

The customer pays the gateway fee + GST on top of the order amount so the
gateway settles the full order amount to Sopzy. Example: order 550.00, PG 2%,
GST 18% -> fee 11.27, fee GST 2.03, customer pays 563.30, net 550.00.
"""

from __future__ import annotations


def _r2(value: float | int | None) -> float:
    return round(float(value or 0.0), 2)


def gateway_charge(
    base: float, fee_percent: float, gst_percent: float
) -> dict[str, float]:
    """Return fee, GST, payable total and exact net for a customer payment."""
    base = max(0.0, _r2(base))
    fee_percent = max(0.0, float(fee_percent or 0.0))
    gst_percent = max(0.0, float(gst_percent or 0.0))
    if base <= 0 or fee_percent <= 0:
        return {
            "base": base,
            "fee_percent": fee_percent,
            "fee": 0.0,
            "gst_percent": gst_percent,
            "fee_gst": 0.0,
            "payable_total": base,
            "net": base,
        }

    rate = fee_percent / 100.0
    gst_rate = gst_percent / 100.0
    denominator = 1.0 - rate * (1.0 + gst_rate)
    if denominator <= 0:
        raise ValueError("Payment gateway fee is too high")

    total = _r2(base / denominator)
    fee = 0.0
    fee_gst = 0.0
    for _ in range(8):
        fee = _r2(total * rate)
        fee_gst = _r2(fee * gst_rate)
        corrected = _r2(base + fee + fee_gst)
        if corrected == total:
            break
        total = corrected

    return {
        "base": base,
        "fee_percent": round(fee_percent, 2),
        "fee": fee,
        "gst_percent": round(gst_percent, 2),
        "fee_gst": fee_gst,
        "payable_total": _r2(base + fee + fee_gst),
        "net": _r2(base),
    }
