"""PhonePe TSP pipe (second gateway). Partner creds from env, never code.

POS QR money -> store MID -> store bank. We touch nothing.
App/hall/scanner money -> platform MID -> us -> settle to stores.
Toggle OFF = today's manual flow, byte-identical.
"""

import logging
import time

import httpx
from fastapi import HTTPException

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_token: str = ""
_token_exp: float = 0


def _settings():
    s = get_settings()
    if not s.phonepe_tsp_client_id or not s.phonepe_tsp_client_secret:
        raise HTTPException(
            status_code=400, detail="PhonePe partner not configured"
        )
    return s


async def _auth_token() -> str:
    global _token, _token_exp
    if _token and time.time() < _token_exp - 60:
        return _token
    s = _settings()
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(
            f"{s.phonepe_tsp_base}/v1/oauth/token",
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            data={
                "client_id": s.phonepe_tsp_client_id,
                "client_version": str(s.phonepe_tsp_client_version),
                "client_secret": s.phonepe_tsp_client_secret,
                "grant_type": "client_credentials",
            },
        )
    if r.status_code != 200:
        logger.error("TSP auth failed: %s %s", r.status_code, r.text[:300])
        raise HTTPException(status_code=502, detail="Gateway login failed")
    body = r.json()
    _token = body.get("access_token", "")
    _token_exp = float(body.get("expires_at") or 0)
    if not _token:
        raise HTTPException(status_code=502, detail="Gateway login empty")
    return _token


def _headers(token: str, merchant_mid: str) -> dict[str, str]:
    # End-merchant MID per call routes the money. Platform MID = us.
    return {
        "Content-Type": "application/json",
        "Authorization": f"O-Bearer {token}",
        "X-MERCHANT-ID": merchant_mid,
    }


async def create_payment(
    merchant_order_id: str,
    amount_paise: int,
    merchant_mid: str,
    redirect_url: str,
) -> dict:
    """Standard Checkout session. Returns redirectUrl + gateway order id."""
    s = _settings()
    token = await _auth_token()
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(
            f"{s.phonepe_tsp_base}/checkout/v2/pay",
            headers=_headers(token, merchant_mid),
            json={
                "merchantOrderId": merchant_order_id,
                "amount": amount_paise,
                "expireAfter": 1200,
                "paymentFlow": {
                    "type": "PG_CHECKOUT",
                    "merchantUrls": {"redirectUrl": redirect_url},
                },
                "paymentModeConfig": {
                    "enabledPaymentModes": [
                        {"type": "UPI_COLLECT"},
                        {"type": "UPI_INTENT"},
                        {"type": "UPI_QR"},
                    ],
                },
            },
        )
    if r.status_code != 200:
        logger.error("TSP pay failed: %s %s", r.status_code, r.text[:300])
        raise HTTPException(status_code=502, detail="Gateway pay failed")
    body = r.json()
    if not body.get("redirectUrl"):
        raise HTTPException(status_code=502, detail="Gateway gave no link")
    return {"redirect_url": body["redirectUrl"], "order_id": body.get("orderId")}


async def payment_status(merchant_order_id: str, merchant_mid: str) -> str:
    """COMPLETED / FAILED / PENDING."""
    s = _settings()
    token = await _auth_token()
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.get(
            f"{s.phonepe_tsp_base}/checkout/v2/order/{merchant_order_id}/status",
            headers=_headers(token, merchant_mid),
        )
    if r.status_code != 200:
        logger.error("TSP status failed: %s %s", r.status_code, r.text[:300])
        raise HTTPException(status_code=502, detail="Gateway status failed")
    return (r.json().get("state") or "PENDING").upper()
