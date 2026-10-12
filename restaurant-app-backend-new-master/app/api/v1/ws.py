import logging

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from app.api.dependencies import authenticate_ws_store_member
from app.core.config import get_settings
from app.core.security import verify_access_token
from app.models.database import Order, User, resolve_role
from app.services.order_service import _order_to_payload
from app.services.ws_connection_manager import manager

logger = logging.getLogger(__name__)
router = APIRouter()


@router.websocket("/ws/store/{store_id}/orders")
async def order_notifications_ws(
    websocket: WebSocket,
    store_id: str,
    token: str = Query(...),
) -> None:
    user = await authenticate_ws_store_member(websocket, token)
    if user is None:
        await websocket.close(code=4001, reason="Authentication failed")
        return

    if str(user.store) != store_id:
        await websocket.close(code=4003, reason="Not authorized for this store")
        return

    await manager.connect(store_id, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(store_id, websocket)
    except Exception:
        manager.disconnect(store_id, websocket)


@router.websocket("/ws/customer/orders/{order_id}")
async def customer_order_ws(
    websocket: WebSocket,
    order_id: str,
    token: str = Query(...),
) -> None:
    settings = get_settings()
    payload = verify_access_token(token, settings.jwt_secret, settings.jwt_algorithm)
    if payload is None or not payload.get("sub"):
        await websocket.close(code=4001, reason="Authentication failed")
        return

    user = await User.get(payload.get("sub"))
    if user is None or not user.is_active:
        await websocket.close(code=4001, reason="Authentication failed")
        return
    if resolve_role(user.role, user.is_super_admin, user.is_store_admin) != "customer":
        await websocket.close(code=4003, reason="Not a customer account")
        return

    order = await Order.find_one(
        Order.order_id == order_id, Order.user_id == str(user.id)
    )
    if order is None:
        await websocket.close(code=4004, reason="Order not found")
        return

    await manager.connect_order(order_id, websocket)
    # First message right away: current status + rider point. No waiting.
    try:
        snapshot = _order_to_payload(order)
        await websocket.send_json({"event": "order_snapshot", "data": snapshot.model_dump(mode="json", by_alias=True)})
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect_order(order_id, websocket)
    except Exception:
        manager.disconnect_order(order_id, websocket)


@router.websocket("/ws/delivery/feed")
async def delivery_feed_ws(
    websocket: WebSocket,
    token: str = Query(...),
) -> None:
    from app.models.database import DeliveryPartner

    settings = get_settings()
    payload = verify_access_token(token, settings.jwt_secret, settings.jwt_algorithm)
    if payload is None or not payload.get("sub"):
        await websocket.close(code=4001, reason="Authentication failed")
        return

    user = await User.get(payload.get("sub"))
    if user is None or not user.is_active:
        await websocket.close(code=4001, reason="Authentication failed")
        return
    if resolve_role(user.role, user.is_super_admin, user.is_store_admin) != "delivery_partner":
        await websocket.close(code=4003, reason="Not a delivery account")
        return

    partner = await DeliveryPartner.find_one(DeliveryPartner.user_id == user.id)
    if partner is None:
        await websocket.close(code=4004, reason="Delivery profile not found")
        return

    partner_id = str(partner.id)
    await manager.connect_partner(partner_id, websocket)
    try:
        await websocket.send_json({"event": "feed_connected", "data": {"partner_id": partner_id}})
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect_partner(partner_id, websocket)
    except Exception:
        manager.disconnect_partner(partner_id, websocket)
