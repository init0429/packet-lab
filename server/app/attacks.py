"""공격 모듈: 도청(sniff), 위조(forge), 재전송(replay).

재료는 가장 최근에 잡힌 ESP32 패킷이다. 캡처가 꺼져 있으면(개발 중) 서버가 마지막으로 받은
ESP32 요청을 대신 쓰되, 4단계에서는 실제 도청자처럼 암호문만 얻은 것으로 처리한다.
위조·재전송 요청은 config.ATTACK_TARGET(127.0.0.1의 이 서버)으로만 보낸다.

학생별 실습 환경 (로그인 기능이 켜져 있을 때)
    ESP32는 하나라 실제 전송 단계(device_level)는 공용이고, 학생마다 자기 방어 단계(level)를 고른다.
    - 학생 단계 == ESP32 단계: 위와 같이 실제로 잡힌 패킷을 재료로 쓴다.
    - 다르면: ESP32가 실제로 보낸 마지막 측정값(본문·수신 시각)으로 '그 단계였다면 ESP32가 보냈을 요청'을
      펌웨어와 같은 규칙으로 다시 만들어 재료로 쓴다(origin="rebuilt"). 3단계 일회용 번호는 만들 때
      '이미 쓴 번호'로 기록해 둔다. 실제 ESP32가 보낸 번호가 서버에 기록되는 것과 같다.
    - 위조·재전송 요청은 그 학생의 단계로 검증한다 (X-PacketLab-Attack-Level). 실제 ESP32 전송은 바뀌지 않는다.
"""
import json
import secrets
import time
import urllib.error
import urllib.request

from . import config, core, db, defense
from .capture import capture
from .events import broker


def _parse_http(http_text):
    head, _, body = http_text.partition("\r\n\r\n")
    headers = {}
    for line in head.split("\r\n")[1:]:
        if ":" in line:
            k, v = line.split(":", 1)
            headers[k.strip().lower()] = v.strip()
    return headers, body


def _rebuilt_material(level):
    """학생 단계가 ESP32 전송 단계와 다를 때: 진짜 측정값으로 그 단계의 ESP32 요청을 다시 만든다."""
    if level >= 4:
        return None, "4단계: 전송이 암호화되어 있어 도청자는 암호문만 얻음"
    r = db.one("SELECT raw_body, received_at FROM readings WHERE source='device' ORDER BY id DESC LIMIT 1")
    if r is None:
        return None, "아직 받은 ESP32 측정값이 없음: ESP32가 값을 보내고 있는지 확인"
    ts, nonce = int(r["received_at"]), secrets.token_hex(8)
    if level == 3:
        db.use_nonce(nonce, time.time())   # ESP32가 이 요청을 서버에 보냈다면 이미 쓴 번호가 된다
    headers = defense.device_headers(level, r["raw_body"], ts, nonce)
    return {"headers": headers, "body": r["raw_body"], "origin": "rebuilt", "packet_id": None}, None


def _material(level, device_level):
    """(재료 dict 또는 None, 실패 이유). 재료: headers, body, origin, packet_id"""
    if level != device_level:
        return _rebuilt_material(level)
    if capture.status == "on":
        p = db.packet_row(db.one("SELECT * FROM packets ORDER BY id DESC LIMIT 1"))
        if p is None:
            return None, "아직 잡힌 패킷이 없음: ESP32가 값을 보내고 있는지 확인"
        if p["encrypted"]:
            return None, "잡힌 패킷이 암호문이라 헤더와 본문을 읽을 수 없음"
        headers, body = _parse_http(p["http_text"])
        return {"headers": headers, "body": body, "origin": "capture", "packet_id": p["id"]}, None

    # 캡처가 꺼진 개발 환경
    req = core.device_info()["last_request"]
    if req is None:
        return None, "아직 받은 ESP32 요청이 없음"
    if level >= 4:
        return None, "4단계: 전송이 암호화되어 있어 도청자는 암호문만 얻음"
    return {"headers": dict(req["headers"]), "body": req["body"], "origin": "server_log", "packet_id": None}, None


def _send(kind, headers, body, level, scope):
    send_headers = {k: v for k, v in headers.items() if k in core.COPY_HEADERS}
    send_headers["content-type"] = "application/json"
    send_headers["x-packetlab-attack"] = config.ATTACK_MARK
    send_headers["x-packetlab-attack-type"] = kind
    # 공격한 학생의 단계로 검증하고, 들어간 값을 그 학생의 것으로 저장하게 한다 (ATTACK_MARK가 맞을 때만 서버가 믿음)
    send_headers["x-packetlab-attack-level"] = str(level)
    if scope:
        send_headers["x-packetlab-attack-user"] = scope
    req = urllib.request.Request(config.ATTACK_TARGET, data=body.encode(), headers=send_headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"{}")
        except ValueError:
            return e.code, {}


def _forge_body(body, temperature, humidity):
    data = json.loads(body)
    t = float(temperature) if temperature is not None else float(data["temperature"])
    h = float(humidity) if humidity is not None else float(data["humidity"])
    # ESP32와 같은 형식으로 만든다 (소수점 둘째 자리, 공백 없음)
    return f'{{"temperature":{t:.2f},"humidity":{h:.2f}}}'


def _display_name(user):
    """교사 화면의 공격 기록에 보이는 이름. 구글 이름(user_metadata)은 학생이 직접 바꿀 수 있으므로
    바꿀 수 없는 학교 메일 아이디를 함께 남긴다."""
    if user is None:
        return None
    if user.email:
        return f"{user.name} ({user.email.split('@')[0]})"[:80]
    return user.name


def run(kind: str, temperature=None, humidity=None, user=None, scope=None):
    level = db.get_level(scope)
    device_level = db.get_level(None)
    detail = {}

    if kind == "sniff":
        p = db.packet_row(db.one("SELECT * FROM packets ORDER BY id DESC LIMIT 1")) if capture.status == "on" else None
        if level != device_level and level >= 4:
            # 실제 ESP32가 4단계가 아니면 지금 잡힌 패킷은 평문이므로, 예전에 잡힌 암호문이 있으면 그것을 보여 준다
            p = db.packet_row(db.one("SELECT * FROM packets WHERE encrypted=1 ORDER BY id DESC LIMIT 1"))
        m, why = _material(level, device_level)
        if m is None:
            success, reason = False, why
            if p and p["encrypted"]:
                detail = {"preview_hex": p["preview_hex"], "total_bytes": p["total_bytes"]}
        else:
            success = True
            reason = "평문이라 값과 헤더가 그대로 보임"
            if "x-device-token" in m["headers"]:
                reason += ": 토큰까지 보임"
            elif "x-signature" in m["headers"]:
                reason += ": 서명도 보이지만 비밀 키가 없으면 새로 만들 수 없음"
            detail = {"headers": m["headers"], "body": m["body"], "origin": m["origin"]}

    elif kind in ("forge", "replay"):
        m, why = _material(level, device_level)
        body = None
        if m is not None:
            body = m["body"]
            if kind == "forge":
                try:
                    body = _forge_body(m["body"], temperature, humidity)
                except (ValueError, KeyError, TypeError):
                    body = None
                    why = "엿본 본문이 측정값 형식이 아니라 값을 바꿀 수 없음: ESP32가 다시 보낸 뒤 재시도"
        if body is None:
            success, reason = False, why
            if m is not None:
                detail = {"origin": m["origin"]}
        else:
            status, resp = _send(kind, m["headers"], body, level, scope)
            success = status == 200
            if success:
                reason = ("서버가 가짜 값을 진짜로 저장함" if kind == "forge"
                          else "서버가 옛날 요청을 다시 받아들여 지난 값을 저장함")
            else:
                reason = (resp.get("error") or {}).get("message", f"HTTP {status}")
            detail = {
                "sent_headers": {k: v for k, v in m["headers"].items() if k in core.COPY_HEADERS},
                "sent_body": body,
                # 위조라면 바꾸기 전 원래 본문도 남겨 화면에서 비교해 보게 한다
                "original_body": m["body"] if kind == "forge" else None,
                "status": status,
                "error_code": (resp.get("error") or {}).get("code"),
                "reading_id": resp.get("id") if success else None,
                "origin": m["origin"],
            }
    else:
        raise ValueError(kind)

    detail["device_level"] = device_level   # 이때 실제 ESP32가 보내던 단계 (재구성 여부를 화면에서 설명)
    attack_id = db.run(
        "INSERT INTO attacks(type, defense_level, success, reason, detail, created_at, user_id, user_name) "
        "VALUES(?,?,?,?,?,?,?,?)",
        (kind, level, int(success), reason, json.dumps(detail, ensure_ascii=False), time.time(),
         scope if scope else (user.id if user else None), _display_name(user)))
    row = db.attack_row(db.one("SELECT * FROM attacks WHERE id=?", (attack_id,)))
    # 학생별 실습이면 다른 학생 화면에 공격 내용이 가지 않게 id만 알린다 (화면은 자기 상태를 다시 불러옴).
    # 교사(관리자 키)의 공격도 마찬가지: 실시간 연결은 로그인 없이 누구나 열 수 있다
    broker.publish("attack", {"id": row["id"]} if config.AUTH_ENABLED else row)
    return row
