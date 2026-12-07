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
| `/login` | 학교 구글 계정(@bssm.hs.kr) 로그인. `/join`, `/find`는 여기로 이동 (처음 로그인하면 자동 가입) |
| `/homee` | 대시보드: 내 센서 값 vs 서버가 믿는 값, 방어 단계, 공격 빠른 실행 |
| `/packets` | 캡처한 패킷의 계층 분해, 평문·암호문 내용, 전송 타임라인 |
| `/attack` | 공격 콘솔: 도청·위조·재전송 실행과 자세한 결과 |
| `/defense` | 방어 단계 설명과 변경, 시연 전 초기화 |
| `/history` | 공격 × 방어 결과표, 온도 그래프, 전체 공격 기록 |
| `/mission` | 단계별 미션과 달성 여부 (공격 기록으로 자동 판단) |
| `/help`, `/account` | 도움말, 내 프로필·내 공격 기록과 실험실 연결 상태 |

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

## 학교 계정 로그인 설정 (Supabase)

설정하지 않으면 로그인 없이 누구나 쓸 수 있습니다 (개발용). 수업에서 쓰려면 한 번만 아래를 해 둡니다.

1. [Supabase](https://supabase.com)에서 새 프로젝트를 만듭니다.
2. **SQL Editor**에 `supabase/migrations/20261207000000_school_login.sql` 내용을 붙여 넣고 실행합니다 (학생 프로필 테이블, 학교 계정만 가입되게 하는 함수).
3. **Authentication > Hooks**에서 *Before User Created* 훅을 켜고 Postgres 함수 `public.hook_school_email_only`를 고릅니다.
4. [Google Cloud Console](https://console.cloud.google.com/apis/credentials)에서 OAuth 클라이언트(웹 애플리케이션)를 만듭니다. 승인된 리디렉션 URI에 Supabase의 **Authentication > Sign In / Providers > Google** 화면에 나오는 Callback URL(`https://<프로젝트>.supabase.co/auth/v1/callback`)을 넣습니다. 학교 Google Workspace 안에서만 쓰려면 동의 화면 사용자 유형을 *내부*로 둡니다.
5. Supabase **Authentication > Sign In / Providers > Google**을 켜고 4의 클라이언트 ID와 보안 비밀을 넣습니다.
6. Supabase **Authentication > URL Configuration**의 Site URL과 Redirect URLs에 화면 주소의 `/auth/callback`을 넣습니다 (예: `http://10.0.0.5:3000/auth/callback`).
7. 값 넣기
   - 화면 `.env.local`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Project Settings > API Keys의 publishable 키)
   - 백엔드 `server/.env`: `SUPABASE_URL` (같은 주소)

학교 계정 확인은 세 곳에서 합니다: 구글 로그인 창(`hd` 힌트), Supabase 가입 훅, 백엔드 토큰 검증. 로그인하면 공격 콘솔에서 실행한 공격이 내 이름으로 저장되고 `/account`에 내 기록이 보입니다.

## 배포 (도메인 + Caddy)

학교 서버 한 대(예: `10.150.1.30`)에서 백엔드·화면·Caddy를 모두 돌리고, 도메인 하나로 들어가게 하는 방법입니다.
`npm start`만 하면 화면은 **3000번 포트**에서만 열리기 때문에 `http://도메인`(80번)으로는 들어가지지 않습니다. Caddy가 80번을 받아 화면(3000)과 API(8000)로 나눠 줍니다.

```
브라우저 ── http://도메인 ──▶ Caddy :80 ─┬─ /api/*  ──▶ FastAPI :8000
                                          └─ 나머지 ──▶ Next.js :3000
ESP32 0~3단계 ── http://IP:8000/api/readings ──▶ FastAPI
ESP32 4단계  ── https://IP/api/readings ──▶ Caddy :443 (tls internal, X-Proxy-Key 추가) ──▶ FastAPI
```

1. **DNS**: A 레코드를 서버 IP로 (예: `패킷.실험실.웹.한국 → 10.150.1.30`). 내부 IP라 학교 네트워크 안에서만 열립니다.
2. **Caddy 설치**: [공식 설치 안내](https://caddyserver.com/docs/install)의 Debian/Raspberry Pi 방법 (`apt install caddy`).
3. **`server/.env`** (`server/.env.example` 참고)
   - `SITE_DOMAIN=xn--7r7br8b.xn--3v4ba966l.xn--yq5b.xn--3e0b707e` (한글 도메인은 퓨니코드로. `python3 -c "print('패킷.실험실.웹.한국'.encode('idna').decode())"`)
   - `PI_IP=10.150.1.30`, `PROXY_KEY`, `DEVICE_TOKEN`, `HMAC_SECRET`은 기본값에서 바꾸기
4. **화면 빌드**: 저장소 루트 `.env.local`에 `NEXT_PUBLIC_API_URL=/` (+ 로그인을 쓰면 Supabase 값) 적고 `npm ci && npm run build`. `NEXT_PUBLIC_` 값을 바꾸면 다시 빌드해야 합니다.
5. **서비스 등록** (`deploy/` 파일 안의 `/home/pi/packet-lab`과 `User=pi`를 실제 값으로 바꾼 뒤)
   ```bash
   sudo cp deploy/packetlab-api.service deploy/packetlab-web.service /etc/systemd/system/
   sudo cp server/Caddyfile /etc/caddy/Caddyfile      # caddy 사용자는 홈 폴더를 못 읽는다
   sudo mkdir -p /etc/systemd/system/caddy.service.d
   sudo cp deploy/caddy-override.conf /etc/systemd/system/caddy.service.d/packetlab.conf
   sudo systemctl daemon-reload
   sudo systemctl enable --now packetlab-api packetlab-web
   sudo systemctl restart caddy
   ```
6. **확인**: `curl -I http://localhost:3000`, `curl http://localhost:8000/api/health`, 그리고 `http://패킷.실험실.웹.한국`. 로그는 `journalctl -u packetlab-web -u packetlab-api -u caddy -f`.
7. **로그인을 쓰면**: Supabase URL Configuration의 Site URL과 Redirect URLs에 `http://패킷.실험실.웹.한국/auth/callback`을 넣습니다.

**안 들어가질 때 점검** (위에서부터 차례로)
```bash
systemctl status caddy packetlab-web packetlab-api --no-pager   # 셋 다 active (running)인지
journalctl -u caddy -n 30 --no-pager                            # Caddy 실패 이유
sudo ss -ltnp | grep -E ':(80|443|3000|8000) '                  # 80·443은 caddy, 3000은 node, 8000은 python
curl -I http://127.0.0.1:3000                                   # 화면 자체
curl -I -H "Host: xn--7r7br8b.xn--3v4ba966l.xn--yq5b.xn--3e0b707e" http://127.0.0.1/   # Caddy를 거친 화면
getent hosts xn--7r7br8b.xn--3v4ba966l.xn--yq5b.xn--3e0b707e   # 접속하는 PC에서: 서버 IP가 나오는지
```
- `status=203/EXEC`: `ExecStart`의 파일을 실행할 수 없음 (node 경로, `run.sh` 권한)
- Caddy `permission denied`: Caddyfile을 `/etc/caddy`로 복사했는지
- Caddy `address already in use`: 80·443을 다른 웹 서버(nginx, apache2)가 쓰는 중 → `sudo systemctl disable --now nginx apache2`
- 서버에서는 되는데 PC에서 안 되면: PC가 학교 내부망에 있는지, 방화벽(`sudo ufw allow 80,443,8000/tcp`)

대시보드는 HTTP입니다. 내부 IP라 Let's Encrypt 인증서를 받을 수 없기 때문입니다 (공개 IP가 생기면 `SITE_DOMAIN` 앞의 `http://`만 지우면 Caddy가 자동으로 HTTPS를 붙입니다). 방화벽을 쓰면 80, 443, 8000번을 엽니다.

## 안전

공격 모듈은 `127.0.0.1`의 이 서버로만 요청을 보내도록 코드에 고정되어 있습니다. 다른 기기나 네트워크를 대상으로 쓸 수 없습니다.
