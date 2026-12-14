"""Supabase 로그인 확인. 화면이 보낸 Authorization: Bearer <access token>을 검증한다.

- SUPABASE_URL을 비우면 로그인 기능 전체가 꺼진다 (개발·selftest용, 예전과 같이 누구나 사용).
- 비대칭 서명 키(ES256/RS256, Supabase 기본): {SUPABASE_URL}/auth/v1/.well-known/jwks.json 공개 키로 직접 확인
- 옛 HS256 비밀 키 프로젝트: Supabase에 /auth/v1/user로 물어봐 확인 (비밀 키를 이 서버에 두지 않는다)
- 이메일이 ALLOWED_EMAIL_DOMAIN(@bssm.hs.kr)이 아니면 서명이 맞아도 거부한다.
"""
import hashlib
import hmac
import json
import threading
import time
import urllib.error
import urllib.request
from dataclasses import dataclass

import jwt
from fastapi import HTTPException, Request

from . import config


@dataclass
class User:
    id: str
    email: str | None
    name: str


ADMIN_USER = User(id="admin", email=None, name="관리자")

_jwks = None
if config.AUTH_ENABLED:
    _jwks = jwt.PyJWKClient(f"{config.SUPABASE_URL}/auth/v1/.well-known/jwks.json",
                            cache_jwk_set=True, lifespan=600, timeout=5)

# HS256 확인 결과 잠깐 보관 (요청마다 Supabase에 묻지 않게)
_remote_cache: dict[str, tuple[float, dict]] = {}
_remote_lock = threading.Lock()


class AuthError(HTTPException):
    def __init__(self, status, code):
        super().__init__(status_code=status, detail=code)


def _email_ok(email) -> bool:
    return isinstance(email, str) and email.lower().endswith("@" + config.ALLOWED_EMAIL_DOMAIN)


def _provider_ok(claims) -> bool:
    """구글 로그인으로 만든 계정만 받는다. Supabase에 이메일·비밀번호 가입이 켜져 있어도
    (특히 이메일 확인이 꺼져 있으면) 남의 학교 주소로 가입해 들어오는 것을 막는다."""
    if not config.ALLOWED_PROVIDERS:
        return True
    app = claims.get("app_metadata") or {}
    providers = set(app.get("providers") or []) | {app.get("provider")}
    return bool(providers & config.ALLOWED_PROVIDERS)


def _remote_user(token: str) -> dict:
    key = hashlib.sha256(token.encode()).hexdigest()
    now = time.time()
    with _remote_lock:
        hit = _remote_cache.get(key)
        if hit and hit[0] > now:
            return hit[1]
    req = urllib.request.Request(f"{config.SUPABASE_URL}/auth/v1/user", headers={
        "apikey": config.SUPABASE_PUBLISHABLE_KEY, "Authorization": f"Bearer {token}"})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            u = json.loads(r.read())
    except urllib.error.HTTPError:
        raise AuthError(401, "LOGIN_REQUIRED")
    except (urllib.error.URLError, TimeoutError):
        raise AuthError(503, "AUTH_UNAVAILABLE")
    claims = {"sub": u.get("id"), "email": u.get("email"), "user_metadata": u.get("user_metadata") or {},
              "app_metadata": u.get("app_metadata") or {}}
    with _remote_lock:
        if len(_remote_cache) > 1000:
            _remote_cache.clear()
        _remote_cache[key] = (now + 60, claims)
    return claims


def verify_token(token: str) -> User:
    try:
        alg = jwt.get_unverified_header(token).get("alg")
    except jwt.PyJWTError:
        raise AuthError(401, "LOGIN_REQUIRED")

    if alg in ("ES256", "RS256", "EdDSA"):
        try:
            key = _jwks.get_signing_key_from_jwt(token).key
        except jwt.PyJWKClientConnectionError:
            raise AuthError(503, "AUTH_UNAVAILABLE")
        except jwt.PyJWTError:
            raise AuthError(401, "LOGIN_REQUIRED")
        try:
            claims = jwt.decode(token, key, algorithms=[alg], audience="authenticated",
                                issuer=f"{config.SUPABASE_URL}/auth/v1",
                                options={"require": ["exp", "sub", "iss", "aud"]})
        except jwt.PyJWTError:
            raise AuthError(401, "LOGIN_REQUIRED")
    elif alg == "HS256" and config.SUPABASE_PUBLISHABLE_KEY:
        claims = _remote_user(token)
    else:
        raise AuthError(401, "LOGIN_REQUIRED")

    email = claims.get("email")
    if not _email_ok(email):
        raise AuthError(403, "SCHOOL_ACCOUNT_ONLY")
    if not _provider_ok(claims):
        raise AuthError(403, "SCHOOL_ACCOUNT_ONLY")
    meta = claims.get("user_metadata") or {}
    name = meta.get("full_name") or meta.get("name") or email.split("@")[0]
    return User(id=str(claims["sub"]), email=email, name=str(name)[:60])


def _bearer(request: Request) -> str | None:
    h = request.headers.get("authorization", "")
    if h[:7].lower() == "bearer ":
        return h[7:].strip() or None
    return None


def client_ip(request: Request) -> str:
    """요청한 기기의 IP. Caddy(같은 컴퓨터)를 거쳐 왔으면 Caddy가 붙인 X-Forwarded-For의 마지막 값을 쓴다.
    (Caddy는 밖에서 들어온 X-Forwarded-For를 믿지 않고 실제 접속 IP로 덮어쓴다)"""
    peer = request.client.host if request.client else ""
    if peer in ("127.0.0.1", "::1"):
        fwd = request.headers.get("x-forwarded-for", "")
        if fwd:
            return fwd.split(",")[-1].strip() or peer
    return peer


def admin_key_ok(request: Request) -> bool:
    return bool(config.ADMIN_KEY) and hmac.compare_digest(
        request.headers.get("x-admin-key", "").encode(), config.ADMIN_KEY.encode())


# ---------- FastAPI 의존성 (동기 함수라 별도 스레드에서 돌아 JWKS 요청이 이벤트 루프를 막지 않는다) ----------

def optional_user(request: Request) -> User | None:
    """로그인 기능이 꺼져 있으면 None. 켜져 있으면 로그인한 학생 또는 관리자 키."""
    if admin_key_ok(request):
        return ADMIN_USER
    if not config.AUTH_ENABLED:
        return None
    token = _bearer(request)
    return verify_token(token) if token else None


def require_user(request: Request) -> User | None:
    """공격 실행 등: 로그인 기능이 켜져 있으면 학교 계정 로그인(또는 관리자 키)이 필요."""
    user = optional_user(request)
    if config.AUTH_ENABLED and user is None:
        raise AuthError(401, "LOGIN_REQUIRED")
    return user


# 로그인 기능이 켜져 있는데 로그인하지 않은 사람의 실습 범위: 어느 학생의 것도 아니라 ESP32 값만 보인다
ANONYMOUS_SCOPE = ""


def lab_scope(user: User | None) -> str | None:
    """이 사람의 실습 환경을 가리키는 값.
    None: 공용 (로그인 기능이 꺼진 단일 실습실이거나 관리자 키를 쓴 교사). 방어 단계 = 실제 ESP32 전송 단계
    학생 id: 그 학생만의 방어 단계·공격 기록·위조 표시"""
    if not config.AUTH_ENABLED or user is ADMIN_USER:
        return None
    if user is None:
        return ANONYMOUS_SCOPE
    return user.id


def require_admin(request: Request):
    """방어 단계 변경·초기화.
    ADMIN_KEY를 정했으면 그 키가 필요하고, 안 정했으면 로그인 기능이 켜져 있을 때 로그인만 확인한다."""
    if config.ADMIN_KEY:
        if not admin_key_ok(request):
            raise AuthError(401, "ADMIN_REQUIRED")
        return
    require_user(request)
