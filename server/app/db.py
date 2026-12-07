"""SQLite 저장소. 요청 처리 스레드와 캡처 스레드가 함께 쓰므로 잠금 하나로 감싼다."""
import json
import sqlite3
import threading

from . import config

lock = threading.RLock()
_conn = sqlite3.connect(config.DB_PATH, check_same_thread=False, isolation_level=None)
_conn.row_factory = sqlite3.Row

SCHEMA = """
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    temperature REAL NOT NULL,
    humidity REAL NOT NULL,
    raw_body TEXT NOT NULL,
    source TEXT NOT NULL,              -- device | attack
    attack_type TEXT,                  -- forge | replay (source=attack일 때)
    defense_level INTEGER NOT NULL,
    client_ip TEXT,
    received_at REAL NOT NULL,
    stored_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS packets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    captured_at REAL NOT NULL,
    src_ip TEXT,
    dst_port INTEGER,
    encrypted INTEGER NOT NULL,
    total_bytes INTEGER NOT NULL,
    layers TEXT NOT NULL,              -- JSON: 계층별 바이트 수
    http_text TEXT,                    -- 평문 요청 전체 (암호문이면 NULL)
    preview_hex TEXT,                  -- 암호문 앞부분
    reading_id INTEGER
);
CREATE TABLE IF NOT EXISTS attacks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,                -- sniff | forge | replay
    defense_level INTEGER NOT NULL,
    success INTEGER NOT NULL,
    reason TEXT NOT NULL,
    detail TEXT,                       -- JSON
    created_at REAL NOT NULL,
    user_id TEXT,                      -- 공격한 학생 (Supabase 사용자 id, 로그인 기능이 꺼져 있으면 NULL)
    user_name TEXT
);
CREATE TABLE IF NOT EXISTS nonces (nonce TEXT PRIMARY KEY, created_at REAL NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_readings_received ON readings(received_at);
"""


def init():
    with lock:
        _conn.executescript(SCHEMA)
        # 예전 DB에 공격한 학생 칸 추가
        cols = {r["name"] for r in _conn.execute("PRAGMA table_info(attacks)").fetchall()}
        if "user_id" not in cols:
            _conn.execute("ALTER TABLE attacks ADD COLUMN user_id TEXT")
        if "user_name" not in cols:
            _conn.execute("ALTER TABLE attacks ADD COLUMN user_name TEXT")
        _conn.execute("CREATE INDEX IF NOT EXISTS idx_attacks_user ON attacks(user_id)")
        _conn.execute("INSERT OR IGNORE INTO settings(key, value) VALUES('defense_level', '0')")


def query(sql, args=()):
    with lock:
        return [dict(r) for r in _conn.execute(sql, args).fetchall()]


def one(sql, args=()):
    rows = query(sql, args)
    return rows[0] if rows else None


def run(sql, args=()):
    with lock:
        cur = _conn.execute(sql, args)
        return cur.lastrowid if cur.lastrowid else cur.rowcount


def get_level() -> int:
    return int(one("SELECT value FROM settings WHERE key='defense_level'")["value"])


def set_level(level: int):
    run("UPDATE settings SET value=? WHERE key='defense_level'", (str(level),))


def use_nonce(nonce: str, now: float) -> bool:
    """처음 쓰는 번호면 기록하고 True, 이미 쓴 번호면 False."""
    with lock:
        _conn.execute("DELETE FROM nonces WHERE created_at < ?", (now - config.NONCE_KEEP_SECONDS,))
        cur = _conn.execute("INSERT OR IGNORE INTO nonces(nonce, created_at) VALUES(?, ?)", (nonce, now))
        return cur.rowcount == 1


def packet_row(r):
    if r is None:
        return None
    r = dict(r)
    r["layers"] = json.loads(r["layers"])
    r["encrypted"] = bool(r["encrypted"])
    return r


def attack_row(r):
    if r is None:
        return None
    r = dict(r)
    r.pop("user_id", None)   # 화면에는 이름만 보낸다
    r["success"] = bool(r["success"])
    r["detail"] = json.loads(r["detail"]) if r["detail"] else None
    return r
