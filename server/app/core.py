"""측정값 저장, 패킷과 요청 짝짓기, 화면용 상태 계산."""
import json
import threading
import time

from . import config, db
from .events import broker

# ESP32에 관한 실시간 정보 (DB에 남길 필요 없는 것)
_device = {
    "ip": None,
    "last_seen": 0.0,            # 마지막 요청 시각 (거부된 요청 포함)
    "last_error": None,          # 마지막 거부 이유
    "last_request": None,        # 캡처가 꺼졌을 때 공격 재료로 쓰는 마지막 요청 {headers, body}
}
_device_lock = threading.Lock()

# 공격 재료로 쓰는 헤더 (실제 도청자가 패킷에서 보게 되는 것과 같음)
COPY_HEADERS = ["content-type", "x-device-token", "x-signature", "x-timestamp", "x-nonce"]


def device_info():
    with _device_lock:
        return dict(_device)


def note_device_request(ip, headers, raw, error=None):
    with _device_lock:
        _device["ip"] = ip
        _device["last_seen"] = time.time()
        _device["last_error"] = error
        if error == "BAD_BODY":
            # 측정값 형식이 아닌 요청은 공격 재료로 남기지 않는다 (위조할 값이 없음)
            return
        _device["last_request"] = {
            "headers": {h: headers[h] for h in COPY_HEADERS if h in headers},
            "body": raw,
        }


def reading_row(r):
    if r is None:
        return None
    return {k: r[k] for k in ("id", "temperature", "humidity", "source", "attack_type",
                               "defense_level", "received_at", "stored_at")}


def store_reading(temperature, humidity, raw, source, attack_type, level, ip, received_at):
    """저장하고 (새 id, 저장 직전 서버가 믿던 id)를 돌려준다."""
    with db.lock:
        prev = db.one("SELECT id FROM readings ORDER BY id DESC LIMIT 1")
        stored_at = time.time()
        new_id = db.run(
            "INSERT INTO readings(temperature, humidity, raw_body, source, attack_type, defense_level, "
            "client_ip, received_at, stored_at) VALUES(?,?,?,?,?,?,?,?,?)",
            (temperature, humidity, raw, source, attack_type, level, ip, received_at, stored_at),
        )
    row = db.one("SELECT * FROM readings WHERE id=?", (new_id,))
    broker.publish("reading", reading_row(row))
    if source == "device":
        link_packet_to_reading(row)
    return new_id, (prev["id"] if prev else 0)


def last_attack_for_device():
    a = db.one("SELECT id, success FROM attacks ORDER BY id DESC LIMIT 1")
    return {"id": a["id"], "blocked": not a["success"]} if a else None


# ---------- 패킷 ↔ 요청 짝짓기 (여행 타임라인) ----------

def _timeline(packet, reading):
    return {
        "packet_id": packet["id"],
        "reading_id": reading["id"],
        "captured_at": packet["captured_at"],
        "received_at": reading["received_at"],
        "stored_at": reading["stored_at"],
        "capture_to_receive_ms": round((reading["received_at"] - packet["captured_at"]) * 1000, 1),
        "receive_to_store_ms": round((reading["stored_at"] - reading["received_at"]) * 1000, 1),
    }


def _body_of(http_text):
    return http_text.split("\r\n\r\n", 1)[1] if http_text and "\r\n\r\n" in http_text else None


def link_packet_to_reading(reading):
    """측정값이 저장될 때: 본문이 같고 시각이 가까운 캡처 패킷을 찾는다."""
    w = config.LINK_WINDOW
    for p in db.query(
        "SELECT * FROM packets WHERE reading_id IS NULL AND encrypted=0 AND captured_at BETWEEN ? AND ? "
        "ORDER BY id DESC", (reading["received_at"] - w, reading["received_at"] + w)):
        if _body_of(p["http_text"]) == reading["raw_body"]:
            db.run("UPDATE packets SET reading_id=? WHERE id=?", (reading["id"], p["id"]))
            broker.publish("timeline", _timeline(p, reading))
            return


def link_reading_to_packet(packet):
    """패킷이 캡처될 때: 이미 저장된 같은 본문의 측정값을 찾는다 (캡처가 늦게 처리된 경우)."""
    body = _body_of(packet["http_text"])
    if body is None:
        return
    w = config.LINK_WINDOW
    r = db.one(
        "SELECT * FROM readings WHERE source='device' AND raw_body=? AND received_at BETWEEN ? AND ? "
        "AND id NOT IN (SELECT reading_id FROM packets WHERE reading_id IS NOT NULL) ORDER BY id DESC LIMIT 1",
        (body, packet["captured_at"] - w, packet["captured_at"] + w))
    if r:
        db.run("UPDATE packets SET reading_id=? WHERE id=?", (r["id"], packet["id"]))
        broker.publish("timeline", _timeline(packet, r))


def timeline_for_packet(packet):
    if not packet or not packet.get("reading_id"):
        return None
    r = db.one("SELECT * FROM readings WHERE id=?", (packet["reading_id"],))
    return _timeline(packet, r) if r else None


# ---------- 화면용 상태 ----------

def state():
    now = time.time()
    dev = device_info()
    device = db.one("SELECT * FROM readings WHERE source='device' ORDER BY id DESC LIMIT 1")
    believed = db.one("SELECT * FROM readings ORDER BY id DESC LIMIT 1")
    last = db.attack_row(db.one("SELECT * FROM attacks ORDER BY id DESC LIMIT 1"))

    # 위조·재전송이 성공하면 ESP32가 2초 뒤 진짜 값으로 덮어쓴다.
    # 화면에서 그 순간을 놓치지 않도록, 성공한 공격으로 들어간 값을 잠시 따로 알려 준다.
    incident = None
    injected = db.one(
        "SELECT * FROM readings WHERE source='attack' AND stored_at > ? ORDER BY id DESC LIMIT 1",
        (now - config.INCIDENT_SECONDS,))
    # 그 뒤에 더 최근 공격이 막혔다면 차단 결과를 우선한다 (위조 표시가 차단을 가리지 않게)
    if injected and last and not last["success"] and last["created_at"] > injected["stored_at"]:
        injected = None
    if injected:
        incident = {
            "type": injected["attack_type"],
            "reading": reading_row(injected),
            "until": injected["stored_at"] + config.INCIDENT_SECONDS,
        }

    online = dev["last_seen"] > 0 and now - dev["last_seen"] < config.DEVICE_TIMEOUT
    return {
        "server_time": now,
        "defense_level": db.get_level(),
        "encrypted": db.get_level() >= 4,
        "device": {
            "online": online,
            "ip": dev["ip"],
            "last_seen": dev["last_seen"] or None,
            "last_error": dev["last_error"],
        },
        "device_reading": reading_row(device),      # ESP32가 마지막으로 보낸 진짜 값
        "believed_reading": reading_row(believed),  # 서버가 지금 믿는 값
        "incident": incident,                       # 최근 성공한 위조·재전송 (없으면 null)
        "last_attack": last,
    }


def history(seconds: int):
    since = time.time() - seconds
    return [reading_row(r) for r in db.query(
        "SELECT * FROM readings WHERE received_at > ? ORDER BY id", (since,))]


def stats():
    rows = db.query("SELECT defense_level, type, COUNT(*) AS attempts, SUM(success) AS successes "
                    "FROM attacks GROUP BY defense_level, type")
    table = {lvl: {t: {"attempts": 0, "successes": 0} for t in ("sniff", "forge", "replay")} for lvl in range(5)}
    for r in rows:
        table[r["defense_level"]][r["type"]] = {"attempts": r["attempts"], "successes": r["successes"] or 0}
    latest = db.packet_row(db.one("SELECT * FROM packets WHERE encrypted=0 ORDER BY id DESC LIMIT 1"))
    header_ratio = None
    if latest:
        L = latest["layers"]
        total = sum(L.values())
        header_ratio = round((total - L.get("body", 0)) / total, 3) if total else None
    return {"by_level": table, "header_ratio": header_ratio}


def reset():
    """시연 전 초기화: 방어 0단계, 공격 기록·번호 삭제. 측정값과 패킷은 남긴다."""
    with db.lock:
        db.set_level(0)
        db.run("DELETE FROM attacks")
        db.run("DELETE FROM nonces")
    broker.publish("reset", {"defense_level": 0})
    broker.publish("defense", {"defense_level": 0})


def to_json(obj):
    return json.dumps(obj, ensure_ascii=False)
