"""PacketLab 백엔드 (FastAPI).

ESP32  ── POST /api/readings ──▶ 이 서버 (검증 → 저장)
                 │  (Wi-Fi)        ▲
             scapy 캡처            │ 위조·재전송: 127.0.0.1로만
                 ▼                 │
              packets 테이블 ──▶ 공격 모듈
Next.js 화면 ◀── REST + SSE(/api/stream)
"""
import asyncio
import hmac
import json
import logging
import math
import threading
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from . import attacks, auth, config, core, db, defense
from .auth import ADMIN_USER, User, lab_scope, optional_user, require_admin, require_user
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
    if config.USING_DEFAULT_SECRETS:
        log.warning("기본 비밀값 사용 중: %s. 저장소를 본 누구나 1~4단계를 뚫을 수 있으니 .env에서 바꾸세요",
                    ", ".join(config.USING_DEFAULT_SECRETS))
    if not config.AUTH_ENABLED:
        log.warning("SUPABASE_URL이 비어 있음: 로그인 없이 누구나 공격을 실행함")
    if not config.ADMIN_KEY:
        log.warning("ADMIN_KEY가 비어 있음: %s 방어 단계를 바꾸고 기록을 지울 수 있음",
                    "로그인한 학생 누구나" if config.AUTH_ENABLED else "네트워크의 누구나")
    yield
    capture.stop()


app = FastAPI(title="PacketLab", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_methods=["GET", "POST", "PUT"],
                   allow_headers=["Content-Type", "X-Admin-Key", "Authorization"])


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    return response


def clamp_limit(limit: int) -> int:
    # SQLite는 LIMIT -1을 '제한 없음'으로 해석하므로 아래쪽도 막는다
    return max(1, min(limit, 200))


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
    level = db.get_level()   # 실제 ESP32 전송 단계 (공용)
    body = bytearray()
    async for chunk in request.stream():
        body += chunk
        if len(body) > config.MAX_BODY_BYTES:
            return error(413, "TOO_LARGE", f"본문이 너무 큼 (최대 {config.MAX_BODY_BYTES}바이트)", level)
    raw = body.decode("utf-8", "replace")
    headers = {k.lower(): v for k, v in request.headers.items()}
    is_attack = hmac.compare_digest(headers.get("x-packetlab-attack", "").encode(), config.ATTACK_MARK.encode())
    ip = request.client.host if request.client else None
    attack_user = None
    if is_attack:
        # 공격 모듈이 보낸 요청은 공격한 학생의 실습 단계로 검증한다 (ATTACK_MARK가 맞을 때만 이 헤더를 믿음)
        try:
            level = min(4, max(0, int(headers.get("x-packetlab-attack-level", level))))
        except ValueError:
            pass
        attack_user = headers.get("x-packetlab-attack-user") or None

    try:
        data = json.loads(raw)
        temperature, humidity = float(data["temperature"]), float(data["humidity"])
        if not (math.isfinite(temperature) and math.isfinite(humidity)):
            raise ValueError("NaN/Infinity")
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
        if attack_type not in ("forge", "replay"):
            attack_type = None
    else:
        core.note_device_request(ip, headers, raw, None)

    new_id, prev_id = core.store_reading(temperature, humidity, raw, source, attack_type, level, ip, received_at,
                                         attack_user)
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
            "capture_iface": config.CAPTURE_IFACE or None, "admin_required": bool(config.ADMIN_KEY),
            # 로그인 기능이 켜져 있으면 학생마다 방어 단계·공격 기록이 따로다 (ADMIN_KEY는 ESP32 단계·전체 초기화에만 필요)
            "per_student": config.AUTH_ENABLED,
            "auth_enabled": config.AUTH_ENABLED, "email_domain": config.ALLOWED_EMAIL_DOMAIN}


@app.get("/api/state")
def get_state(user: User | None = Depends(optional_user)):
    return core.state(lab_scope(user))


@app.get("/api/readings/latest")
def latest_reading(user: User | None = Depends(optional_user)):
    rw, ra = core.readings_where(lab_scope(user))
    return core.reading_row(db.one(f"SELECT * FROM readings WHERE {rw} ORDER BY id DESC LIMIT 1", ra))


@app.get("/api/readings/history")
def reading_history(seconds: int = 300, user: User | None = Depends(optional_user)):
    return core.history(max(10, min(seconds, 3600)), lab_scope(user))


class DefenseIn(BaseModel):
    level: int = Field(ge=0, le=4)


@app.get("/api/defense")
def get_defense(user: User | None = Depends(optional_user)):
    return {"defense_level": db.get_level(lab_scope(user)), "device_level": db.get_level()}


def _student_scope(request: Request) -> str | None:
    """로그인한 학생이면 그 학생의 실습 범위, 아니면 None (공용: 관리자 확인이 필요한 작업)."""
    if not config.AUTH_ENABLED:
        return None
    user = optional_user(request)
    if user is None or user is ADMIN_USER:
        return None
    return lab_scope(user)


def _set_device_level(level: int):
    db.set_level(level)
    broker.publish("defense", {"device_level": level})
    return {"defense_level": level, "device_level": level}


@app.put("/api/defense")
def put_defense(body: DefenseIn, request: Request):
    """학생: 내 실습의 방어 단계만 바꾼다 (관리자 키 불필요, 다른 학생·ESP32에 영향 없음).
    로그인 기능이 꺼져 있거나 관리자 키를 쓰면: 공용 단계 = 실제 ESP32 전송 단계를 바꾼다."""
    scope = _student_scope(request)
    if scope is None:
        require_admin(request)
        return _set_device_level(body.level)
    db.set_level(body.level, scope)
    broker.publish("defense", {})
    return {"defense_level": body.level, "device_level": db.get_level()}


@app.put("/api/device/level", dependencies=[Depends(require_admin)])
def put_device_level(body: DefenseIn):
    """실제 ESP32가 보내는 단계 (교사). 펌웨어는 응답의 defense_level을 보고 다음 전송부터 따른다."""
    return _set_device_level(body.level)


class AttackIn(BaseModel):
    type: str = Field(pattern="^(sniff|forge|replay)$")
    temperature: float | None = Field(40.0, ge=-100, le=200, allow_inf_nan=False)
    humidity: float | None = Field(None, ge=0, le=100, allow_inf_nan=False)


_attack_log: dict[str, deque] = defaultdict(deque)
_attack_lock = threading.Lock()


def _attack_allowed(key: str) -> bool:
    """공격 연타 제한: 1분에 config.ATTACKS_PER_MINUTE번까지.
    공격 한 번이 DB 기록과 모든 화면의 새로고침을 일으키므로, 스크립트로 수천 번 보내 수업을 멈추지 못하게 한다."""
    limit = config.ATTACKS_PER_MINUTE
    if limit <= 0:
        return True
    now = time.monotonic()
    with _attack_lock:
        q = _attack_log[key]
        while q and q[0] < now - 60:
            q.popleft()
        if len(q) >= limit:
            return False
        q.append(now)
        if len(_attack_log) > 2000:   # 오래된 키 정리
            for k in [k for k, v in _attack_log.items() if not v or v[-1] < now - 60]:
                del _attack_log[k]
        return True


@app.post("/api/attacks")
def post_attack(body: AttackIn, request: Request, user: User | None = Depends(require_user)):
    if user is not ADMIN_USER:
        key = f"user:{user.id}" if user is not None else f"ip:{auth.client_ip(request)}"
        if not _attack_allowed(key):
            return error(429, "TOO_MANY_ATTACKS", f"공격을 너무 빨리 보냄: 1분에 {config.ATTACKS_PER_MINUTE}번까지",
                         db.get_level(lab_scope(user)))
    # 동기 함수라 별도 스레드에서 돌고, 그동안 이벤트 루프가 공격 요청(/api/readings)을 받을 수 있다
    return attacks.run(body.type, body.temperature, body.humidity, user, lab_scope(user))


@app.get("/api/attacks")
def list_attacks(limit: int = 20, user: User | None = Depends(optional_user)):
    # 학생은 자기 기록만, 교사(관리자 키)와 로그인 기능이 꺼진 실습실은 전체
    aw, aa = core.attacks_where(lab_scope(user))
    return [db.attack_row(r) for r in db.query(
        f"SELECT * FROM attacks WHERE {aw} ORDER BY id DESC LIMIT ?", (*aa, clamp_limit(limit)))]


# ---------- 내 계정 ----------

def _me(user: User | None):
    if user is None:
        raise auth.AuthError(401, "LOGIN_REQUIRED")
    return user


@app.get("/api/me")
def get_me(user: User | None = Depends(optional_user)):
    user = _me(user)
    rows = db.query("SELECT defense_level, type, COUNT(*) AS attempts, SUM(success) AS successes "
                    "FROM attacks WHERE user_id=? GROUP BY defense_level, type", (user.id,))
    table = {lvl: {t: {"attempts": 0, "successes": 0} for t in ("sniff", "forge", "replay")} for lvl in range(5)}
    for r in rows:
        table[r["defense_level"]][r["type"]] = {"attempts": r["attempts"], "successes": r["successes"] or 0}
    return {"id": user.id, "email": user.email, "name": user.name,
            "attempts": sum(r["attempts"] for r in rows),
            "successes": sum(r["successes"] or 0 for r in rows),
            "by_level": table}


@app.get("/api/me/attacks")
def my_attacks(limit: int = 50, user: User | None = Depends(optional_user)):
    user = _me(user)
    return [db.attack_row(r) for r in db.query(
        "SELECT * FROM attacks WHERE user_id=? ORDER BY id DESC LIMIT ?", (user.id, clamp_limit(limit)))]


@app.get("/api/attacks/stats")
def attack_stats(user: User | None = Depends(optional_user)):
    return core.stats(lab_scope(user))


@app.get("/api/packets/latest")
def latest_packet():
    p = db.packet_row(db.one("SELECT * FROM packets ORDER BY id DESC LIMIT 1"))
    if p:
        p["timeline"] = core.timeline_for_packet(p)
    return p


@app.get("/api/packets")
def list_packets(limit: int = 20):
    return [db.packet_row(r) for r in db.query("SELECT * FROM packets ORDER BY id DESC LIMIT ?", (clamp_limit(limit),))]


@app.post("/api/reset")
def post_reset(request: Request):
    """학생: 내 실습만 초기화 (내 단계 0, 내 공격 기록 삭제). 관리자 키·로그인 기능 꺼짐: 전체 초기화."""
    scope = _student_scope(request)
    if scope is None:
        require_admin(request)
    core.reset(scope)
    return {"ok": True, "defense_level": 0, "scope": "mine" if scope is not None else "all"}


@app.post("/api/reset/all", dependencies=[Depends(require_admin)])
def post_reset_all():
    """교사: ESP32 단계와 모든 학생의 단계를 0으로, 모든 공격 기록 삭제."""
    core.reset(None)
    return {"ok": True, "defense_level": 0, "scope": "all"}


_sse_per_ip: dict[str, int] = defaultdict(int)   # 이벤트 루프 안에서만 바뀐다


@app.get("/api/stream")
async def stream(request: Request):
    if len(broker.subscribers) >= config.MAX_SSE_CLIENTS:
        return error(503, "TOO_MANY_CLIENTS", "실시간 연결이 너무 많음: 잠시 뒤 다시 시도", db.get_level())
    # 한 기기가 연결을 잔뜩 열어 다른 학생의 실시간 화면을 막지 못하게 IP마다 개수를 제한한다
    ip = auth.client_ip(request)
    if _sse_per_ip[ip] >= config.MAX_SSE_PER_IP:
        return error(429, "TOO_MANY_CLIENTS", "이 기기의 실시간 연결이 너무 많음: 안 쓰는 탭을 닫으세요", db.get_level())

    async def gen():
        # 응답이 시작될 때 구독한다. 그 전에 연결이 끊겨 gen이 한 번도 돌지 않으면 finally가 안 불려 구독이 새기 때문
        q = broker.subscribe()
        _sse_per_ip[ip] += 1
        try:
            # EventSource는 로그인 토큰을 못 보내므로, 학생별 실습이면 공용 값만 담은 상태를 보낸다
            # (화면은 곧바로 /api/state를 토큰과 함께 다시 불러온다)
            scope = None if not config.AUTH_ENABLED else auth.ANONYMOUS_SCOPE
            yield f"event: state\ndata: {core.to_json(core.state(scope))}\n\n"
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
            _sse_per_ip[ip] -= 1
            if _sse_per_ip[ip] <= 0:
                del _sse_per_ip[ip]

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


AUTH_MESSAGES = {
    "ADMIN_REQUIRED": "관리자 키가 없거나 틀림: 방어 설정 화면에서 관리자 키를 입력하세요",
    "LOGIN_REQUIRED": "로그인이 필요함: 학교 구글 계정으로 다시 로그인하세요",
    "SCHOOL_ACCOUNT_ONLY": f"@{config.ALLOWED_EMAIL_DOMAIN} 학교 계정만 쓸 수 있음",
    "AUTH_UNAVAILABLE": "로그인 서버(Supabase)에 연결할 수 없음: 라즈베리파이의 인터넷 연결 확인",
}


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    if exc.detail in AUTH_MESSAGES:
        return JSONResponse(status_code=exc.status_code, content={"error": {
            "code": exc.detail, "message": AUTH_MESSAGES[exc.detail]}})
    return JSONResponse(status_code=exc.status_code,
                        content={"error": {"code": "HTTP_ERROR", "message": str(exc.detail)}})
