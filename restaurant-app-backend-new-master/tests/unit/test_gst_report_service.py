from datetime import datetime
from types import SimpleNamespace

from app.services.gst_report_service import _snapshot


def _order(**overrides):
    values = {
        "id": "mongo-id",
        "order_id": "INV-1",
        "created_at": datetime(2026, 10, 27, 12, 0),
        "customer_phone": None,
        "order_type": "pos",
        "order_total": 105.0,
        "subtotal": 100.0,
        "gst_percent": 5.0,
        "gst_amount": 5.0,
        "gst_inclusive": False,
        "gst_exempt": False,
        "taxable_value": 100.0,
        "cgst_amount": 2.5,
        "sgst_amount": 2.5,
        "exempt_amount": 0.0,
        "payment_status": "paid",
    }
    values.update(overrides)
    return SimpleNamespace(**values)


class TestGstSnapshot:
    def test_exclusive_order_uses_snapshot_values(self) -> None:
        row = _snapshot(_order())
        assert row["invoice_number"] == "INV-1"
        assert row["invoice_date"] == "2026-10-27"
        assert row["customer_name"] == "B2C"
        assert row["taxable_value"] == 100.0
        assert row["cgst_amount"] == 2.5
        assert row["sgst_amount"] == 2.5
        assert row["igst_amount"] == 0.0
        assert row["exempt_amount"] == 0.0

    def test_inclusive_legacy_order_splits_taxable_value(self) -> None:
        row = _snapshot(
            _order(
                subtotal=105.0,
                gst_inclusive=True,
                taxable_value=None,
                cgst_amount=None,
                sgst_amount=None,
                exempt_amount=None,
            )
        )
        assert row["taxable_value"] == 100.0
        assert row["cgst_amount"] == 2.5
        assert row["sgst_amount"] == 2.5

    def test_exempt_order_reports_exempt_supply(self) -> None:
        row = _snapshot(
            _order(
                subtotal=50.0,
                gst_percent=0.0,
                gst_amount=0.0,
                gst_exempt=True,
                taxable_value=None,
                cgst_amount=None,
                sgst_amount=None,
                exempt_amount=None,
                order_total=50.0,
            )
        )
        assert row["gst_exempt"] is True
        assert row["taxable_value"] == 0.0
        assert row["exempt_amount"] == 50.0
        assert row["cgst_amount"] == 0.0
        assert row["sgst_amount"] == 0.0
