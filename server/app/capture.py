"""scapy 패킷 캡처. ESP32가 이 서버로 보낸 POST /api/readings 요청을 잡아 계층별로 나눈다.

- 평문(HTTP, 0~3단계): TCP 조각을 모아 요청 하나로 재조립하고, 계층별 바이트 수와 원문을 저장
- 암호문(HTTPS, 4단계): Caddy 포트로 가는 TLS 응용 데이터 레코드를 암호문으로 저장
캡처에는 root 권한이 필요하다 (sudo로 서버 실행).
"""
import json
import logging
import threading
import time

from . import config, core, db
from .events import broker

log = logging.getLogger("packetlab.capture")

MAX_FLOWS = 256     # 동시에 재조립하는 TCP 흐름 수
MAX_BODY = 16384    # 재조립할 본문 최대 크기


class Capture:
    def __init__(self):
        self.flows = {}
        self.lock = threading.Lock()
        self.status = "off"
        self.error = None
        self.sniffer = None

    def start(self):
        if not config.CAPTURE_IFACE:
            self.status = "off"
            log.info("패킷 캡처 꺼짐 (CAPTURE_IFACE 비어 있음)")
            return
        try:
            from scapy.all import AsyncSniffer
            bpf = f"tcp and (dst port {config.PORT} or dst port {config.TLS_PORT})"
            self.sniffer = AsyncSniffer(iface=config.CAPTURE_IFACE, filter=bpf, prn=self.handle, store=False)
            self.sniffer.start()
            time.sleep(0.8)   # 권한·인터페이스 오류는 캡처 스레드 안에서 나므로 잠깐 기다려 확인
            thread = getattr(self.sniffer, "thread", None)
            if thread is None or not thread.is_alive():
                raise RuntimeError("캡처 스레드가 바로 멈춤: sudo로 실행했는지, 인터페이스 이름이 맞는지 확인")
            self.status = "on"
            log.info("패킷 캡처 시작: %s (%s)", config.CAPTURE_IFACE, bpf)
        except Exception as e:  # 권한 부족, 인터페이스 이름 오류 등
            self.status = "error"
            self.error = str(e)
            log.warning("패킷 캡처를 시작하지 못함: %s", e)

    def stop(self):
        if self.sniffer:
            try:
                self.sniffer.stop()
            except Exception:
                pass

    def handle(self, pkt):
        try:
            self.process(pkt)
        except Exception:
            log.exception("패킷 처리 오류")

    # 테스트에서 직접 부를 수 있게 분리
    def process(self, pkt):
        from scapy.layers.inet import IP, TCP

        if IP not in pkt or TCP not in pkt:
            return
        ip, tcp = pkt[IP], pkt[TCP]
        payload = bytes(tcp.payload)
        if not payload:
            return
        frame, ip_bytes, tcp_bytes = len(bytes(pkt)), len(bytes(ip)), len(bytes(tcp))
        sizes = {
            "ethernet": frame - ip_bytes,          # 링크 계층 헤더
            "ip": ip_bytes - tcp_bytes,            # IP 헤더
            "tcp": tcp_bytes - len(payload),       # TCP 헤더
        }
        captured_at = float(pkt.time)

        if tcp.dport == config.TLS_PORT:
            self._encrypted(ip.src, tcp.dport, payload, sizes, captured_at)
            return
        self._plain(ip.src, tcp.sport, ip.dst, tcp.dport, tcp.seq, payload, sizes, captured_at)

    def _encrypted(self, src, dport, payload, sizes, captured_at):
        dev_ip = core.device_info()["ip"]
        if dev_ip and src != dev_ip:
            return
        if payload[0] != 0x17:  # TLS 응용 데이터 레코드만 (핸드셰이크 제외)
            return
        layers = {**sizes, "tls": len(payload)}
        pid = db.run(
            "INSERT INTO packets(captured_at, src_ip, dst_port, encrypted, total_bytes, layers, http_text, preview_hex) "
            "VALUES(?,?,?,?,?,?,?,?)",
            (captured_at, src, dport, 1, sum(layers.values()), json.dumps(layers), None, payload[:48].hex()))
        broker.publish("packet", db.packet_row(db.one("SELECT * FROM packets WHERE id=?", (pid,))))

    def _plain(self, src, sport, dst, dport, seq, payload, sizes, captured_at):
        key = (src, sport, dst, dport)
        now = time.time()
        with self.lock:
            for k in [k for k, f in self.flows.items() if now - f["started"] > 10]:
                del self.flows[k]
            if key not in self.flows and len(self.flows) >= MAX_FLOWS:
                return   # 조각을 끝내지 않는 연결이 쏟아져도 메모리가 늘지 않게
            flow = self.flows.setdefault(key, {"buf": b"", "seqs": set(), "frames": [], "started": now,
                                                "first_at": captured_at})
            if seq in flow["seqs"]:   # 재전송된 TCP 조각은 한 번만
                return
            flow["seqs"].add(seq)
            flow["buf"] += payload
            flow["frames"].append(sizes)

            buf = flow["buf"]
            end = buf.find(b"\r\n\r\n")
            if end < 0:
                if len(buf) > 16384:
                    del self.flows[key]
                return
            head = buf[:end].decode("latin-1")
            if not head.startswith("POST /api/readings"):   # 브라우저의 화면 요청 등은 무시
                del self.flows[key]
                return
            length = 0
            for line in head.split("\r\n")[1:]:
                k, _, v = line.partition(":")
                if k.strip().lower() == "content-length":
                    try:
                        length = int(v.strip() or 0)
                    except ValueError:
                        length = -1
            if not 0 <= length <= MAX_BODY:   # 이상한 길이로 버퍼를 끝없이 키우지 못하게
                del self.flows[key]
                return
            body = buf[end + 4:end + 4 + length]
            if len(body) < length:
                return
            del self.flows[key]

        frames = flow["frames"]
        layers = {
            "ethernet": sum(f["ethernet"] for f in frames),
            "ip": sum(f["ip"] for f in frames),
            "tcp": sum(f["tcp"] for f in frames),
            "http_header": end + 4,
            "body": length,
        }
        http_text = head + "\r\n\r\n" + body.decode("utf-8", "replace")
        pid = db.run(
            "INSERT INTO packets(captured_at, src_ip, dst_port, encrypted, total_bytes, layers, http_text, preview_hex) "
            "VALUES(?,?,?,?,?,?,?,?)",
            (flow["first_at"], src, dport, 0, sum(layers.values()), json.dumps(layers), http_text, None))
        packet = db.one("SELECT * FROM packets WHERE id=?", (pid,))
        core.link_reading_to_packet(packet)
        out = db.packet_row(packet)
        out["frames"] = len(frames)
        broker.publish("packet", out)


capture = Capture()
