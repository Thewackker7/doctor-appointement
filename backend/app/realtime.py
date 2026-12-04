import asyncio
from collections import defaultdict
from fastapi import WebSocket


class QueueHub:
    def __init__(self):
        self.connections: dict[tuple[int, str], set[WebSocket]] = defaultdict(set)

    async def connect(self, doctor_id: int, day: str, socket: WebSocket):
        await socket.accept()
        self.connections[(doctor_id, day)].add(socket)

    def disconnect(self, doctor_id: int, day: str, socket: WebSocket):
        self.connections[(doctor_id, day)].discard(socket)
        if not self.connections[(doctor_id, day)]:
            self.connections.pop((doctor_id, day), None)

    async def publish(self, doctor_id: int, day: str, event: dict):
        stale = []
        for socket in tuple(self.connections.get((doctor_id, day), ())):
            try:
                await socket.send_json(event)
            except Exception:
                stale.append(socket)
        for socket in stale:
            self.disconnect(doctor_id, day, socket)


hub = QueueHub()
