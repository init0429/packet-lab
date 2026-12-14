"""방어 단계별 요청 검증. 이 함수 하나가 공격 × 방어 결과표를 결정한다.

서명 규칙 (펌웨어와 같아야 함)
    2단계:   X-Signature = HMAC_SHA256(secret, 본문)                 소문자 hex
    3·4단계: X-Signature = HMAC_SHA256(secret, "<ts>.<nonce>.<본문>")
"""
import hashlib
import hmac
import time
from dataclasses import dataclass

from . import config, db


@dataclass
class Verdict:
    ok: bool
    status: int = 200
    code: str | None = None
    message: str | None = None


def sign(message: str) -> str:
    return hmac.new(config.HMAC_SECRET.encode(), message.encode(), hashlib.sha256).hexdigest()


def device_headers(level: int, body: str, ts: int, nonce: str) -> dict:
    """ESP32 펌웨어가 이 단계에서 붙이는 헤더 (fake_esp32.py와 같은 규칙).
    학생의 실습 단계가 실제 ESP32 전송 단계와 다를 때, 진짜 측정값으로 '그 단계였다면 ESP32가 보냈을 요청'을
    다시 만들어 공격 재료로 쓴다. 4단계는 암호문이라 도청자가 헤더를 볼 수 없으므로 여기서 다루지 않는다."""
    h = {"content-type": "application/json"}
    if level == 1:
        h["x-device-token"] = config.DEVICE_TOKEN
    elif level == 2:
        h["x-signature"] = sign(body)
    elif level == 3:
        h.update({"x-timestamp": str(ts), "x-nonce": nonce, "x-signature": sign(f"{ts}.{nonce}.{body}")})
    return h


def _same(a: str, b: str) -> bool:
    # 헤더에 ASCII가 아닌 글자가 들어 있으면 문자열끼리 compare_digest가 TypeError(서버 500)를 내므로 바이트로 비교한다
    return hmac.compare_digest(a.encode("utf-8", "surrogateescape"), b.encode("utf-8", "surrogateescape"))


def verify(level: int, headers, raw: str, now: float | None = None) -> Verdict:
    now = time.time() if now is None else now

    if level == 0:
        return Verdict(True)

    if level == 1:
        if _same(headers.get("x-device-token", ""), config.DEVICE_TOKEN):
            return Verdict(True)
        return Verdict(False, 401, "BAD_TOKEN", "토큰이 없거나 틀림")

    sig = headers.get("x-signature", "")
    if level == 2:
        if _same(sig, sign(raw)):
            return Verdict(True)
        return Verdict(False, 401, "BAD_SIGNATURE", "서명이 맞지 않음: 비밀 키 없이는 올바른 서명을 만들 수 없음")

    # 3·4단계
    ts, nonce = headers.get("x-timestamp", ""), headers.get("x-nonce", "")
    if not _same(sig, sign(f"{ts}.{nonce}.{raw}")):
        return Verdict(False, 401, "BAD_SIGNATURE", "서명이 맞지 않음: 본문·시각·번호 중 하나라도 바뀌면 서명이 달라짐")
    try:
        age = now - int(ts)
    except ValueError:
        return Verdict(False, 400, "BAD_BODY", "X-Timestamp가 숫자가 아님")
    if abs(age) > config.STALE_SECONDS:
        return Verdict(False, 409, "STALE", f"{int(age)}초 전 요청: {config.STALE_SECONDS}초가 지나 거부")
    # 4단계: Caddy(HTTPS)를 거친 요청만 받는다. Caddy가 붙여 주는 비밀 헤더로 확인한다.
    # (X-Forwarded-Proto는 누구나 직접 붙일 수 있어 근거가 못 된다)
    if level == 4 and not _same(headers.get("x-proxy-key", ""), config.PROXY_KEY):
        return Verdict(False, 400, "NOT_HTTPS", "4단계에서는 암호화 연결(HTTPS)로만 받음")
    if not db.use_nonce(nonce, now):
        return Verdict(False, 409, "NONCE_REUSED", "이미 쓴 일회용 번호: 같은 요청을 다시 보낸 것")
    return Verdict(True)
