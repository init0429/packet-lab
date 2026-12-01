#!/usr/bin/env python3
"""가짜 ESP32: 펌웨어와 똑같은 형식으로 2초마다 측정값을 보낸다. 하드웨어 없이 백엔드·화면을 시험할 때 쓴다.

    python3 scripts/fake_esp32.py                       # http://127.0.0.1:8000
    python3 scripts/fake_esp32.py --server http://10.0.0.5:8000
    python3 scripts/fake_esp32.py --once                # 한 번만 보내고 결과 출력

펌웨어처럼 응답의 defense_level에 맞춰 다음 전송 형식을 바꾸고, prev_id로 위조를 감지해 출력한다.
"""
import argparse
import hashlib
import hmac
import json
import math
import os
import random
import secrets
import time
import urllib.error
import urllib.request

TOKEN = os.getenv("DEVICE_TOKEN", "change-me-token")
SECRET = os.getenv("HMAC_SECRET", "change-me-secret")


class FakeDevice:
    def __init__(self, server):
        self.url = server.rstrip("/") + "/api/readings"
        self.level = 0
        self.offset = 0
        self.last_id = None
        self.last_attack = None

    def sign(self, msg):
        return hmac.new(SECRET.encode(), msg.encode(), hashlib.sha256).hexdigest()

    def headers(self, body, level=None):
        level = self.level if level is None else level
        h = {"Content-Type": "application/json"}
        if level == 1:
            h["X-Device-Token"] = TOKEN
        elif level == 2:
            h["X-Signature"] = self.sign(body)
        elif level >= 3:
            ts, nonce = str(int(time.time()) + self.offset), secrets.token_hex(8)
            h.update({"X-Timestamp": ts, "X-Nonce": nonce, "X-Signature": self.sign(f"{ts}.{nonce}.{body}")})
            if level == 4:
                # Caddy를 거친 것처럼 흉내 (시험용). 실제 ESP32는 HTTPS로 Caddy에 보내고 Caddy가 이 헤더를 붙인다
                h["X-Proxy-Key"] = os.getenv("PROXY_KEY", "change-me-proxy")
        return h

    def send(self, t, h_):
        body = f'{{"temperature":{t:.2f},"humidity":{h_:.2f}}}'
        req = urllib.request.Request(self.url, data=body.encode(), headers=self.headers(body), method="POST")
        try:
            with urllib.request.urlopen(req, timeout=3) as r:
                status, data = r.status, json.loads(r.read())
        except urllib.error.HTTPError as e:
            status, data = e.code, json.loads(e.read() or b"{}")
        if "server_time" in data:
            self.offset = int(data["server_time"] - time.time())
        if "defense_level" in data:
            self.level = data["defense_level"]

        note = ""
        if status == 200:
            if self.last_id is not None and data["prev_id"] != self.last_id:
                note = "  [!] 위조 감지 (LED 빨강)"
            la = data.get("last_attack")
            if la and self.last_attack is not None and la["id"] != self.last_attack and la["blocked"]:
                note += "  [+] 공격 차단됨 (LED 파랑)"
            self.last_attack = la["id"] if la else 0
            self.last_id = data["id"]
        return status, data, body, note


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--server", default="http://127.0.0.1:8000")
    ap.add_argument("--interval", type=float, default=2.0)
    ap.add_argument("--once", action="store_true")
    a = ap.parse_args()

    dev = FakeDevice(a.server)
    t0 = time.time()
    while True:
        k = time.time() - t0
        temp = 24 + 0.5 * math.sin(k / 30) + random.uniform(-0.05, 0.05)
        hum = 50 + 3 * math.sin(k / 20) + random.uniform(-0.2, 0.2)
        try:
            status, data, body, note = dev.send(temp, hum)
            if status == 200:
                print(f"[ok] id={data['id']} prev={data['prev_id']} level={dev.level} {body}{note}")
            else:
                print(f"[x] HTTP {status} {data.get('error', {}).get('code')} level={dev.level}")
        except Exception as e:
            print(f"[x] 전송 실패: {e}")
        if a.once:
            break
        time.sleep(a.interval)


if __name__ == "__main__":
    main()
