# PacketLab 패킷 실험실

ESP32가 Wi-Fi로 보내는 온도·습도 값을 라즈베리파이 서버가 받는 동안, 그 통신을 **도청·위조·재전송**해 보고
방어 단계(0~4)를 올리며 어떤 공격이 막히는지 직접 확인하는 네트워크 보안 실습 도구입니다.

```
ESP32 ──Wi-Fi──▶ 라즈베리파이 백엔드 (FastAPI :8000) ──▶ SQLite
                         ▲  REST + SSE
                         │
                 Next.js 화면 (:3000)
```

| 폴더 | 내용 |
| --- | --- |
| `src/` | Next.js 16 화면 (React 19, Tailwind 4) |
| `server/` | Python 백엔드: 측정값 검증, 방어 단계, 공격 모듈, 패킷 캡처. 자세한 내용은 [server/README.md](server/README.md) |

## 빠르게 실행하기 (하드웨어 없이)

```bash
# 1. 백엔드
cd server
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env
./run.sh &                       # 캡처 없이 실행. 패킷까지 보려면 sudo ./run.sh
python3 scripts/fake_esp32.py &  # 가짜 ESP32가 2초마다 값을 보냄

# 2. 화면 (다른 터미널, 저장소 루트에서)
npm install
npm run dev
```

브라우저에서 http://localhost:3000 을 열고 로그인하면 `/homee` 대시보드로 들어갑니다.
화면은 기본으로 "화면을 연 호스트의 8000번 포트"를 백엔드로 씁니다. 다른 주소면 `.env.example`을 `.env.local`로 복사해
`NEXT_PUBLIC_API_URL`을 적어 주세요.

## 화면

| 경로 | 화면 |
| --- | --- |
| `/` | 시작 (회원가입 · 로그인) |
| `/login`, `/join`, `/find` | 로그인, 회원가입, 비밀번호 찾기 (아직 서버와 연결 전) |
| `/homee` | 대시보드: 내 센서 값 vs 서버가 믿는 값, 방어 단계, 공격 빠른 실행 |
| `/packets` | 캡처한 패킷의 계층 분해, 평문·암호문 내용, 전송 타임라인 |
| `/attack` | 공격 콘솔: 도청·위조·재전송 실행과 자세한 결과 |
| `/defense` | 방어 단계 설명과 변경, 시연 전 초기화 |
| `/history` | 공격 × 방어 결과표, 온도 그래프, 전체 공격 기록 |
| `/mission` | 단계별 미션과 달성 여부 (공격 기록으로 자동 판단) |
| `/help`, `/account` | 도움말, 계정과 실험실 연결 상태 |

실험실 화면(`/homee` 이하)은 `src/app/(lab)/` 아래에 있고 사이드바를 `src/app/(lab)/layout.js`에서 함께 씁니다.
백엔드 호출은 `src/lib/packetlab.js`, 실시간 상태는 `src/hooks/usePacketLab.js`, 화면 문구와 기대 결과표는 `src/lib/labText.js`에 모아 두었습니다.

## 방어 단계와 기대 결과

| 단계 | 방어 | 도청 | 위조 | 재전송 |
| --- | --- | --- | --- | --- |
| 0 | 없음 | 성공 | 성공 | 성공 |
| 1 | 고정 토큰 | 성공 | 성공 | 성공 |
| 2 | HMAC 서명 | 성공 | 차단 | 성공 |
| 3 | 서명 + 시각 + 일회용 번호 | 성공 | 차단 | 차단 |
| 4 | TLS (Caddy) | 차단 | 차단 | 차단 |

`server/scripts/selftest.py`가 이 표를 자동으로 확인합니다.

## 안전

공격 모듈은 `127.0.0.1`의 이 서버로만 요청을 보내도록 코드에 고정되어 있습니다. 다른 기기나 네트워크를 대상으로 쓸 수 없습니다.
