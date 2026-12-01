"""PacketLab 백엔드 (FastAPI).

ESP32  ── POST /api/readings ──▶ 이 서버 (검증 → 저장)
                 │  (Wi-Fi)        ▲
             scapy 캡처            │ 위조·재전송: 127.0.0.1로만
                 ▼                 │
              packets 테이블 ──▶ 공격 모듈
Next.js 화면 ◀── REST + SSE(/api/stream)
"""
import asyncio
import json
import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from . import attacks, config, core, db, defense
from .capture import capture
from .events import broker

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("packetlab")


@asynccontextmanager
async def lifespan(app: FastAPI):
    db.init()
    broker.attach(asyncio.get_running_loop())
    capture.start()
    log.info("PacketLab 서버 시작: 포트 %s, 방어 %s단계, 캡처 %s", config.PORT, db.get_level(), capture.status)
    yield
    capture.stop()


app = FastAPI(title="PacketLab", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])


def error(status, code, message, level):
    return JSONResponse(status_code=status, content={
        "error": {"code": code, "message": message},
        "defense_level": level,
        "server_time": int(time.time()),
    })


# ---------- ESP32 ----------

@app.post("/api/readings")
async def post_reading(request: Request):
    received_at = time.time()
    raw = (await request.body()).decode("utf-8", "replace")
    headers = {k.lower(): v for k, v in request.headers.items()}
    is_attack = headers.get("x-packetlab-attack") == config.ATTACK_MARK
    level = db.get_level()
    ip = request.client.host if request.client else None

    try:
        data = json.loads(raw)
        temperature, humidity = float(data["temperature"]), float(data["humidity"])
    except Exception:
        if not is_attack:
            core.note_device_request(ip, headers, raw, "BAD_BODY")
        return error(400, "BAD_BODY", "본문 형식 오류: {\"temperature\":..,\"humidity\":..}", level)

    verdict = defense.verify(level, headers, raw, received_at)
    if not verdict.ok:
        # ESP32 자신의 거부(예: 방어 단계 전환 직후 한 번)는 공격 기록에 넣지 않는다
        if not is_attack:
            core.note_device_request(ip, headers, raw, verdict.code)
            log.info("ESP32 요청 거부: %s (%s단계)", verdict.code, level)
        return error(verdict.status, verdict.code, verdict.message, level)

    source = "attack" if is_attack else "device"
    attack_type = None
    if is_attack:
        attack_type = headers.get("x-packetlab-attack-type")
    else:
        core.note_device_request(ip, headers, raw, None)

    new_id, prev_id = core.store_reading(temperature, humidity, raw, source, attack_type, level, ip, received_at)
    return {
        "id": new_id,
        "prev_id": prev_id,
        "defense_level": level,
        "last_attack": core.last_attack_for_device(),
        "server_time": int(time.time()),
    }


# ---------- 화면 ----------

@app.get("/api/health")
def health():
    return {"ok": True, "capture": capture.status, "capture_error": capture.error,
            "capture_iface": config.CAPTURE_IFACE or None}


@app.get("/api/state")
def get_state():
    return core.state()


@app.get("/api/readings/latest")
def latest_reading():
    return core.reading_row(db.one("SELECT * FROM readings ORDER BY id DESC LIMIT 1"))


@app.get("/api/readings/history")
def reading_history(seconds: int = 300):
    return core.history(max(10, min(seconds, 3600)))


class DefenseIn(BaseModel):
    level: int = Field(ge=0, le=4)


@app.get("/api/defense")
def get_defense():
    return {"defense_level": db.get_level()}


@app.put("/api/defense")
def put_defense(body: DefenseIn):
    db.set_level(body.level)
    broker.publish("defense", {"defense_level": body.level})
    return {"defense_level": body.level}


class AttackIn(BaseModel):
    type: str = Field(pattern="^(sniff|forge|replay)$")
    temperature: float | None = 40.0
    humidity: float | None = None


@app.post("/api/attacks")
def post_attack(body: AttackIn):
    # 동기 함수라 별도 스레드에서 돌고, 그동안 이벤트 루프가 공격 요청(/api/readings)을 받을 수 있다
    return attacks.run(body.type, body.temperature, body.humidity)


@app.get("/api/attacks")
def list_attacks(limit: int = 20):
    return [db.attack_row(r) for r in db.query("SELECT * FROM attacks ORDER BY id DESC LIMIT ?", (min(limit, 200),))]


@app.get("/api/attacks/stats")
def attack_stats():
    return core.stats()


@app.get("/api/packets/latest")
def latest_packet():
    p = db.packet_row(db.one("SELECT * FROM packets ORDER BY id DESC LIMIT 1"))
    if p:
        p["timeline"] = core.timeline_for_packet(p)
    return p


@app.get("/api/packets")
def list_packets(limit: int = 20):
    return [db.packet_row(r) for r in db.query("SELECT * FROM packets ORDER BY id DESC LIMIT ?", (min(limit, 200),))]


@app.post("/api/reset")
def post_reset():
    core.reset()
    return {"ok": True, "defense_level": 0}


@app.get("/api/stream")
async def stream(request: Request):
    q = broker.subscribe()

    async def gen():
        try:
            yield f"event: state\ndata: {core.to_json(core.state())}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    msg = await asyncio.wait_for(q.get(), timeout=15)
                    yield f"event: {msg['event']}\ndata: {core.to_json(msg['data'])}\n\n"
                except asyncio.TimeoutError:
                    yield ": keep-alive\n\n"
        finally:
            broker.unsubscribe(q)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    return JSONResponse(status_code=exc.status_code,
                        content={"error": {"code": "HTTP_ERROR", "message": str(exc.detail)}})
