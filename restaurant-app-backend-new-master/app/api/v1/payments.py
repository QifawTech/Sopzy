from fastapi import APIRouter, Depends, Header, Request

from app.api.dependencies import get_current_store_admin
from app.models.database import User
from app.models.schemas import (
    PaymentInitiateRequest,
    PaymentInitiateResponse,
    PaymentStatusResponse,
    QRInitiateRequest,
    QRInitiateResponse,
)
from app.services.payment_service import (
    check_payment_status,
    handle_webhook,
    initiate_payment,
    initiate_qr_payment,
)

router = APIRouter()


@router.post("/payments/initiate", response_model=PaymentInitiateResponse)
async def initiate_payment_endpoint(
    data: PaymentInitiateRequest,
) -> PaymentInitiateResponse:
    checkout_url, merchant_order_id = await initiate_payment(data.order_id)
    return PaymentInitiateResponse(
        checkout_url=checkout_url,
        merchant_order_id=merchant_order_id,
    )


@router.post("/payments/qr-initiate", response_model=QRInitiateResponse)
async def initiate_qr_payment_endpoint(
    data: QRInitiateRequest,
    _current_user: User = Depends(get_current_store_admin),
) -> QRInitiateResponse:
    result = await initiate_qr_payment(data.order_id)
    return QRInitiateResponse(
        qr_string=result["qr_string"],
        transaction_id=result["transaction_id"],
        expires_in=result["expires_in"],
        amount=result["amount"],
    )


@router.get("/payments/status/{order_id}", response_model=PaymentStatusResponse)
async def get_payment_status_endpoint(
    order_id: str,
) -> PaymentStatusResponse:
    result = await check_payment_status(order_id)
    return PaymentStatusResponse(
        order_id=result["order_id"] or order_id,
        payment_status=result["payment_status"] or "unpaid",
        transaction_id=result["transaction_id"],
        state=result["state"],
    )


@router.post("/payments/webhook")
async def phonepe_webhook_endpoint(
    request: Request,
    authorization: str = Header(...),
) -> dict[str, str]:
    body = await request.body()
    callback_body = body.decode("utf-8")

    await handle_webhook(
        authorization_header=authorization,
        callback_body=callback_body,
    )

    return {"status": "ok"}
