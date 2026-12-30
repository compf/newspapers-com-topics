#!/bin/sh
# Serves the site on this computer only. Usage: ./start.sh [port]
cd "$(dirname "$0")" || exit 1
port="${1:-8000}"
echo "Open http://localhost:$port  (Ctrl+C to stop)"
exec python3 -m http.server "$port" --bind 127.0.0.1
