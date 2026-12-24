from datetime import UTC, datetime
from typing import Literal, Union

from fastapi import APIRouter, Depends, HTTPException
from beanie import PydanticObjectId
from beanie.operators import In

from app.api.dependencies import require_roles
from app.models.database import MenuItem, Order, OrderItem, PaymentConfig, Store, User
from app.models.schemas import (
    CafeAddItemsRequest,
    CafeCollectPaymentRequest,
    CafeCollectPaymentResponse,
    CafeGetBillRequest,
    CafeGetBillCashResponse,
    CafeGetBillUpiQrResponse,
    CafeHoldRequest,
    CafeOrderBillResponse,
    CafeOrderListItem,
    CafeUpdateOrderRequest,
)
from app.services.order_service import _broadcast_order_event, apply_bill_offers

router = APIRouter()

QR_EXPIRY_SECONDS = 300


def _apply_gst(order: Order, subtotal: float, store: Store | None) -> None:
    if store is None or not store.gst_enabled:
        order.gst_percent = 0
        order.gst_amount = 0
        order.gst_inclusive = False
        order.gst_exempt = False
        order.taxable_value = round(subtotal, 2)
        order.cgst_amount = 0
        order.sgst_amount = 0
        order.exempt_amount = 0
        return
    if store.gst_exempt:
        order.gst_percent = 0
        order.gst_amount = 0
        order.gst_inclusive = False
        order.gst_exempt = True
        order.taxable_value = 0
        order.cgst_amount = 0
        order.sgst_amount = 0
        order.exempt_amount = round(subtotal, 2)
        return
    order.gst_percent = store.gst_percent or 0
    if store.gst_inclusive:
        gst = (
            round(subtotal * (order.gst_percent / (100 + order.gst_percent)), 2)
            if order.gst_percent > 0
            else 0
        )
        order.gst_amount = gst
        order.gst_inclusive = True
        order.subtotal = round(subtotal - gst, 2)
        order.taxable_value = order.subtotal
    else:
        gst = round(subtotal * order.gst_percent / 100, 2)
        order.gst_amount = gst
        order.gst_inclusive = False
        order.taxable_value = round(subtotal, 2)
    order.gst_exempt = False
    order.cgst_amount = round(gst / 2, 2)
    order.sgst_amount = round(gst - order.cgst_amount, 2)
    order.exempt_amount = 0



async def _get_cafe_order(order_id: str, current_user: User) -> Order:
    order: Order | None = None
    try:
        oid = PydanticObjectId(order_id)
        order = await Order.get(oid)
    except Exception:
        order = await Order.find_one(Order.order_id == order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    if current_user.role == "store_admin":
        if not current_user.store or str(current_user.store) != str(order.store):
            raise HTTPException(status_code=403, detail="Not authorized for this order")
    elif current_user.role in ("captain", "kot"):
        if not current_user.store or str(current_user.store) != str(order.store):
            raise HTTPException(status_code=403, detail="Not authorized for this order")

    store = await Store.find_one(Store.id == order.store)
    if store is None or store.type not in ("cafe", "tea_shop"):
        raise HTTPException(
            status_code=400,
            detail="This endpoint is only available for cafe and tea shop type stores",
        )
    return order


async def _get_cafe_store(current_user: User) -> Store:
    store_id = current_user.store
    if not store_id:
        raise HTTPException(status_code=403, detail="No store assigned")
    try:
        store = await Store.find_one(Store.id == PydanticObjectId(store_id))
    except Exception:
        store = None
    if store is None or store.type not in ("cafe", "tea_shop"):
        raise HTTPException(
            status_code=400,
            detail="This endpoint is only available for cafe and tea shop type stores",
        )
    return store


@router.get("/orders", response_model=list[CafeOrderListItem])
async def list_cafe_orders(
    current_user: User = Depends(
        require_roles("store_admin", "captain", "kot", "super_admin")
    ),
) -> list[CafeOrderListItem]:
    store = await _get_cafe_store(current_user)

    orders = await Order.find(
        Order.store == store.id,
        In(Order.status, ["pending", "held"]),
    ).sort(-Order.created_at).to_list()

    taken_by_ids = {o.taken_by for o in orders if o.taken_by}
    users = {}
    if taken_by_ids:
        from bson import ObjectId
        fetched = await User.find(In(User.id, [ObjectId(tid) for tid in taken_by_ids])).to_list()
        users = {str(u.id): (u.name or u.username) for u in fetched}

    result = []
    for o in orders:
        taken_by_id = str(o.taken_by) if o.taken_by else None
        result.append(CafeOrderListItem(
            order_id=str(o.order_id or o.id),
            store=str(o.store),
            order_total=o.order_total,
            status=o.status,
            payment_status=o.payment_status,
            order_type=o.order_type,
            taken_by=taken_by_id,
            taken_by_name=users.get(taken_by_id) if taken_by_id else None,
            items_count=len(o.items),
            created_at=o.created_at,
            held_at=o.held_at,
            dynamic_qr_string=o.dynamic_qr_string,
            amount_collected=o.amount_collected,
            balance_returned=o.balance_returned,
            collected_at=o.collected_at,
            cash_amount=o.cash_amount,
            upi_amount=o.upi_amount,
            is_split_payment=o.is_split_payment,
            payment_method=o.payment_method,
            customer_phone=o.customer_phone,
        ))
    return result


@router.post("/orders/{order_id}/add-items", response_model=Order)
async def add_items_to_order(
    order_id: str,
    payload: CafeAddItemsRequest,
    current_user: User = Depends(
        require_roles("store_admin", "captain", "kot", "super_admin")
    ),
) -> Order:
    order = await _get_cafe_order(order_id, current_user)

    if order.status not in ("pending", "held"):
        raise HTTPException(
            status_code=400,
            detail=f"Cannot add items to order with status '{order.status}'",
        )

    for item_data in payload.items:
        item_id = item_data.get("item_id", "")
        item_name = item_data.get("item_name", "Unknown")
        item_price = float(item_data.get("item_price", 0))
        quantity = int(item_data.get("quantity", 1))
        row_total = float(item_data.get("row_total", item_price * quantity))

        menu_item: MenuItem | None = None
        try:
            menu_item = await MenuItem.get(PydanticObjectId(item_id))
        except Exception:
            pass

        new_item = OrderItem(
            item_id=item_id,
            item_name=menu_item.name if menu_item else item_name,
            item_price=item_price,
            quantity=quantity,
            row_total=row_total,
        )
        order.items.append(new_item)

    subtotal = sum(it.row_total for it in order.items)
    order.subtotal = subtotal

    config_store = await Store.find_one(Store.id == order.store)
    _apply_gst(order, subtotal, config_store)
    order.order_total = round(
        float(order.subtotal or subtotal)
        + float(order.gst_amount or 0)
        + float(order.delivery_fee or 0),
        2,
    )

    order.updated_at = datetime.now(UTC)
    await order.save()
    return order


@router.get("/orders/{order_id}/bill", response_model=CafeOrderBillResponse)
async def get_cafe_bill(
    order_id: str,
    current_user: User = Depends(
        require_roles("store_admin", "captain", "kot", "super_admin")
    ),
) -> CafeOrderBillResponse:
    order = await _get_cafe_order(order_id, current_user)
    return CafeOrderBillResponse(
        order_id=str(order.order_id or order.id),
        order_total=order.order_total,
        amount_collected=order.amount_collected,
        balance_returned=order.balance_returned,
        payment_status=order.payment_status,
        status=order.status,
    )


@router.post("/orders/{order_id}/get-bill")
async def get_bill(
    order_id: str,
    payload: CafeGetBillRequest,
    current_user: User = Depends(
        require_roles("store_admin", "captain", "kot", "super_admin")
    ),
) -> Union[CafeGetBillUpiQrResponse, CafeGetBillCashResponse]:
    order = await _get_cafe_order(order_id, current_user)

    if order.status in ("cancelled", "rejected", "delivered", "paid"):
        raise HTTPException(
            status_code=400,
            detail=f"Cannot generate bill for {order.status} order",
        )
    if order.payment_status == "paid":
        raise HTTPException(status_code=400, detail="Order is already paid")

    if payload.payment_method == "upi_qr":
        config = await PaymentConfig.find_one(PaymentConfig.store == order.store)
        if not config or not config.phonepe_client_id:
            raise HTTPException(
                status_code=400,
                detail="UPI QR payment is not configured for this store",
            )

        amount_in_paise = round(order.order_total * 100)
        raw_order_id = order.order_id or str(order.id)
        merchant_order_id = raw_order_id.replace(" ", "-")

        from phonepe.sdk.pg.common.models.request.pg_payment_request import (
            PgPaymentRequest,
        )
        from app.services.payment_service import _get_custom_checkout_client

        order.dynamic_qr_string = merchant_order_id
        order.updated_at = datetime.now(UTC)
        await order.save()

        try:
            client = _get_custom_checkout_client(config)
            pay_request = PgPaymentRequest.build_upi_qr_pay_request(
                merchant_order_id=merchant_order_id,
                amount=amount_in_paise,
                expire_after=QR_EXPIRY_SECONDS,
            )
            pay_response = client.pay(pay_request)
            qr_string: str = pay_response.qr_data
            transaction_id: str = pay_response.order_id
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"Payment gateway error: {e}")

        return CafeGetBillUpiQrResponse(
            order_id=str(order.order_id or order.id),
            order_total=order.order_total,
            qr_string=qr_string,
            transaction_id=transaction_id,
            expires_in=QR_EXPIRY_SECONDS,
            amount=amount_in_paise,
        )

    return CafeGetBillCashResponse(
        order_id=str(order.order_id or order.id),
        order_total=order.order_total,
        amount_collected=0,
        balance_returned=0,
        payment_status=order.payment_status,
        collected_at=datetime.now(UTC),
    )


@router.post("/orders/{order_id}/collect-payment", response_model=CafeCollectPaymentResponse)
async def collect_payment(
    order_id: str,
    payload: CafeCollectPaymentRequest,
    current_user: User = Depends(
        require_roles("store_admin", "captain", "kot", "super_admin")
    ),
) -> CafeCollectPaymentResponse:
    order = await _get_cafe_order(order_id, current_user)

    if order.status == "held":
        raise HTTPException(
            status_code=400,
            detail="Order is held. Resume the order before collecting payment.",
        )
    if order.status in ("cancelled", "rejected"):
        raise HTTPException(
            status_code=400, detail=f"Cannot collect payment for {order.status} order"
        )
    if order.payment_status == "paid":
        raise HTTPException(status_code=400, detail="Order is already paid")
    apply_bill_offers(
        order,
        payload.discount_amount or 0.0,
        payload.free_delivery_by_store,
    )
    requested_coupon = (payload.coupon_code or "").strip().upper() or None
    requested_delivery_coupon = (payload.delivery_coupon_code or "").strip().upper() or None
    if requested_delivery_coupon:
        raise HTTPException(status_code=400, detail="Delivery coupons need a delivery order")
    coupon_obj = None
    order.coupon_code = None
    order.coupon_amount = 0.0
    order.delivery_coupon_code = None
    order.delivery_coupon_amount = 0.0
    if requested_coupon:
        from app.services import coupon_service as _coupon_cafe

        coupon_obj = await _coupon_cafe.validate_coupon(requested_coupon, order.store)
        if coupon_obj.kind != "meal":
            raise HTTPException(status_code=400, detail="Only meal coupons work on cafe bills")
        meal_off = min(round(float(coupon_obj.value), 2), order.order_total)
        order.coupon_code = coupon_obj.code
        order.coupon_amount = meal_off
        order.order_total = round(max(0.0, float(order.order_total) - meal_off), 2)
    if payload.amount_collected is None or payload.amount_collected < 0:
        raise HTTPException(
            status_code=400, detail="amount_collected must be >= 0",
        )

    if payload.is_split_payment:
        if payload.cash_amount is None or payload.upi_amount is None:
            raise HTTPException(
                status_code=400, detail="Split payment requires cash_amount and upi_amount"
            )
        if abs((payload.cash_amount + payload.upi_amount) - order.order_total) > 0.01:
            raise HTTPException(
                status_code=400,
                detail=f"Cash + UPI ({payload.cash_amount + payload.upi_amount}) must equal order total ({order.order_total})"
            )
        order.is_split_payment = True
        order.cash_amount = payload.cash_amount
        order.upi_amount = payload.upi_amount
        order.payment_method = "split"
    else:
        order.is_split_payment = False
        if order.payment_method == "upi":
            order.cash_amount = 0.0
            order.upi_amount = order.order_total
        else:
            order.cash_amount = payload.amount_collected
            order.upi_amount = 0.0

    balance = round(payload.amount_collected - order.order_total, 2)
    order.amount_collected = payload.amount_collected
    order.balance_returned = balance
    order.payment_status = "paid"
    order.status = "paid"
    order.collected_at = datetime.now(UTC)
    order.collected_by = current_user.id
    order.updated_at = datetime.now(UTC)
    await order.save()
    if coupon_obj is not None:
        from app.services.coupon_service import burn_coupon as _burn_cafe

        await _burn_cafe(coupon_obj, order)
    from app.services.wallet_service import issue_for_order as _issue_card_cafe

    await _issue_card_cafe(order)
    await _broadcast_order_event(order, "payment_updated")

    return CafeCollectPaymentResponse(
        order_id=str(order.order_id or order.id),
        order_total=order.order_total,
        amount_collected=order.amount_collected,
        balance_returned=order.balance_returned,
        payment_status=order.payment_status,
        collected_at=order.collected_at,
        cash_amount=order.cash_amount,
        upi_amount=order.upi_amount,
        is_split_payment=order.is_split_payment,
    )


@router.post("/orders/{order_id}/update-items", response_model=Order)
async def update_held_order_items(
    order_id: str,
    payload: CafeUpdateOrderRequest,
    current_user: User = Depends(
        require_roles("store_admin", "captain", "kot", "super_admin")
    ),
) -> Order:
    order = await _get_cafe_order(order_id, current_user)

    if order.status not in ("pending", "held"):
        raise HTTPException(
            status_code=400,
            detail=f"Cannot update items for order with status '{order.status}'",
        )

    new_items: list[OrderItem] = []
    for item_data in payload.items:
        item_id = str(item_data.get("item_id", ""))
        item_name = str(item_data.get("item_name", "Unknown"))
        item_price = float(item_data.get("item_price", 0))
        quantity = int(item_data.get("quantity", 1))
        row_total = float(item_data.get("row_total", item_price * quantity))

        new_items.append(OrderItem(
            item_id=item_id,
            item_name=item_name,
            item_price=item_price,
            quantity=quantity,
            row_total=row_total,
        ))

    order.items = new_items
    if payload.customer_phone is not None:
        order.customer_phone = payload.customer_phone
    if payload.payment_method is not None:
        order.payment_method = payload.payment_method
    subtotal = sum(it.row_total for it in order.items)
    order.subtotal = subtotal

    config_store = await Store.find_one(Store.id == order.store)
    _apply_gst(order, subtotal, config_store)
    order.order_total = round(
        float(order.subtotal or subtotal)
        + float(order.gst_amount or 0)
        + float(order.delivery_fee or 0),
        2,
    )
    order.updated_at = datetime.now(UTC)
    if order.status == "pending":
        order.status = "held"
        order.held_at = datetime.now(UTC)
    await order.save()
    return order


@router.post("/orders/{order_id}/hold", response_model=Order)
async def hold_order(
    order_id: str,
    payload: CafeHoldRequest | None = None,
    current_user: User = Depends(
        require_roles("store_admin", "captain", "kot", "super_admin")
    ),
) -> Order:
    order = await _get_cafe_order(order_id, current_user)
    if order.status in ("delivered", "cancelled", "rejected", "paid"):
        raise HTTPException(
            status_code=400, detail=f"Cannot hold {order.status} order"
        )
    if order.status == "held":
        raise HTTPException(status_code=400, detail="Order is already held")

    if payload and payload.payment_method is not None:
        order.payment_method = payload.payment_method
    order.status = "held"
    order.held_at = datetime.now(UTC)
    order.held_by = current_user.id
    order.updated_at = datetime.now(UTC)
    await order.save()
    return order


@router.post("/orders/{order_id}/resume", response_model=Order)
async def resume_order(
    order_id: str,
    current_user: User = Depends(
        require_roles("store_admin", "captain", "kot", "super_admin")
    ),
) -> Order:
    order = await _get_cafe_order(order_id, current_user)
    if order.status != "held":
        raise HTTPException(
            status_code=400,
            detail=f"Cannot resume order with status '{order.status}'",
        )
    order.status = "pending"
    order.held_at = None
    order.held_by = None
    order.updated_at = datetime.now(UTC)
    await order.save()
    return order


@router.post("/orders/{order_id}/cancel", response_model=Order)
async def cancel_order(
    order_id: str,
    current_user: User = Depends(
        require_roles("store_admin", "captain", "kot", "super_admin")
    ),
) -> Order:
    order = await _get_cafe_order(order_id, current_user)
    if order.status in ("delivered", "cancelled", "paid"):
        raise HTTPException(
            status_code=400, detail=f"Cannot cancel {order.status} order"
        )
    order.status = "cancelled"
    order.updated_at = datetime.now(UTC)
    await order.save()
    return order
