import logging
import re
from typing import Any

from fastapi import HTTPException

from app.core.config import get_settings
from app.models.database import Order, PaymentConfig, Store
from app.services.order_service import _broadcast_order_event

logger = logging.getLogger(__name__)


def _get_phonepe_env(config: PaymentConfig) -> Any:
    from phonepe.sdk.pg.env import Env

    return Env.PRODUCTION if config.phonepe_env == "PRODUCTION" else Env.SANDBOX


def _validate_phonepe_config(config: PaymentConfig) -> None:
    if not config.phonepe_client_id or not config.phonepe_client_secret:
        raise HTTPException(
            status_code=400,
            detail="Payment gateway is not configured for this store",
        )


def _get_phonepe_client(config: PaymentConfig) -> Any:
    from phonepe.sdk.pg.payments.v2.standard_checkout_client import (
        StandardCheckoutClient,
    )

    _validate_phonepe_config(config)
    return StandardCheckoutClient.get_instance(
        client_id=config.phonepe_client_id,
        client_secret=config.phonepe_client_secret,
        client_version=config.phonepe_client_version or 1,
        env=_get_phonepe_env(config),
    )


def _get_custom_checkout_client(config: PaymentConfig) -> Any:
    from phonepe.sdk.pg.payments.v2.custom_checkout_client import (
        CustomCheckoutClient,
    )

    _validate_phonepe_config(config)
    return CustomCheckoutClient.get_instance(
        client_id=config.phonepe_client_id,
        client_secret=config.phonepe_client_secret,
        client_version=config.phonepe_client_version or 1,
        env=_get_phonepe_env(config),
    )


async def _get_payment_config(store: Store) -> PaymentConfig:
    config = await PaymentConfig.find_one(PaymentConfig.store == store.id)
    if not config:
        raise HTTPException(
            status_code=400,
            detail="Payment gateway is not configured for this store",
        )
    return config


async def initiate_payment(order_id: str) -> tuple[str, str]:
    from phonepe.sdk.pg.common.models.request.payment_mode_constraints.card_payment_mode import (  # noqa: E501
        CardPaymentModeConstraint,
    )
    from phonepe.sdk.pg.common.models.request.payment_mode_constraints.upi_collect_payment_mode import (  # noqa: E501
        UpiCollectPaymentModeConstraint,
    )
    from phonepe.sdk.pg.common.models.request.payment_mode_constraints.upi_intent_payment_mode import (  # noqa: E501
        UpiIntentPaymentModeConstraint,
    )
    from phonepe.sdk.pg.common.models.request.payment_mode_constraints.upi_qr_payment_mode import (  # noqa: E501
        UpiQrPaymentModeConstraint,
    )
    from phonepe.sdk.pg.payments.v2.models.request.payment_mode_config import (
        PaymentModeConfig,
    )
    from phonepe.sdk.pg.payments.v2.models.request.standard_checkout_pay_request import (  # noqa: E501
        StandardCheckoutPayRequest,
    )

    order = await Order.find_one(Order.order_id == order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    if order.payment_status == "paid":
        raise HTTPException(status_code=400, detail="Order is already paid")

    if order.payment_method not in ("upi", "card"):
        raise HTTPException(
            status_code=400,
            detail="Payment initiation is only for UPI or card payment orders",
        )

    store = await Store.find_one(Store.id == order.store)
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")

    config = await _get_payment_config(store)

    settings = get_settings()
    amount_in_paise = round(order.order_total * 100)
    raw_order_id = order.order_id or order_id
    merchant_order_id = re.sub(r"[^a-zA-Z0-9_-]", "-", raw_order_id)
    redirect_url = (
        f"{settings.frontend_app_url}/shop/{store.store_id}"
        f"/payment-status?orderId={merchant_order_id}"
    )

    payment_mode_config = PaymentModeConfig(
        enabled_payment_modes=[
            UpiCollectPaymentModeConstraint(),
            UpiIntentPaymentModeConstraint(),
            UpiQrPaymentModeConstraint(),
            CardPaymentModeConstraint(),
        ],
    )

    pay_request = StandardCheckoutPayRequest.build_request(
        merchant_order_id=merchant_order_id,
        amount=amount_in_paise,
        redirect_url=redirect_url,
        payment_mode_config=payment_mode_config,
    )

    try:
        client = _get_phonepe_client(config)
        pay_response = client.pay(pay_request)
        checkout_url: str = pay_response.redirect_url
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("PhonePe pay() failed for order %s", merchant_order_id)
        raise HTTPException(
            status_code=502,
            detail=f"Payment gateway error: {e}",
        ) from e

    return checkout_url, merchant_order_id


QR_EXPIRY_SECONDS = 300


async def initiate_qr_payment(
    order_id: str,
) -> dict[str, str | int]:
    from phonepe.sdk.pg.common.models.request.pg_payment_request import (
        PgPaymentRequest,
    )

    order = await Order.find_one(Order.order_id == order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    if order.payment_status == "paid":
        raise HTTPException(status_code=400, detail="Order is already paid")

    if order.payment_method != "upi":
        raise HTTPException(
            status_code=400,
            detail="QR payment is only for UPI orders",
        )

    store = await Store.find_one(Store.id == order.store)
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")

    config = await _get_payment_config(store)

    amount_in_paise = round(order.order_total * 100)
    raw_order_id = order.order_id or order_id
    merchant_order_id = re.sub(r"[^a-zA-Z0-9_-]", "-", raw_order_id)

    pay_request = PgPaymentRequest.build_upi_qr_pay_request(
        merchant_order_id=merchant_order_id,
        amount=amount_in_paise,
        expire_after=QR_EXPIRY_SECONDS,
    )

    try:
        client = _get_custom_checkout_client(config)
        pay_response = client.pay(pay_request)
        qr_string: str = pay_response.qr_data
        transaction_id: str = pay_response.order_id
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("PhonePe QR pay() failed for order %s", merchant_order_id)
        raise HTTPException(
            status_code=502,
            detail=f"Payment gateway error: {e}",
        ) from e

    if not qr_string:
        raise HTTPException(
            status_code=502,
            detail="Payment gateway did not return QR data",
        )

    return {
        "qr_string": qr_string,
        "transaction_id": transaction_id,
        "expires_in": QR_EXPIRY_SECONDS,
        "amount": amount_in_paise,
    }


async def check_payment_status(order_id: str) -> dict[str, str | None]:
    order = await Order.find_one(Order.order_id == order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    if order.payment_status == "paid":
        return {
            "order_id": order_id,
            "payment_status": order.payment_status,
            "transaction_id": order.transaction_id,
            "state": "COMPLETED",
        }

    store = await Store.find_one(Store.id == order.store)
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")

    config = await _get_payment_config(store)
    phonepe_order_id = re.sub(r"[^a-zA-Z0-9_-]", "-", order_id)

    try:
        if order.payment_method == "upi":
            client = _get_custom_checkout_client(config)
        else:
            client = _get_phonepe_client(config)
        status_response = client.get_order_status(
            merchant_order_id=phonepe_order_id,
        )
        state: str = status_response.state
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("PhonePe get_order_status() failed for order %s", order_id)
        raise HTTPException(
            status_code=502,
            detail=f"Payment gateway error: {e}",
        ) from e

    transaction_id: str | None = None
    if state == "COMPLETED":
        order.payment_status = "paid"
        if (
            hasattr(status_response, "payment_details")
            and status_response.payment_details
        ):
            transaction_id = status_response.payment_details[0].transaction_id
        order.transaction_id = transaction_id
        await order.save()
        from app.services.wallet_service import issue_for_order as _issue_card_status

        await _issue_card_status(order)
        await _broadcast_order_event(order, "payment_updated")
    elif state == "FAILED":
        order.payment_status = "failed"
        await order.save()
        await _broadcast_order_event(order, "payment_updated")

    return {
        "order_id": order_id,
        "payment_status": order.payment_status,
        "transaction_id": order.transaction_id,
        "state": state,
    }


async def handle_webhook(authorization_header: str, callback_body: str) -> None:
    order = await _extract_order_from_webhook(callback_body)
    if not order:
        return

    store = await Store.find_one(Store.id == order.store)
    if not store:
        logger.warning("Webhook received for order with unknown store")
        return

    config = await _get_payment_config(store)

    try:
        client = _get_phonepe_client(config)
        callback_response = client.validate_callback(
            username=config.phonepe_callback_username or "",
            password=config.phonepe_callback_password or "",
            callback_body=callback_body,
            authorization_header=authorization_header,
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("PhonePe webhook validation failed")
        raise HTTPException(
            status_code=400,
            detail=f"Webhook validation failed: {e}",
        ) from e

    callback_type = callback_response.type
    merchant_order_id = callback_response.payload.original_merchant_order_id

    order = await Order.find_one(Order.order_id == merchant_order_id)
    if not order:
        logger.warning("Webhook received for unknown order: %s", merchant_order_id)
        return

    if order.payment_status == "paid":
        return

    if callback_type == "CHECKOUT_ORDER_COMPLETED":
        order.payment_status = "paid"
        order.status = "paid"
        if order.amount_collected is None:
            order.amount_collected = order.order_total
            order.balance_returned = 0
        if order.collected_at is None:
            from datetime import UTC, datetime
            order.collected_at = datetime.now(UTC)
        payment_details = callback_response.payload.payment_details
        if payment_details:
            order.transaction_id = payment_details[0].transaction_id
        await order.save()
        from app.services.wallet_service import issue_for_order as _issue_card_hook

        await _issue_card_hook(order)
        await _broadcast_order_event(order, "payment_updated")
        logger.info("Order %s marked as paid via webhook", merchant_order_id)
    elif callback_type == "CHECKOUT_ORDER_FAILED":
        order.payment_status = "failed"
        await order.save()
        await _broadcast_order_event(order, "payment_updated")
        logger.info("Order %s marked as failed via webhook", merchant_order_id)


async def _extract_order_from_webhook(callback_body: str) -> Order | None:
    import json

    try:
        body_data = json.loads(callback_body)
        merchant_order_id = body_data.get("payload", {}).get(
            "originalMerchantOrderId", ""
        )
        if merchant_order_id:
            return await Order.find_one(Order.order_id == merchant_order_id)
    except (json.JSONDecodeError, AttributeError):
        pass
    return None
