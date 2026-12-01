#!/usr/bin/env bash
# PacketLab 백엔드 실행. 패킷 캡처를 쓰려면 sudo ./run.sh
set -e
cd "$(dirname "$0")"
set -a
[ -f .env ] && . ./.env
set +a
PY=python3
[ -x .venv/bin/python ] && PY=.venv/bin/python
exec "$PY" -m uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}"
