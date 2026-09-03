import logging
from typing import Any

from fastapi import WebSocket

logger = logging.getLogger(__name__)


class ConnectionManager:
    def __init__(self) -> None:
        self._connections: dict[str, set[WebSocket]] = {}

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


manager = ConnectionManager()
