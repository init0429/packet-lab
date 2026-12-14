"""환경 변수 설정. run.sh가 .env를 읽어 넘겨 준다."""
import os
import secrets

PORT = int(os.getenv("PORT", "8000"))
TLS_PORT = int(os.getenv("TLS_PORT", "443"))          # 4단계: Caddy가 받는 HTTPS 포트

DEVICE_TOKEN = os.getenv("DEVICE_TOKEN", "change-me-token")   # 펌웨어 DEVICE_TOKEN과 같게
HMAC_SECRET = os.getenv("HMAC_SECRET", "change-me-secret")    # 펌웨어 HMAC_SECRET과 같게

PROXY_KEY = os.getenv("PROXY_KEY", "change-me-proxy")         # 4단계: Caddyfile의 X-Proxy-Key와 같게

DB_PATH = os.getenv("DB_PATH", "packetlab.db")
CAPTURE_IFACE = os.getenv("CAPTURE_IFACE", "")        # 예: wlan0. 비우면 패킷 캡처를 끈다
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]

# 방어 단계 변경·초기화에 필요한 관리자 키. 비우면 누구나 바꿀 수 있다 (수업 중 학생이 직접 단계를 바꾸는 경우).
# 정하면 화면에서 이 키를 입력한 사람만 단계를 바꾸고 초기화할 수 있다.
ADMIN_KEY = os.getenv("ADMIN_KEY", "")

# 저장소에 공개된 기본값. 실제 수업에서 이 값을 그대로 쓰면 저장소를 본 누구나 1~4단계를 뚫을 수 있다.
DEFAULT_SECRETS = {"DEVICE_TOKEN": "change-me-token", "HMAC_SECRET": "change-me-secret", "PROXY_KEY": "change-me-proxy"}
USING_DEFAULT_SECRETS = [k for k, v in DEFAULT_SECRETS.items() if globals()[k] == v]

# 학교 구글 계정 로그인 (Supabase). SUPABASE_URL을 비우면 로그인 없이 누구나 쓴다 (개발·selftest용)
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_PUBLISHABLE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY", "")   # 옛 HS256 프로젝트일 때만 필요
ALLOWED_EMAIL_DOMAIN = os.getenv("ALLOWED_EMAIL_DOMAIN", "bssm.hs.kr").lower().lstrip("@")
AUTH_ENABLED = bool(SUPABASE_URL)

MAX_BODY_BYTES = 4096     # ESP32 본문은 수십 바이트. 이보다 크면 받지 않는다
MAX_SSE_CLIENTS = 100     # 실시간 연결(/api/stream) 최대 개수
MAX_SSE_PER_IP = int(os.getenv("MAX_SSE_PER_IP", "10"))          # 한 기기(IP)가 열 수 있는 실시간 연결 수
ATTACKS_PER_MINUTE = int(os.getenv("ATTACKS_PER_MINUTE", "60"))  # 학생(로그인 꺼짐: IP) 한 명이 1분에 실행할 수 있는 공격 수. 0이면 제한 없음

# 로그인 방식 제한: 이 방식으로 만든 계정만 받는다 (Supabase app_metadata.provider). 비우면 확인하지 않음
ALLOWED_PROVIDERS = {p.strip() for p in os.getenv("ALLOWED_PROVIDERS", "google").split(",") if p.strip()}

# 공격 모듈은 이 주소로만 요청을 보낸다. 다른 기기나 네트워크를 대상으로 쓸 수 없게 코드에 고정한다.
ATTACK_TARGET = f"http://127.0.0.1:{PORT}/api/readings"
# 공격 모듈이 보낸 요청임을 서버가 구별하기 위한 표시. 실행할 때마다 새로 만들어지고 루프백 밖으로 나가지 않는다.
ATTACK_MARK = secrets.token_hex(16)

STALE_SECONDS = 30        # 3단계: 이보다 오래된 X-Timestamp는 거부
NONCE_KEEP_SECONDS = 120  # 사용한 번호 보관 시간
DEVICE_TIMEOUT = 6        # ESP32 요청이 이 시간 넘게 없으면 오프라인
INCIDENT_SECONDS = 8      # 성공한 공격을 화면에 "위조당함"으로 유지하는 시간
LINK_WINDOW = 3           # 캡처 패킷과 서버 수신 요청을 같은 전송으로 보는 시간 차
