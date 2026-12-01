"""환경 변수 설정. run.sh가 .env를 읽어 넘겨 준다."""
import os
import secrets

PORT = int(os.getenv("PORT", "8000"))
TLS_PORT = int(os.getenv("TLS_PORT", "443"))          # 4단계: Caddy가 받는 HTTPS 포트

DEVICE_TOKEN = os.getenv("DEVICE_TOKEN", "change-me-token")   # 펌웨어 DEVICE_TOKEN과 같게
HMAC_SECRET = os.getenv("HMAC_SECRET", "change-me-secret")    # 펌웨어 HMAC_SECRET과 같게

PROXY_KEY = os.getenv("PROXY_KEY", "change-me-proxy")         # 4단계: Caddyfile의 X-Proxy-Key와 같게

DB_PATH =os.getenv("DB_PATH", "packetlab.db")
CAPTURE_IFACE = os.getenv("CAPTURE_IFACE", "")        # 예: wlan0. 비우면 패킷 캡처를 끈다
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]

# 공격 모듈은 이 주소로만 요청을 보낸다. 다른 기기나 네트워크를 대상으로 쓸 수 없게 코드에 고정한다.
ATTACK_TARGET = f"http://127.0.0.1:{PORT}/api/readings"
# 공격 모듈이 보낸 요청임을 서버가 구별하기 위한 표시. 실행할 때마다 새로 만들어지고 루프백 밖으로 나가지 않는다.
ATTACK_MARK = secrets.token_hex(16)

STALE_SECONDS = 30        # 3단계: 이보다 오래된 X-Timestamp는 거부
NONCE_KEEP_SECONDS = 120  # 사용한 번호 보관 시간
DEVICE_TIMEOUT = 6        # ESP32 요청이 이 시간 넘게 없으면 오프라인
INCIDENT_SECONDS = 8      # 성공한 공격을 화면에 "위조당함"으로 유지하는 시간
LINK_WINDOW = 3           # 캡처 패킷과 서버 수신 요청을 같은 전송으로 보는 시간 차
