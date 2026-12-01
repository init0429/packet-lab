"""SSE 이벤트 방송. 캡처 스레드와 요청 스레드 어디서든 publish 할 수 있다."""
import asyncio


class Broker:
    def __init__(self):
        self.loop: asyncio.AbstractEventLoop | None = None
        self.subscribers: set[asyncio.Queue] = set()

    def attach(self, loop: asyncio.AbstractEventLoop):
        self.loop = loop

    def subscribe(self) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=200)
        self.subscribers.add(q)
        return q

    def unsubscribe(self, q: asyncio.Queue):
        self.subscribers.discard(q)

    def publish(self, event: str, data):
        if self.loop is None:
            return
        message = {"event": event, "data": data}

        def deliver():
            for q in list(self.subscribers):
                try:
                    q.put_nowait(message)
                except asyncio.QueueFull:
                    pass  # 느린 브라우저 하나 때문에 전체가 막히지 않게 버린다

        self.loop.call_soon_threadsafe(deliver)


broker = Broker()
