#!/usr/bin/env bash
# Build a signed release APK. Set keystore variables first (see docs/ANDROID.md).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND="$ROOT/frontend"
ANDROID="$FRONTEND/android"

: "${ZYNYORA_KEYSTORE_FILE:?Set ZYNYORA_KEYSTORE_FILE to your keystore path}"
: "${ZYNYORA_KEYSTORE_PASSWORD:?Set ZYNYORA_KEYSTORE_PASSWORD}"
: "${ZYNYORA_KEY_ALIAS:?Set ZYNYORA_KEY_ALIAS}"
: "${ZYNYORA_KEY_PASSWORD:?Set ZYNYORA_KEY_PASSWORD}"

if [ -z "${ANDROID_HOME:-}" ] && [ -d "$HOME/Android/Sdk" ]; then
  export ANDROID_HOME="$HOME/Android/Sdk"
fi
if [ -z "${ANDROID_HOME:-}" ]; then
  echo "ANDROID_HOME is not set and ~/Android/Sdk was not found." >&2
  exit 1
fi
printf 'sdk.dir=%s\n' "$ANDROID_HOME" > "$ANDROID/local.properties"

cd "$FRONTEND"
VITE_API_URL="${ZYNORA_API_URL:-${VITE_API_URL:-}}" npm run build
npx cap sync android
cd "$ANDROID"
chmod +x ./gradlew
./gradlew assembleRelease --no-daemon \
  -PzynoraKeystoreFile="$ZYNYORA_KEYSTORE_FILE" \
  -PzynoraKeystorePassword="$ZYNYORA_KEYSTORE_PASSWORD" \
  -PzynoraKeyAlias="$ZYNYORA_KEY_ALIAS" \
  -PzynoraKeyPassword="$ZYNYORA_KEY_PASSWORD"

mkdir -p "$ROOT/build"
cp app/build/outputs/apk/release/app-release.apk "$ROOT/build/zynora-release.apk"
echo "Signed release APK: $ROOT/build/zynora-release.apk"
