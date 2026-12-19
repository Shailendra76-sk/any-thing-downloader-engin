#!/bin/sh
set -eu

# Chromium needs a virtual display in the upstream session generator.
Xvfb :99 -ac -screen 0 1280x720x16 -nolisten tcp >/tmp/xvfb.log 2>&1 &

# Start token generation locally; it shares this container's outbound IP
# with the Cobalt API. Cobalt reads the generated token from /token.
cd /opt/yt-session-generator
./venv/bin/python potoken-generator.py --bind 127.0.0.1 --port 8080 &

# Give Chromium time to produce its first token before Cobalt starts.
# If token generation is blocked, Cobalt still starts and can retry later.
attempt=0
until wget -q -O /dev/null http://127.0.0.1:8080/token; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 120 ]; then
    echo "[WARN] YouTube session token was not ready after 4 minutes."
    break
  fi
  sleep 2
done

cd /app
exec node src/cobalt
