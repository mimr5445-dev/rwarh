#!/usr/bin/env bash
# يشغّل السيناريو في Chrome بلا واجهة: browser.sh <chrome> <url> <scenario> <outdir> [WxH]
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
PORT=${PORT:-9333}
SIZE=${SIZE:-900,420}
OUT=${4:-shots}
PROFILE=$(mktemp -d)
"$1" --headless=new --no-sandbox --disable-dev-shm-usage --remote-debugging-port="$PORT" \
  --user-data-dir="$PROFILE" --window-size="$SIZE" --hide-scrollbars \
  --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist \
  --autoplay-policy=no-user-gesture-required --disable-background-timer-throttling \
  --disable-renderer-backgrounding --disable-backgrounding-occluded-windows \
  "$2" > "$PROFILE/log" 2>&1 &
B=$!
trap 'kill $B 2>/dev/null; wait $B 2>/dev/null; rm -rf "$PROFILE"' EXIT
for _ in $(seq 60); do curl -sf "http://127.0.0.1:$PORT/json" > /dev/null && break; sleep 0.5; done
VIEW="${VIEW:-${SIZE/,/x}}" WEB="http://127.0.0.1:$PORT" OUT="$OUT" node "$HERE/smoke.mjs" "$3"
code=$?
if [ $code -ne 0 ]; then echo "---- chrome log"; tail -n 40 "$PROFILE/log"; fi
exit $code
