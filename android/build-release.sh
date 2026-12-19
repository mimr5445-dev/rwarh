#!/usr/bin/env bash
# Standalone native build. The permanent upload key is required; never generate or rotate it here.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
: "${ANDROID_JAR:?Set ANDROID_JAR to platforms/android-35/android.jar}"
: "${ANDROID_TOOLS:?Set ANDROID_TOOLS to build-tools/35.0.0}"
: "${ANDROID_NDK:?Set ANDROID_NDK to the Android NDK root (required to embed librakan_engine.so)}"
command -v openssl >/dev/null 2>&1 || { echo "OpenSSL is required" >&2; exit 1; }
VERSION_CODE="$(sed -n 's/^VERSION_CODE=//p' version.properties | tail -n 1)"
VERSION_NAME="$(sed -n 's/^VERSION_NAME=//p' version.properties | tail -n 1)"
[[ "$VERSION_CODE" =~ ^[0-9]+$ ]] || { echo "Invalid VERSION_CODE" >&2; exit 1; }
[[ "$VERSION_NAME" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Invalid VERSION_NAME" >&2; exit 1; }
STUDIO_COUNT="$(grep -c '"id"[[:space:]]*:' android/studios.json)"
[[ "$STUDIO_COUNT" == "7" ]] || { echo "Expected seven native studios" >&2; exit 1; }
for ID in battle action story strategy explainer history free; do
  grep -Eq "\"id\"[[:space:]]*:[[:space:]]*\"$ID\"" android/studios.json || {
    echo "Missing native studio: $ID" >&2; exit 1;
  }
done
: "${RAKAN_RELEASE_STORE:?Set RAKAN_RELEASE_STORE to the permanent PKCS12 keystore}"
: "${RAKAN_STORE_PASSWORD:?Set RAKAN_STORE_PASSWORD}"
ALIAS="${RAKAN_KEY_ALIAS:-upload}"
[[ "$ALIAS" == "upload" ]] || { echo "The unified signing alias must be upload" >&2; exit 1; }
[[ -f "$RAKAN_RELEASE_STORE" ]] || { echo "Keystore not found: $RAKAN_RELEASE_STORE" >&2; exit 1; }
OUT_NAME="App-v${VERSION_NAME}.apk"
D="$(mktemp -d)"; trap 'rm -rf "$D"' EXIT
OUT="$D/$OUT_NAME"
mkdir -p "$D"/{classes,dex,assets/frames,assets/sound,res/drawable,java,lib/arm64-v8a}

# Build native engine library and stage it for packaging
ENGINE_BUILD="$D/engine-build"
cmake -S engine -B "$ENGINE_BUILD" \
  -DCMAKE_TOOLCHAIN_FILE="$ANDROID_NDK/build/cmake/android.toolchain.cmake" \
  -DANDROID_ABI=arm64-v8a \
  -DANDROID_PLATFORM=android-26 \
  -DCMAKE_BUILD_TYPE=Release
cmake --build "$ENGINE_BUILD" --config Release -j"$(nproc)"
SO_PATH="$ENGINE_BUILD/librakan_engine.so"
[[ -f "$SO_PATH" ]] || { echo "Failed to build librakan_engine.so" >&2; exit 1; }
cp "$SO_PATH" "$D/lib/arm64-v8a/librakan_engine.so"
file "$SO_PATH" | grep -q "ELF 64-bit LSB shared object, ARM aarch64" || {
  echo "librakan_engine.so is not a valid arm64 ELF" >&2; exit 1;
}

for f in public/frames/*.webp; do
  case "$f" in *-poster.webp|*-thumb.webp) ;; *) cp "$f" "$D/assets/frames/";; esac
done
for NAME in wind rain crowd drums night score; do
  [[ -f "public/sound/$NAME.wav" ]] || { echo "Missing native sound: $NAME.wav" >&2; exit 1; }
  cp "public/sound/$NAME.wav" "$D/assets/sound/"
done
cp -R android/res/. "$D/res/"
cp public/icon-192.png "$D/res/drawable/app_icon.png"
cp android/demo.json "$D/assets/demo.json"
cp android/studios.json "$D/assets/studios.json"
cp public/director-v2.md "$D/assets/director.md"
cp android/update.properties "$D/assets/update.properties"
cp version.properties "$D/assets/version.properties"
"$ANDROID_TOOLS/aapt2" compile --dir "$D/res" -o "$D/resources.zip"
"$ANDROID_TOOLS/aapt2" link -I "$ANDROID_JAR" --manifest android/AndroidManifest.xml --java "$D/java" -A "$D/assets" -R "$D/resources.zip" -0 wav --min-sdk-version 26 --target-sdk-version 35 --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" --replace-version -o "$D/base.apk"
find android/src "$D/java" -name '*.java' -print0 | xargs -0 javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$ANDROID_JAR:$ANDROID_TOOLS/core-lambda-stubs.jar" -d "$D/classes"
jar cf "$D/classes.jar" -C "$D/classes" .
"$ANDROID_TOOLS/d8" --min-api 26 --lib "$ANDROID_JAR" --output "$D/dex" "$D/classes.jar"
(cd "$D/dex" && zip -q -j "$D/base.apk" classes.dex)
# Embed the native library
(cd "$D" && zip -q -r base.apk lib)
"$ANDROID_TOOLS/zipalign" -p -f 4 "$D/base.apk" "$D/aligned.apk"
export RAKAN_STORE_PASSWORD
KEY_PASS_ENV=RAKAN_STORE_PASSWORD
if [[ -n "${RAKAN_KEY_PASSWORD:-}" ]]; then
  export RAKAN_KEY_PASSWORD
  KEY_PASS_ENV=RAKAN_KEY_PASSWORD
fi
# The app manifest stays at minSdk 26. Include API 23 in signature generation
# and verification so apksigner also emits and checks the required JAR (v1)
# signature instead of skipping it when a v2 signature is present.
SIGNATURE_MIN_SDK=23
"$ANDROID_TOOLS/apksigner" sign \
  --min-sdk-version "$SIGNATURE_MIN_SDK" \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --v4-signing-enabled false --ks "$RAKAN_RELEASE_STORE" --ks-key-alias "$ALIAS" \
  --ks-pass env:RAKAN_STORE_PASSWORD --key-pass "env:$KEY_PASS_ENV" \
  --out "$OUT" "$D/aligned.apk"
VERIFY="$("$ANDROID_TOOLS/apksigner" verify --min-sdk-version "$SIGNATURE_MIN_SDK" --verbose --print-certs "$OUT")"
printf '%s\n' "$VERIFY"
for scheme in 1 2 3; do
  grep -Eq "v${scheme} scheme.*true" <<<"$VERIFY" || { echo "Missing v${scheme} signature" >&2; exit 1; }
done
normalize_cert() { printf '%s' "$1" | tr -d '[:space:]' | tr -d ':' | tr 'A-F' 'a-f'; }
APK_CERT="$(printf '%s\n' "$VERIFY" | sed -n -E 's/.*SHA-256 digest:[[:space:]]*//p' | sed -n '1p')"
if ! keytool -list -rfc -keystore "$RAKAN_RELEASE_STORE" \
  -storepass:env RAKAN_STORE_PASSWORD -alias "$ALIAS" > "$D/upload-cert.pem"; then
  echo "Cannot read the permanent upload certificate" >&2; exit 1;
fi
KS_CERT="$(openssl x509 -in "$D/upload-cert.pem" -noout -fingerprint -sha256 2>/dev/null | sed -n -E 's/.*[Ff]ingerprint=[[:space:]]*//p' | sed -n '1p' || true)"
[[ -n "$KS_CERT" ]] || { echo "Cannot calculate the upload certificate SHA-256" >&2; exit 1; }
APK_CERT="$(normalize_cert "$APK_CERT")"; KS_CERT="$(normalize_cert "$KS_CERT")"
[[ -n "$APK_CERT" && -n "$KS_CERT" && "$APK_CERT" == "$KS_CERT" ]] || {
  echo "APK signer does not match the permanent keystore certificate" >&2; exit 1;
}
BADGING="$("$ANDROID_TOOLS/aapt2" dump badging "$OUT")"
grep -q "versionCode='$VERSION_CODE'" <<<"$BADGING" || { echo "versionCode mismatch" >&2; exit 1; }
grep -q "versionName='$VERSION_NAME'" <<<"$BADGING" || { echo "versionName mismatch" >&2; exit 1; }
EXPECTED_SOUNDS="$(printf '%s\n' assets/sound/{crowd,drums,night,rain,score,wind}.wav | sort)"
ACTUAL_SOUNDS="$(jar tf "$OUT" | sed -n 's#^\(assets/sound/[^/]*\.wav\)$#\1#p' | sort)"
[[ "$ACTUAL_SOUNDS" == "$EXPECTED_SOUNDS" ]] || {
  echo "APK must contain exactly the six approved native sound beds" >&2; exit 1;
}
for NAME in wind rain crowd drums night score; do
  unzip -p "$OUT" "assets/sound/$NAME.wav" | cmp - "public/sound/$NAME.wav" || {
    echo "Packaged sound differs: $NAME.wav" >&2; exit 1;
  }
done
unzip -p "$OUT" assets/studios.json | cmp - android/studios.json || {
  echo "Packaged studio catalog differs" >&2; exit 1;
}
# Verify native library is present and valid in the final APK
jar tf "$OUT" | grep -q "^lib/arm64-v8a/librakan_engine.so$" || {
  echo "APK is missing lib/arm64-v8a/librakan_engine.so" >&2; exit 1;
}
unzip -p "$OUT" lib/arm64-v8a/librakan_engine.so | file - | grep -q "ELF 64-bit LSB shared object, ARM aarch64" || {
  echo "Packaged librakan_engine.so is not a valid arm64 ELF" >&2; exit 1;
}
if [[ -n "${RAKAN_BASELINE_APK:-}" ]]; then
  [[ -f "$RAKAN_BASELINE_APK" ]] || { echo "Baseline APK not found" >&2; exit 1; }
  BASELINE_VERIFY="$("$ANDROID_TOOLS/apksigner" verify --verbose --print-certs "$RAKAN_BASELINE_APK")"
  BASELINE_CERT="$(printf '%s\n' "$BASELINE_VERIFY" | sed -n -E 's/.*SHA-256 digest:[[:space:]]*//p' | sed -n '1p')"
  BASELINE_CERT="$(normalize_cert "$BASELINE_CERT")"
  [[ -n "$BASELINE_CERT" && "$APK_CERT" == "$BASELINE_CERT" ]] || {
    echo "Refusing to rotate the signing certificate relative to $RAKAN_BASELINE_APK" >&2; exit 1;
  }
  BASELINE_BADGING="$("$ANDROID_TOOLS/aapt2" dump badging "$RAKAN_BASELINE_APK")"
  BASELINE_CODE="$(printf '%s\n' "$BASELINE_BADGING" | sed -n -E "s/.*versionCode='([0-9]+)'.*/\1/p" | sed -n '1p')"
  [[ "$BASELINE_CODE" =~ ^[0-9]+$ ]] || { echo "Cannot read baseline versionCode" >&2; exit 1; }
  [[ "$VERSION_CODE" -gt "$BASELINE_CODE" ]] || { echo "VERSION_CODE must increase" >&2; exit 1; }
fi
mkdir -p public/releases
cp "$OUT" "public/releases/$OUT_NAME"
(cd public/releases && sha256sum "$OUT_NAME" > "$OUT_NAME.sha256")
echo "Built and verified $OUT_NAME ($VERSION_CODE/$VERSION_NAME) with the unified upload key and embedded librakan_engine.so."
