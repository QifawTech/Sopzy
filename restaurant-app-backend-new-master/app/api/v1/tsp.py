from datetime import datetime
import logging

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from app.api.dependencies import get_current_store_admin, require_roles
from app.core.config import get_settings, now_ist
from app.models.database import HallBill, Order, Store, TspPayment, User
from app.services import tsp_service
from app.services.order_service import _broadcast_order_event

logger = logging.getLogger(__name__)

router = APIRouter()


class TspPayIn(BaseModel):
    kind: str
    ref_id: str
    store_id: str
    amount: float | None = None


async def _resolve_target(kind: str, ref_id: str, store_id: str):
    from beanie import PydanticObjectId

    store = None
    if PydanticObjectId.is_valid(store_id):
        store = await Store.get(store_id)
    if store is None:
        store = await Store.find_one(Store.store_id == store_id)
    if store is None:
        from fastapi import HTTPException

        raise HTTPException(status_code=404, detail="Store not found")
    if kind in ("pos", "app"):
        order = await Order.find_one(Order.order_id == ref_id)
        if order is None and PydanticObjectId.is_valid(ref_id):
            order = await Order.get(ref_id)
        if order is None:
            from fastapi import HTTPException

            raise HTTPException(status_code=404, detail="Order not found")
        amount = (
            float(order.payable_total or order.order_total or 0)
            if kind == "app"
            else float(order.order_total or 0)
        )
        return store, order, amount
    bill = None
    if PydanticObjectId.is_valid(ref_id):
        bill = await HallBill.get(ref_id)
    if bill is None:
        bill = await HallBill.find_one(HallBill.token == ref_id)
    if bill is None:
        from fastapi import HTTPException

        raise HTTPException(status_code=404, detail="Bill not found")
    return store, bill, float(bill.total or 0)


@router.post("/tsp/pay")
async def tsp_pay(
    data: TspPayIn,
    current_user: User = Depends(get_current_store_admin),
) -> dict:
    """Dynamic QR / checkout link. POS -> store MID. App/hall -> platform MID."""
    from fastapi import HTTPException

    if data.kind not in ("pos", "app", "hall"):
        raise HTTPException(status_code=400, detail="Bad kind")
    store, target, amount = await _resolve_target(
        data.kind, data.ref_id, data.store_id
    )
    settings = get_settings()
    if data.kind == "pos":
        if not store.auto_qr or not store.phonepe_mid:
            raise HTTPException(status_code=400, detail="Manual flow")
        mid = store.phonepe_mid
    else:
        if not settings.phonepe_tsp_platform_mid:
            raise HTTPException(status_code=400, detail="Platform pay off")
        mid = settings.phonepe_tsp_platform_mid
    if amount < 1:
        raise HTTPException(status_code=400, detail="Bad amount")
    ref = (
        target.order_id
        if isinstance(target, Order) and target.order_id
        else str(target.id)
    )
    charge = round(float(data.amount) if data.amount else amount, 2)
    if charge < 1:
        raise HTTPException(status_code=400, detail="Bad amount")
    base_ref = f"TSP-{data.kind.upper()}-{ref}".replace(" ", "-")[:50]
    rec = await TspPayment.find_one(TspPayment.ref == base_ref)
    if rec is not None and rec.state == "COMPLETED":
        raise HTTPException(status_code=400, detail="Already paid")
    # Live link exists AND same amount: reuse it.
    # Cart changed since -> fresh checkout, else money mismatch.
    if (
        rec is not None
        and rec.state == "PENDING"
        and rec.redirect_url
        and abs(float(rec.amount or 0) - charge) < 0.005
    ):
        return {"redirect_url": rec.redirect_url, "ref": base_ref}
    # No usable link: fresh attempt gets its own ref (gateway kills dupes).
    attempt = await TspPayment.find(
        {"ref": {"$regex": f"^{base_ref}(-R|$)"}}
    ).count()
    merchant_order_id = base_ref if attempt == 0 else f"{base_ref}-R{attempt + 1}"
    redirect = f"{settings.frontend_app_url}/tsp-return?ref={merchant_order_id}"
    pay = await tsp_service.create_payment(
        merchant_order_id, round(charge * 100), mid, redirect
    )
    # One order, one QR. Re-confirm reuses the live link.
    # Failed links refresh (old ones expire).
    now = now_ist()
    rec = await TspPayment.find_one(TspPayment.ref == merchant_order_id)
    if rec is None:
        rec = TspPayment(
            ref=merchant_order_id,
            kind=data.kind,
            store=store.id,
            amount=charge,
            mid=mid,
            state="PENDING",
            redirect_url=pay["redirect_url"],
            pg_order_id=pay.get("order_id") or "",
            created_at=now,
            updated_at=now,
        )
        await rec.insert()
    else:
        if not rec.redirect_url or rec.state == "FAILED":
            rec.redirect_url = pay["redirect_url"]
        if pay.get("order_id"):
            rec.pg_order_id = pay["order_id"]
        rec.state = "PENDING"
        rec.amount = charge
        rec.updated_at = now
        await rec.save()
    return {
        "redirect_url": rec.redirect_url,
        "ref": merchant_order_id,
        "pg_order_id": rec.pg_order_id,
    }


async def _mark_paid(ref: str) -> str:
    """Source of truth: gateway status. Returns state.
    Any live attempt COMPLETED pays the order (mock lands where it lands)."""
    rec = await TspPayment.find_one(TspPayment.ref == ref)
    base = ref.split("-R")[0]
    if rec is None:
        rec = await TspPayment.find_one(TspPayment.ref == base)
    if rec is None:
        return "UNKNOWN"
    state = await tsp_service.payment_status(rec.ref, rec.mid)
    # Sweep siblings: any COMPLETED attempt counts.
    if state != "COMPLETED":
        sibs = await TspPayment.find(
            {"ref": {"$regex": f"^{base}(-R|$)"}}
        ).to_list()
        for s in sibs:
            if s.state == "COMPLETED":
                state = "COMPLETED"
                rec = s
                break
        else:
            for s in sibs:
                try:
                    st = await tsp_service.payment_status(s.ref, s.mid)
                except Exception:
                    continue
                s.state = st
                s.updated_at = now_ist()
                await s.save()
                if st == "COMPLETED":
                    state = "COMPLETED"
                    rec = s
                    break
    rec.state = state
    rec.updated_at = now_ist()
    await rec.save()
    logger.info("TSP poll ref=%s gateway=%s", ref, state)
    if state != "COMPLETED":
        return state
    if rec.kind in ("pos", "app"):
        clean = ref.split("-R")[0]
        order = await Order.find_one(Order.order_id == clean.replace(
            f"TSP-{rec.kind.upper()}-", ""
        ))
        logger.info(
            "TSP mark ref=%s order=%s",
            ref, order.order_id if order else None,
        )
        if order is None and rec.kind == "app":
            order = await Order.find_one(Order.order_id == ref)
        if order is not None and order.payment_status != "paid":
            order.payment_status = "paid"
            await order.save()
            # Coupons burn on real payment, not on order tap.
            for code_attr in ("coupon_code", "delivery_coupon_code"):
                code = getattr(order, code_attr, None)
                if code:
                    from app.models.database import Coupon

                    coupon = await Coupon.find_one(Coupon.code == code)
                    if coupon is not None and coupon.status == "unused":
                        from app.services.coupon_service import burn_coupon

                        await burn_coupon(coupon, order)
            from app.services.wallet_service import issue_for_order

            await issue_for_order(order)
            await _broadcast_order_event(order, "payment_updated")
    elif rec.kind == "app_cart":
        # Customer app UPI first: cart was parked. Birth the order now, once.
        from app.models.database import Order as _AppOrder

        p = rec.payload or {}
        if p.get("order_ids_born"):
            for oid in p["order_ids_born"]:
                o = await _AppOrder.find_one(_AppOrder.order_id == oid)
                if o is not None and o.payment_status != "paid":
                    o.payment_status = "paid"
                    o.transaction_id = o.transaction_id or rec.ref
                    o.updated_at = now_ist()
                    await o.save()
                    await _broadcast_order_event(o, "payment_updated")
                if o is not None and o.payment_status == "paid":
                    try:
                        from app.services.settlement_service import (
                            ensure_order_settlements as _settle,
                        )

                        await _settle(o)
                    except Exception:
                        logger.exception("Settlement failed order=%s", o.order_id)
            return state
        if not isinstance(p.get("order"), dict):
            return state
        fresh = await TspPayment.find_one(TspPayment.ref == rec.ref)
        if fresh is not None:
            rec = fresh
            p = rec.payload or {}
        if p.get("order_ids_born"):
            return state
        if not isinstance(p.get("order"), dict):
            return state
        order = _AppOrder(**p["order"])
        if not order.order_id:
            from app.services.order_service import _next_order_number as _app_num

            store = await Store.get(order.store) if order.store else None
            if store is None:
                return state
            order.order_id = await _app_num(store, app=True)
        order.payment_status = "paid"
        order.transaction_id = order.transaction_id or rec.ref
        order.upi_amount = round(float(order.order_total or 0), 2)
        order.created_at = order.created_at or now_ist()
        order.updated_at = now_ist()
        try:
            await order.insert()
        except Exception:
            existing = await _AppOrder.find_one(_AppOrder.order_id == order.order_id)
            if existing is None:
                raise
            order = existing
        try:
            if order.payment_status != "paid":
                order.payment_status = "paid"
                await order.save()
        except Exception:
            pass
        # Coupons burn on real payment. Stale/invalid codes drop, order stands.
        try:
            from app.models.database import Coupon
            from app.services.coupon_service import burn_coupon as _burn

            for code in (order.coupon_code, order.delivery_coupon_code):
                if not code:
                    continue
                coupon = await Coupon.find_one(Coupon.code == code)
                if coupon is not None and coupon.status == "unused":
                    await _burn(coupon, order)
        except Exception:
            logger.exception("TSP app_cart coupon burn failed ref=%s", ref)
        # Wallet applies now (capped by real balance), like the cash path.
        try:
            from app.models.database import User as _AppUser
            from app.services.wallet_service import apply_wallet as _apply

            uid = str(p.get("user") or "")
            if p.get("requested_wallet"):
                customer = await _AppUser.get(uid) if uid else None
                if customer is not None:
                    applied = await _apply(
                        customer, min(float(p["requested_wallet"]), float(order.order_total or 0)), order
                    )
                    if applied > 0:
                        order.wallet_amount = applied
                        order.order_total = round(max(0.0, float(order.order_total or 0) - applied), 2)
                        order.amount_collected = order.order_total
                        order.upi_amount = order.order_total
                        await order.save()
        except Exception:
            logger.exception("TSP app_cart wallet failed ref=%s", ref)
        try:
            from app.services.wallet_service import issue_for_order as _issue

            await _issue(order)
        except Exception:
            logger.exception("TSP app_cart scratch failed ref=%s", ref)
        rec.payload["order"] = order.order_id or ""
        rec.payload["order_ids_born"] = [order.order_id or ""]
        await rec.save()
        await _broadcast_order_event(order, "new_order")
        await _broadcast_order_event(order, "payment_updated")
        try:
            from app.services.settlement_service import (
                ensure_order_settlements as _settle,
            )

            fresh_order = await _AppOrder.find_one(
                _AppOrder.order_id == order.order_id
            )
            if fresh_order is not None:
                await _settle(fresh_order)
        except Exception:
            logger.exception("Settlement failed order=%s", order.order_id)
    elif rec.kind == "app_group":
        from app.services.multi_store_service import birth_group_payment

        await birth_group_payment(rec)
    elif rec.kind == "shop":
        # Scanner UPI for cafe / restaurant. Order born once, never twin.
        from app.models.database import Order as _ShopOrder
        from app.models.database import RestaurantService as _RSvc
        from app.services.order_service import (
            StoreChargeConfig as _SCC,
            _broadcast_order_event as _bcast,
            _next_order_number as _next_num,
            compute_order_charges as _charges,
        )

        p = rec.payload or {}
        born = p.get("order_ids_born") or ([p["order"]] if p.get("order") else [])
        if born:
            for oid in born:
                o = await _ShopOrder.find_one(_ShopOrder.order_id == oid)
                if o is not None and o.payment_status != "paid":
                    o.payment_status = "paid"
                    o.payment_method = "upi"
                    o.upi_amount = round(float(o.order_total or 0), 2)
                    o.updated_at = now_ist()
                    await o.save()
                    await _bcast(o, "payment_updated")
            return state
        if p.get("order_ids"):
            # Restaurant Pay Now: whole table tab in one payment.
            fresh = await TspPayment.find_one(TspPayment.ref == rec.ref)
            if fresh is not None:
                rec = fresh
                p = rec.payload or {}
            if p.get("order_ids_born"):
                return state
            paid_ids: list[str] = []
            for oid in p.get("order_ids", []):
                o = await _ShopOrder.find_one(_ShopOrder.order_id == oid)
                if o is None or o.payment_status == "paid":
                    continue
                o.payment_status = "paid"
                o.payment_method = "upi"
                o.upi_amount = round(float(o.order_total or 0), 2)
                o.updated_at = now_ist()
                await o.save()
                await _bcast(o, "payment_updated")
                paid_ids.append(o.order_id or "")
            rec.payload["order_ids_born"] = paid_ids
            await rec.save()
            return state
        if p.get("lines"):
            # Cafe one-shot: cart was parked. Birth the order now.
            fresh = await TspPayment.find_one(TspPayment.ref == rec.ref)
            if fresh is not None:
                rec = fresh
                p = rec.payload or {}
            if p.get("order") or p.get("order_ids_born"):
                return state
            store = await Store.get(rec.store) if rec.store else None
            if store is None:
                return state
            items = [
                {
                    "item_id": str(ln.get("item_id")),
                    "item_name": str(ln.get("item_name")),
                    "item_price": float(ln.get("item_price") or 0),
                    "quantity": int(ln.get("quantity") or 0),
                    "row_total": round(float(ln.get("item_price") or 0) * int(ln.get("quantity") or 0), 2),
                    **({"variant": ln["variant"]} if ln.get("variant") else {}),
                    **({"addons": ln["addons"]} if ln.get("addons") else {}),
                }
                for ln in p.get("lines", [])
                if int(ln.get("quantity") or 0) > 0
            ]
            if not items:
                return state
            subtotal = round(sum(i["row_total"] for i in items), 2)
            cfg = _SCC.model_validate(store, from_attributes=True)
            ch = _charges(subtotal, cfg, None)
            svc = None
            if store.type == "restaurant" and (p.get("table_number") or "").strip():
                svc = _RSvc(method="dine_in", table_number=(p.get("table_number") or "").strip())
            elif store.type == "cafe":
                svc = _RSvc(method="dine_in")
            order = _ShopOrder(
                store=store.id,
                items=items,  # type: ignore[arg-type]
                subtotal=ch.subtotal,
                delivery_fee=ch.delivery_fee,
                gst_percent=ch.gst_percent,
                gst_amount=ch.gst_amount,
                gst_inclusive=ch.gst_inclusive,
                gst_exempt=ch.gst_exempt,
                taxable_value=ch.taxable_value,
                cgst_amount=ch.cgst_amount,
                sgst_amount=ch.sgst_amount,
                exempt_amount=ch.exempt_amount,
                order_total=ch.order_total,
                payment_method="upi",
                status="confirmed",
                order_type="website",
                customer_phone=(p.get("customer_phone") or "") or None,
                restaurant_service=svc,
                payment_status="paid",
                upi_amount=ch.order_total,
                created_at=now_ist(),
                updated_at=now_ist(),
            )
            order.order_id = await _next_num(store, app=False)
            try:
                await order.insert()
            except Exception:
                existing = await _ShopOrder.find_one(_ShopOrder.order_id == order.order_id)
                if existing is None:
                    raise
                order = existing
            rec.payload["order"] = order.order_id or ""
            rec.payload["order_ids_born"] = [order.order_id or ""]
            await rec.save()
            await _bcast(order, "new_order")
            await _bcast(order, "payment_updated")
    else:
        from beanie import PydanticObjectId
        from datetime import datetime

        from app.core.config import now_ist as _now

        bill = None
        # One payment = one token. Reuse born bill, never twin.
        bid0 = (rec.payload or {}).get("bill")
        if bid0 and PydanticObjectId.is_valid(str(bid0)):
            bill = await HallBill.get(str(bid0))
        stripped = ref.replace("TSP-HALL-", "").split("-R")[0]
        if bill is None and PydanticObjectId.is_valid(stripped):
            bill = await HallBill.get(stripped)
        if bill is None:
            bill = await HallBill.find_one(HallBill.token == stripped)
        if bill is None:
            bill = await HallBill.find_one(HallBill.token == ref)
        if bill is None:
            # Another poll may have just born it. Reload, reuse.
            fresh = await TspPayment.find_one(TspPayment.ref == rec.ref)
            if fresh is not None:
                rec = fresh
                bid = (rec.payload or {}).get("bill")
                if bid and PydanticObjectId.is_valid(str(bid)):
                    bill = await HallBill.get(str(bid))
        if bill is None and (rec.payload or {}).get("lines") and not (rec.payload or {}).get("bill"):
            # Scanner UPI: cart was parked. Birth the bill now.
            from beanie import PydanticObjectId as _POID

            p = rec.payload
            hall = await Store.get(PydanticObjectId(p["hall"]))
            if hall is None:
                return state
            from app.api.v1.foodcourt import next_hall_token

            token = await next_hall_token(hall.id)
            clean_lines = []
            for ln in p["lines"]:
                try:
                    clean_lines.append({**ln, "store": _POID(str(ln.get("store")))})
                except Exception:
                    continue
            if not clean_lines:
                return state
            bill = HallBill(
                hall=hall.id,
                token=token,
                lines=clean_lines,  # type: ignore[arg-type]
                total=round(float(p.get("total") or 0), 2),
                payment_method="upi",
                payment_status="paid",
                upi_amount=round(float(p.get("total") or 0), 2),
                source="scanner",
                created_at=_now(),
            )
            await bill.insert()
            rec.payload["bill"] = str(bill.id)
            await rec.save()
        if bill is not None and bill.payment_status != "paid":
            bill.payment_status = "paid"
            if bill.payment_method == "cash":
                bill.cash_amount = round(bill.total, 2)
            else:
                bill.upi_amount = round(bill.total, 2)
            await bill.save()
    return state


@router.get("/tsp/status/{ref}")
async def tsp_status(
    ref: str,
    current_user: User = Depends(get_current_store_admin),
) -> dict:
    return {"ref": ref, "state": await _mark_paid(ref)}


@router.post("/tsp/webhook")
async def tsp_webhook(request: Request) -> dict:
    """PhonePe calls us. We trust nothing: re-check via status API."""
    try:
        body = await request.json()
    except Exception:
        return {"ok": False}
    ref = (
        body.get("merchantOrderId")
        or body.get("payload", {}).get("originalMerchantOrderId", "")
        if isinstance(body, dict)
        else ""
    )
    if ref:
        await _mark_paid(ref)
    return {"ok": True}


@router.post("/customer/tsp-pay")
async def customer_tsp_pay(
    data: dict,
    current_user: User = Depends(require_roles("customer")),
) -> dict:
    """App checkout via platform MID. Order must be mine + unpaid."""
    from fastapi import HTTPException

    from app.core.config import get_settings as _gs

    if not _gs().phonepe_tsp_platform_mid:
        raise HTTPException(status_code=400, detail="Online pay off")
    order_id = str(data.get("order_id") or "")
    order = await Order.find_one(Order.order_id == order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if str(order.user_id) != str(current_user.id):
        raise HTTPException(status_code=403, detail="Not your order")
    if order.payment_status == "paid":
        return {"state": "COMPLETED", "redirect_url": ""}
    settings = _gs()
    ref = f"TSP-APP-{order.order_id}".replace(" ", "-")[:60]
    redirect = f"{settings.frontend_app_url}/tsp-return?ref={ref}"
    amount = round(float(order.payable_total or order.order_total or 0), 2)
    pay = await tsp_service.create_payment(
        ref, round(amount * 100),
        settings.phonepe_tsp_platform_mid, redirect,
    )
    now = now_ist()
    rec = await TspPayment.find_one(TspPayment.ref == ref)
    if rec is None:
        await TspPayment(
            ref=ref, kind="app",
            store=order.store, amount=amount,
            mid=settings.phonepe_tsp_platform_mid, state="PENDING",
            created_at=now, updated_at=now,
        ).insert()
    return {"redirect_url": pay["redirect_url"], "ref": ref}


@router.get("/customer/tsp-status/{ref}")
async def customer_tsp_status(
    ref: str,
    current_user: User = Depends(require_roles("customer")),
) -> dict:
    return {"ref": ref, "state": await _mark_paid(ref)}


@router.get("/customer/tsp-group/{ref}")
async def customer_tsp_group(
    ref: str,
    current_user: User = Depends(require_roles("customer")),
) -> dict:
    from fastapi import HTTPException

    rec = await TspPayment.find_one(TspPayment.ref == ref)
    if rec is None or rec.state != "COMPLETED":
        raise HTTPException(status_code=404, detail="Not paid yet")
    if str((rec.payload or {}).get("user") or "") != str(current_user.id):
        raise HTTPException(status_code=403, detail="Not your payment")
    p = rec.payload or {}
    if not p.get("group_id"):
        raise HTTPException(status_code=404, detail="Order group not found")
    return {
        "group_id": p["group_id"],
        "order_ids": p.get("order_ids_born") or p.get("order_ids") or [],
    }


@router.get("/tsp/guest-status/{ref}")
async def guest_tsp_status(ref: str) -> dict:
    """Public: state letters only, no money data."""
    rec = await TspPayment.find_one(TspPayment.ref == ref)
    if rec is None:
        return {"ref": ref, "state": "UNKNOWN", "hall": "", "store": ""}
    return {
        "ref": ref,
        "state": await _mark_paid(ref),
        "hall": str(rec.store) if rec.kind == "hall" else "",
        "store": str(rec.store) if rec.kind in ("shop", "app_cart") else "",
    }


@router.get("/tsp/guest-bill/{ref}")
async def guest_bill_by_ref(ref: str) -> dict:
    """Token for a paid checkout. Nothing until COMPLETED."""
    from fastapi import HTTPException

    rec = await TspPayment.find_one(TspPayment.ref == ref)
    if rec is None or rec.state != "COMPLETED":
        raise HTTPException(status_code=404, detail="Not paid yet")
    bill = None
    bid = (rec.payload or {}).get("bill")
    if bid:
        from beanie import PydanticObjectId as _QOID

        if _QOID.is_valid(str(bid)):
            bill = await HallBill.get(str(bid))
    if bill is None:
        bill = await HallBill.find_one(HallBill.token == ref.replace("TSP-HALLC-", "").split("-R")[0])
    if bill is None:
        from beanie import PydanticObjectId

        stripped = ref.replace("TSP-HALL-", "").split("-R")[0]
        if PydanticObjectId.is_valid(stripped):
            bill = await HallBill.get(stripped)
    if bill is None:
        raise HTTPException(status_code=404, detail="Bill not found")
    return {"token": bill.token, "total": bill.total, "hall": str(bill.hall)}


@router.get("/tsp/config/{store_id}")
async def tsp_config(
    store_id: str,
    current_user: User = Depends(get_current_store_admin),
) -> dict:
    """Toggle state for Account page. No secrets leave here."""
    from beanie import PydanticObjectId

    store = None
    if PydanticObjectId.is_valid(store_id):
        store = await Store.get(store_id)
    if store is None:
        store = await Store.find_one(Store.store_id == store_id)
    if store is None:
        from fastapi import HTTPException

        raise HTTPException(status_code=404, detail="Store not found")
    return {"auto_qr": bool(store.auto_qr), "mid_set": bool(store.phonepe_mid)}
