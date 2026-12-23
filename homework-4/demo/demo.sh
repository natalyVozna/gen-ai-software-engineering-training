#!/usr/bin/env bash
# Starts the app, shows the three fixed behaviours, stops the app.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

PORT="${PORT:-3122}"
PORT="$PORT" node src/index.js >/dev/null &
SERVER=$!
trap 'kill $SERVER 2>/dev/null || true' EXIT
sleep 1
kill -0 $SERVER 2>/dev/null || { echo "Port $PORT is busy, run: PORT=3200 bash demo/demo.sh"; exit 1; }

show() { echo; echo "== $1"; shift; "$@"; echo; }
show "page 1 returns tasks 1-2" curl -s "localhost:$PORT/tasks?page=1&limit=2"
show "overdue returns only past-due open tasks" curl -s "localhost:$PORT/tasks/overdue"
show "path traversal is blocked (400)" curl -si "localhost:$PORT/files/..%2Fsecret.txt"
show "valid attachment is served" curl -s "localhost:$PORT/files/report.txt"
