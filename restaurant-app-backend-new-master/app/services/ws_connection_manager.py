import logging
from typing import Any

from fastapi import WebSocket

logger = logging.getLogger(__name__)


class ConnectionManager:
    def __init__(self) -> None:
        self._connections: dict[str, set[WebSocket]] = {}
        self._order_connections: dict[str, set[WebSocket]] = {}
        self._partner_connections: dict[str, set[WebSocket]] = {}

    async def connect(self, store_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        if store_id not in self._connections:
            self._connections[store_id] = set()
        self._connections[store_id].add(websocket)
        logger.info("WebSocket connected for store %s", store_id)

    def disconnect(self, store_id: str, websocket: WebSocket) -> None:
        if store_id in self._connections:
            self._connections[store_id].discard(websocket)
            if not self._connections[store_id]:
                del self._connections[store_id]
        logger.info("WebSocket disconnected for store %s", store_id)

    async def broadcast_to_store(self, store_id: str, message: dict[str, Any]) -> None:
        connections = self._connections.get(store_id, set()).copy()
        for websocket in connections:
            try:
                await websocket.send_json(message)
            except Exception:
                logger.warning("Failed to send to WebSocket, removing connection")
                self.disconnect(store_id, websocket)

    async def connect_order(self, order_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        if order_id not in self._order_connections:
            self._order_connections[order_id] = set()
        self._order_connections[order_id].add(websocket)
        logger.info("WebSocket connected for order %s", order_id)

    def disconnect_order(self, order_id: str, websocket: WebSocket) -> None:
        if order_id in self._order_connections:
            self._order_connections[order_id].discard(websocket)
            if not self._order_connections[order_id]:
                del self._order_connections[order_id]
        logger.info("WebSocket disconnected for order %s", order_id)

    async def broadcast_to_order(self, order_id: str, message: dict[str, Any]) -> None:
        connections = self._order_connections.get(order_id, set()).copy()
        for websocket in connections:
            try:
                await websocket.send_json(message)
            except Exception:
                logger.warning("Failed to send to order WebSocket, removing connection")
                self.disconnect_order(order_id, websocket)

    async def connect_partner(self, partner_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        if partner_id not in self._partner_connections:
            self._partner_connections[partner_id] = set()
        self._partner_connections[partner_id].add(websocket)
        logger.info("WebSocket connected for partner %s", partner_id)

    def disconnect_partner(self, partner_id: str, websocket: WebSocket) -> None:
        if partner_id in self._partner_connections:
            self._partner_connections[partner_id].discard(websocket)
            if not self._partner_connections[partner_id]:
                del self._partner_connections[partner_id]
        logger.info("WebSocket disconnected for partner %s", partner_id)

    async def broadcast_to_partner(self, partner_id: str, message: dict[str, Any]) -> None:
        connections = self._partner_connections.get(partner_id, set()).copy()
        for websocket in connections:
            try:
                await websocket.send_json(message)
            except Exception:
                logger.warning("Failed to send to partner WebSocket, removing connection")
                self.disconnect_partner(partner_id, websocket)


manager = ConnectionManager()
