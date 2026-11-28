"""In-process WebSocket hub. For multi-worker deployments, swap this for Redis pub/sub."""
from __future__ import annotations

import asyncio
from collections import defaultdict

from fastapi import WebSocket, WebSocketDisconnect


class Hub:
    def __init__(self) -> None:
        self.connections: dict[int, set[WebSocket]] = defaultdict(set)
        self.lock = asyncio.Lock()

    async def connect(self, user_id: int, ws: WebSocket) -> None:
        await ws.accept()
        async with self.lock:
            self.connections[user_id].add(ws)

    async def disconnect(self, user_id: int, ws: WebSocket) -> None:
        async with self.lock:
            self.connections[user_id].discard(ws)
            if not self.connections[user_id]:
                self.connections.pop(user_id, None)

    async def send(self, user_id: int, event: dict) -> None:
        for ws in list(self.connections.get(user_id, ())):
            try:
                await ws.send_json(event)
            except Exception:
                await self.disconnect(user_id, ws)

    async def broadcast(self, user_ids: list[int], event: dict) -> None:
        await asyncio.gather(*(self.send(uid, event) for uid in set(user_ids)), return_exceptions=True)


hub = Hub()


async def relay_socket(user_id: int, ws: WebSocket) -> None:
    """Keep a socket open; client pings are consumed here. Server events are pushed by hub."""
    await hub.connect(user_id, ws)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        await hub.disconnect(user_id, ws)
