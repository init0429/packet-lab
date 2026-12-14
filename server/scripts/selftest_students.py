#!/usr/bin/env python3
"""학생별 실습 환경 자동 검증 (하드웨어·Supabase 불필요). 서버를 따로 띄우지 않고 이 스크립트가 직접 띄운다.

    python3 scripts/selftest_students.py

로그인 기능을 켠 상태를 흉내 낸다: 토큰 확인만 시험용으로 바꿔 'student-a', 'student-b' 두 학생과
관리자 키를 쓰는 교사를 만든다. 확인하는 것:
  1. ESP32(가짜)는 교사가 정한 한 단계로만 보내는데, 학생은 각자 고른 단계의 결과표(Notion 4번 표)를 그대로 얻는다
     (학생 단계 == ESP32 단계면 실제 요청, 다르면 재구성한 요청이 재료)
  2. 한 학생의 단계 변경·공격 기록·위조 표시·통계·초기화가 다른 학생에게 보이지 않는다
  3. 교사의 전체 초기화는 모두를 0단계로 돌린다
"""
import json
import os
import socket
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


PORT = free_port()
ADMIN = "selftest-admin-key"
os.environ.update({
    "PORT": str(PORT),
    "DB_PATH": os.path.join(tempfile.mkdtemp(), "students.db"),
    "SUPABASE_URL": "http://supabase.invalid",   # 로그인 기능 켜기 (실제로 접속하지는 않음)
    "ADMIN_KEY": ADMIN,
    "CAPTURE_IFACE": "",
})

import uvicorn  # noqa: E402

from app import auth  # noqa: E402
from app.main import app  # noqa: E402
from fake_esp32 import FakeDevice  # noqa: E402
from selftest import EXPECTED  # noqa: E402


def fake_verify(token):
    if not token.startswith("student-"):
        raise auth.AuthError(401, "LOGIN_REQUIRED")
    return auth.User(id=token, email=f"{token}@bssm.hs.kr", name=token)


auth.verify_token = fake_verify
SERVER = f"http://127.0.0.1:{PORT}"


def call(method, path, body=None, who=None):
    headers = {"Content-Type": "application/json"}
    if who == "admin":
        headers["X-Admin-Key"] = ADMIN
    elif who:
        headers["Authorization"] = f"Bearer {who}"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(SERVER + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


failures = []


def check(cond, msg):
    print(("  [ok] " if cond else "  [x]  ") + msg)
    if not cond:
        failures.append(msg)


def main():
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=PORT, log_level="warning"))
    threading.Thread(target=server.run, daemon=True).start()
    for _ in range(50):
        if server.started:
            break
        time.sleep(0.1)

    A, B = "student-a", "student-b"
    dev = FakeDevice(SERVER)

    print("권한")
    check(call("PUT", "/api/defense", {"level": 2})[0] == 401, "로그인 안 하면 단계 변경 불가")
    check(call("PUT", "/api/device/level", {"level": 2}, A)[0] == 401, "학생은 ESP32 단계 변경 불가 (관리자 키 필요)")
    check(call("POST", "/api/reset/all", None, A)[0] == 401, "학생은 전체 초기화 불가")

    for device_level in (1, 3):
        print(f"\nESP32 전송 {device_level}단계에서 학생 A가 0~4단계를 차례로 실습")
        check(call("PUT", "/api/device/level", {"level": device_level}, "admin")[0] == 200, "교사가 ESP32 단계 설정")
        dev.send(24.0, 50.0)     # 응답의 defense_level을 보고 다음 전송부터 그 단계로
        status, data, _, _ = dev.send(24.31, 51.20)
        check(status == 200 and data["defense_level"] == device_level, f"ESP32는 {device_level}단계로 정상 전송")
        for level in range(5):
            call("PUT", "/api/defense", {"level": level}, A)
            dev.send(24.32, 51.21)
            got = []
            for kind in ("sniff", "forge", "replay"):
                _, r = call("POST", "/api/attacks", {"type": kind, "temperature": 40.0}, A)
                got.append(r["success"])
                origin = (r.get("detail") or {}).get("origin")
                if level < 4:
                    want_origin = "server_log" if level == device_level else "rebuilt"
                    if origin != want_origin:
                        failures.append(f"{level}단계 {kind} 재료 {origin} (기대 {want_origin})")
            check(tuple(got) == EXPECTED[level],
                  f"A {level}단계: 도청·위조·재전송 {got} == 표 {list(EXPECTED[level])}")
        _, st = call("GET", "/api/state", None, A)
        check(st["device_level"] == device_level and st["defense_level"] == 4, "A의 상태: 내 단계 4, ESP32 단계 그대로")

    print("\n학생 사이 분리")
    call("POST", "/api/reset", None, A)
    call("POST", "/api/reset", None, B)
    call("PUT", "/api/device/level", {"level": 0}, "admin")
    dev.send(24.0, 50.0)
    dev.send(24.31, 51.20)
    call("PUT", "/api/defense", {"level": 0}, A)
    call("PUT", "/api/defense", {"level": 3}, B)
    _, sa = call("GET", "/api/defense", None, A)
    _, sb = call("GET", "/api/defense", None, B)
    check(sa["defense_level"] == 0 and sb["defense_level"] == 3, "A는 0단계, B는 3단계를 따로 가짐")

    _, ra = call("POST", "/api/attacks", {"type": "forge", "temperature": 77.0}, A)
    _, rb = call("POST", "/api/attacks", {"type": "forge", "temperature": 66.0}, B)
    check(ra["success"] and not rb["success"], "같은 순간 같은 ESP32 값으로 A(0단계) 위조 성공, B(3단계) 위조 차단")

    _, st_a = call("GET", "/api/state", None, A)
    _, st_b = call("GET", "/api/state", None, B)
    check(st_a["incident"] and st_a["believed_reading"]["temperature"] == 77.0, "A 화면: 위조당함, 서버가 믿는 값 77도")
    check(st_b["incident"] is None and st_b["believed_reading"]["temperature"] != 77.0, "B 화면: A의 위조가 보이지 않음")
    check(st_b["last_attack"]["id"] == rb["id"], "B의 마지막 공격은 B 자신의 것")
    check(st_a["device_reading"] == st_b["device_reading"], "ESP32 진짜 값은 둘이 공용")

    _, la = call("GET", "/api/attacks?limit=200", None, A)
    _, lb = call("GET", "/api/attacks?limit=200", None, B)
    check({r["id"] for r in la} == {ra["id"]} and {r["id"] for r in lb} == {rb["id"]}, "공격 기록 목록은 각자 자기 것만")
    _, hb = call("GET", "/api/readings/history?seconds=60", None, B)
    check(all(p["temperature"] != 77.0 for p in hb), "B의 그래프에 A가 넣은 값이 없음")
    _, sta = call("GET", "/api/attacks/stats", None, A)
    check(sta["by_level"]["3"]["forge"]["attempts"] == 0 and sta["by_level"]["0"]["forge"]["attempts"] == 1,
          "A의 결과표 통계에 B의 공격이 없음")
    _, anon = call("GET", "/api/state")
    check(anon["last_attack"] is None and anon["incident"] is None, "로그인 안 한 화면엔 누구의 공격도 안 보임")
    _, la_admin = call("GET", "/api/attacks?limit=200", None, "admin")
    check({ra["id"], rb["id"]} <= {r["id"] for r in la_admin}, "교사(관리자 키)는 모든 학생 기록을 봄")

    call("POST", "/api/reset", None, A)
    _, la = call("GET", "/api/attacks", None, A)
    _, lb = call("GET", "/api/attacks", None, B)
    _, sb = call("GET", "/api/defense", None, B)
    check(la == [] and len(lb) == 1 and sb["defense_level"] == 3, "A의 초기화는 A만 지우고 B는 그대로")

    call("POST", "/api/reset/all", None, "admin")
    _, lb = call("GET", "/api/attacks", None, B)
    _, sb = call("GET", "/api/defense", None, B)
    check(lb == [] and sb["defense_level"] == 0 and sb["device_level"] == 0, "교사의 전체 초기화는 모두를 0단계로")

    print("\n보안")
    from app import config
    from app.events import broker
    sent = []
    real_publish = broker.publish
    broker.publish = lambda event, data: (sent.append((event, data)), real_publish(event, data))
    dev.send(24.31, 51.20)
    call("POST", "/api/attacks", {"type": "forge", "temperature": 55.0}, A)
    broker.publish = real_publish
    leaked = [d for e, d in sent if e in ("reading", "attack") and set(d) != {"id"}
              and (e == "attack" or d.get("source") == "attack")]
    check(not leaked, "실시간 연결(로그인 없이 열림)에 학생의 공격 값·내용이 실리지 않음")
    _, la_admin = call("GET", "/api/attacks?limit=1", None, "admin")
    check(la_admin and la_admin[0]["user_name"] == "student-a (student-a)", "교사 화면 이름에 바꿀 수 없는 메일 아이디가 붙음")
    check(auth._provider_ok({"app_metadata": {"provider": "google", "providers": ["google"]}})
          and not auth._provider_ok({"app_metadata": {"provider": "email", "providers": ["email"]}})
          and not auth._provider_ok({}), "구글 로그인 계정만 받음 (이메일·비밀번호 가입 거부)")
    old_limit, config.ATTACKS_PER_MINUTE = config.ATTACKS_PER_MINUTE, 3
    codes = [call("POST", "/api/attacks", {"type": "sniff"}, "student-c")[0] for _ in range(4)]
    admin_code = call("POST", "/api/attacks", {"type": "sniff"}, "admin")[0]
    config.ATTACKS_PER_MINUTE = old_limit
    check(codes == [200, 200, 200, 429] and admin_code == 200, f"공격 연타 제한 (1분 3번이면 4번째 429): {codes}")

    server.should_exit = True
    print("\n결과:", "모두 통과" if not failures else f"실패 {len(failures)}개: {failures}")
    sys.exit(0 if not failures else 1)


if __name__ == "__main__":
    main()
