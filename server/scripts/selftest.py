#!/usr/bin/env python3
"""공격 × 방어 결과표 자동 검증. 서버를 띄운 상태에서 실행한다 (하드웨어 불필요).

    python3 scripts/selftest.py [--server http://127.0.0.1:8000]
    ADMIN_KEY=... python3 scripts/selftest.py      # 서버에 ADMIN_KEY를 정한 경우

방어 0~4단계마다 가짜 ESP32가 값을 한 번 보낸 뒤 도청·위조·재전송을 실행하고,
Notion 4번 표와 같은 결과가 나오는지 확인한다. 끝나면 방어 0단계로 초기화한다.
"""
import argparse
import json
import os
import sys
import urllib.request

from fake_esp32 import FakeDevice

EXPECTED = {   # 단계: (도청, 위조, 재전송)
    0: (True, True, True),
    1: (True, True, True),
    2: (True, False, True),
    3: (True, False, False),
    4: (False, False, False),
}


def call(server, method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"}
    if os.getenv("ADMIN_KEY"):   # 서버에 ADMIN_KEY를 정했으면 같은 값을 환경 변수로 넘긴다
        headers["X-Admin-Key"] = os.getenv("ADMIN_KEY")
    req = urllib.request.Request(server + path, data=data, method=method, headers=headers)
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--server", default="http://127.0.0.1:8000")
    server = ap.parse_args().server.rstrip("/")

    call(server, "POST", "/api/reset")
    dev = FakeDevice(server)
    ok_all = True
    print("단계 | 도청 | 위조 | 재전송 | ESP32 감지")
    for level in range(5):
        call(server, "PUT", "/api/defense", {"level": level})
        dev.level = level
        status, _, _, _ = dev.send(24.31, 51.20)
        if status != 200:
            print(f"  [x] {level}단계에서 정상 ESP32 요청이 거부됨 (HTTP {status})")
            ok_all = False

        results = []
        for kind in ("sniff", "forge", "replay"):
            r = call(server, "POST", "/api/attacks", {"type": kind, "temperature": 40.0})
            results.append(r["success"])
        _, _, _, note = dev.send(24.33, 51.25)

        marks = []
        for got, want in zip(results, EXPECTED[level]):
            good = got == want
            ok_all &= good
            marks.append(("성공" if got else "실패") + ("" if good else "(!)"))
        print(f"  {level}  | {' | '.join(marks)} | {note.strip() or '-'}")

    stats = call(server, "GET", "/api/attacks/stats")
    state = call(server, "GET", "/api/state")
    call(server, "POST", "/api/reset")
    print("\n통계 0단계:", stats["by_level"]["0"])
    print("상태 키:", ", ".join(state.keys()))
    print("\n결과:", "표와 모두 일치" if ok_all else "표와 다른 칸이 있음 (!) 표시 확인")
    sys.exit(0 if ok_all else 1)


if __name__ == "__main__":
    main()
