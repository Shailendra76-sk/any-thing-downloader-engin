#!/bin/sh
set -eu

# Chromium needs a virtual display in the upstream session generator.
Xvfb :99 -ac -screen 0 1280x720x16 -nolisten tcp >/tmp/xvfb.log 2>&1 &

# Start token generation locally; it shares this container's outbound IP
# with the Cobalt API. Cobalt reads the generated token from /token.
cd /opt/yt-session-generator
./venv/bin/python potoken-generator.py --bind 127.0.0.1 --port 8080 &

cd /app
exec node src/cobalt
