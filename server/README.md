# PacketLab 백엔드 (Python · FastAPI)

ESP32 측정값 수신·검증, 방어 단계, 공격 모듈(도청·위조·재전송), 패킷 캡처, 실시간 스트림을 맡는다.
Next.js(`../src`)는 화면만 맡고 이 서버의 API를 부른다.

```
ESP32 ──POST /api/readings──▶ 백엔드 :8000 ──▶ SQLite
            │ Wi-Fi                 ▲
        scapy 캡처                  │ 위조·재전송 (127.0.0.1로만)
            ▼                       │
        packets 테이블 ──▶ 공격 모듈
Next.js :3000 ◀── REST + SSE(/api/stream)
```

## 설치 (라즈베리파이)

```bash
cd server
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env        # DEVICE_TOKEN, HMAC_SECRET을 펌웨어와 같게(기본 change-me 값은 꼭 바꾸기). CAPTURE_IFACE는 ip -br a 로 확인
```

## 실행

```bash
sudo ./run.sh               # 패킷 캡처 포함 (root 필요)
./run.sh                    # 캡처 없이 (개발용. 공격은 서버가 받은 마지막 요청을 재료로 씀)
```

확인: `curl http://localhost:8000/api/health` → `"capture": "on"`이면 캡처 동작 중.

ESP32 펌웨어의 `HTTP_PORT`는 8000이어야 한다. 방화벽을 쓰면 `sudo ufw allow 8000/tcp`.

## 하드웨어 없이 시험

```bash
./run.sh &                          # 서버
python3 scripts/selftest.py         # 공격 × 방어 15칸이 Notion 표와 같은지 자동 확인
python3 scripts/fake_esp32.py       # 가짜 ESP32가 2초마다 전송 (화면 작업할 때 켜 두기)
```

## API

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| POST | `/api/readings` | ESP32 측정값 수신 (Notion 8번 규칙) |
| GET | `/api/state` | 화면용 상태 한 번에: 방어 단계, ESP32 온라인, 내 센서 값 vs 서버가 믿는 값, 최근 위조(`incident`) |
| GET | `/api/readings/latest` | 서버가 믿는 현재 값 |
| GET | `/api/readings/history?seconds=300` | 그래프용. `source`가 `attack`인 점이 공격으로 들어간 값 |
| GET/PUT | `/api/defense` | 방어 단계 조회·변경 `{"level": 0~4}`. `ADMIN_KEY`를 정했으면 PUT에 `X-Admin-Key` 필요 |
| POST | `/api/attacks` | `{"type": "sniff" \| "forge" \| "replay", "temperature": 40}`. `SUPABASE_URL`을 정했으면 학교 계정 로그인(또는 `X-Admin-Key`) 필요 |
| GET | `/api/attacks`, `/api/attacks/stats` | 공격 기록, 단계별 시도·성공 수와 헤더 비율 |
| GET | `/api/packets/latest`, `/api/packets` | 캡처 패킷 계층 분해 (`layers`), 원문, 타임라인 |
| GET | `/api/stream` | SSE: `state`, `reading`, `packet`, `attack`, `defense`, `timeline`, `reset` |
| GET | `/api/me`, `/api/me/attacks` | 로그인한 학생의 단계별 공격 통계와 공격 기록 (`Authorization: Bearer <Supabase 토큰>`) |
| POST | `/api/reset` | 시연 전 초기화 (0단계, 공격 기록 삭제). `ADMIN_KEY`를 정했으면 `X-Admin-Key` 필요 |
| GET | `/api/health` | 서버·캡처 상태 |

### 위조 장면이 화면에서 사라지지 않게

위조한 값은 ESP32가 2초 뒤 진짜 값으로 덮어쓴다. 그래서 `/api/state`의 `incident`에 최근 8초 안에
성공한 위조·재전송 값을 따로 담는다. 프론트 훅 `usePacketLab()`의 `compromised`가 이 동안 `true`다.

## 4단계 (HTTPS, 여유 있을 때)

```bash
sudo apt install caddy
PI_IP=<라즈베리파이 IP> PROXY_KEY=<.env와 같은 값> sudo -E caddy run --config Caddyfile
```

ESP32는 4단계에서 443으로 보내고, Caddy가 복호화해 8000으로 넘기며 `X-Proxy-Key`를 붙인다.
서버는 이 헤더가 있는 요청만 4단계에서 받아들인다.

## 설계 메모

- 공격 요청은 `config.ATTACK_TARGET`(127.0.0.1의 이 서버)으로만 간다.
- 공격 모듈이 보낸 요청은 실행할 때마다 바뀌는 내부 표시(`X-PacketLab-Attack`)로 구분해 `source=attack`으로 저장한다. 이 표시는 루프백 밖으로 나가지 않는다.
- ESP32 자신의 거부(방어 단계를 바꾼 직후 한 번)는 공격 기록에 넣지 않는다.
- 패킷과 요청은 본문이 같고 3초 이내면 같은 전송으로 보고 타임라인을 만든다.
- DB는 SQLite(`packetlab.db`). MySQL이 꼭 필요하면 `app/db.py`만 바꾸면 된다.
