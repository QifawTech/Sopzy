import logging

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from app.api.dependencies import authenticate_ws_store_member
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
