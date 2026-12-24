#!/usr/bin/env bash
# بناء APK لركن الصغار بأدوات SDK فقط (بلا Gradle): aapt2 + javac + d8 + zipalign + apksigner.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"      # مجلد kids
ANDROID_DIR="$ROOT/android"
: "${ANDROID_HOME:?Set ANDROID_HOME}"
ANDROID_JAR="${ANDROID_JAR:-$ANDROID_HOME/platforms/android-35/android.jar}"
BUILD_TOOLS="${BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.0}"
WEB_DIST="${WEB_DIST:-$ROOT/dist}"
KEYSTORE="${KEYSTORE:-$HOME/.android/debug.keystore}"
OUT_DIR="${OUT_DIR:-$ANDROID_DIR/out}"
VERSION_CODE="$(sed -n 's/^VERSION_CODE=//p' "$ANDROID_DIR/version.properties")"
VERSION_NAME="$(sed -n 's/^VERSION_NAME=//p' "$ANDROID_DIR/version.properties")"
[[ "$VERSION_CODE" =~ ^[0-9]+$ ]] || { echo "VERSION_CODE غير صالح" >&2; exit 1; }
[[ -f "$WEB_DIST/index.html" ]] || { echo "لا توجد حزمة ويب في $WEB_DIST" >&2; exit 1; }
[[ -f "$ANDROID_JAR" ]] || { echo "android.jar غير موجود: $ANDROID_JAR" >&2; exit 1; }
[[ -x "$BUILD_TOOLS/aapt2" ]] || { echo "build-tools غير موجودة: $BUILD_TOOLS" >&2; exit 1; }
[[ -f "$KEYSTORE" ]] || { echo "مفتاح التوقيع غير موجود: $KEYSTORE" >&2; exit 1; }

WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/res" "$WORK/assets/web" "$WORK/classes" "$WORK/dex" "$OUT_DIR"
cp -R "$ANDROID_DIR/app/src/main/res/." "$WORK/res/"
cp -R "$WEB_DIST/." "$WORK/assets/web/"
# لا نشحن ملفات المصادر أو الخرائط.
find "$WORK/assets/web" -name '*.map' -delete
find "$WORK/assets/web" -name '.DS_Store' -delete

"$BUILD_TOOLS/aapt2" compile --dir "$WORK/res" -o "$WORK/res.zip"
"$BUILD_TOOLS/aapt2" link \
  -I "$ANDROID_JAR" \
  --manifest "$ANDROID_DIR/app/src/main/AndroidManifest.xml" \
  --java "$WORK/gen" \
  -A "$WORK/assets" \
  -R "$WORK/res.zip" --auto-add-overlay \
  --min-sdk-version 29 --target-sdk-version 35 \
  --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  -o "$WORK/base.apk"

mkdir -p "$WORK/gen"
find "$ANDROID_DIR/app/src/main/java" "$WORK/gen" -name '*.java' > "$WORK/sources.txt"
javac -encoding UTF-8 -source 11 -target 11 \
  -bootclasspath "$ANDROID_JAR:$BUILD_TOOLS/core-lambda-stubs.jar" \
  -d "$WORK/classes" @"$WORK/sources.txt"
jar cf "$WORK/classes.jar" -C "$WORK/classes" .
"$BUILD_TOOLS/d8" --min-api 29 --lib "$ANDROID_JAR" --output "$WORK/dex" "$WORK/classes.jar"
(cd "$WORK/dex" && zip -q -j "$WORK/base.apk" classes.dex)

"$BUILD_TOOLS/zipalign" -p -f 4 "$WORK/base.apk" "$WORK/aligned.apk"
OUT="$OUT_DIR/RakanKids-v$VERSION_NAME.apk"
"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" --ks-key-alias androiddebugkey \
  --ks-pass pass:android --key-pass pass:android \
  --min-sdk-version 29 --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$OUT" "$WORK/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --min-sdk-version 29 --verbose --print-certs "$OUT" | head -n 12
"$BUILD_TOOLS/aapt2" dump badging "$OUT" | head -n 3
ls -lh "$OUT"
sha256sum "$OUT" | tee "$OUT.sha256"
