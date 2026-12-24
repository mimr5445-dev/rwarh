#!/usr/bin/env bash
# يثبّت APK على المحاكي ويشغّل السيناريو: smoke.sh <apk> <scenario> [outdir]
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
APK="$1"; SCEN="$2"; OUT="${3:-shots}"
PKG=$(node -p "JSON.parse(require('fs').readFileSync('$SCEN')).package")
ACT=$(node -p "JSON.parse(require('fs').readFileSync('$SCEN')).activity")
TAG=$(node -p "JSON.parse(require('fs').readFileSync('$SCEN')).logTag")
mkdir -p "$OUT"
adb install -r "$APK" || exit 1
adb shell settings put secure immersive_mode_confirmations confirmed
adb logcat -c
adb shell am start -W -n "$PKG/$ACT"
OUT="$OUT" node "$HERE/smoke.mjs" "$SCEN"; code=$?
adb logcat -d -s "$TAG:V" AndroidRuntime:E chromium:E DEBUG:F > "$OUT/logcat.txt" 2>/dev/null || true
# اسحب الفيديو الذي صدّره التطبيق على الجهاز نفسه، ليفحصه ffprobe على السيرفر
mkdir -p "$OUT/device"
adb pull /sdcard/Download/RakanKids/. "$OUT/device/" > "$OUT/pull.txt" 2>&1 || true
adb shell run-as dev.rakan.kids ls -la files 2>/dev/null | head -20 >> "$OUT/pull.txt" || true
exit $code
