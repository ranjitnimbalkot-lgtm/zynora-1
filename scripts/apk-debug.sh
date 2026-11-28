#!/usr/bin/env bash
# Build a real Android debug APK. Requires Android SDK + Java 17+.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND="$ROOT/frontend"
ANDROID="$FRONTEND/android"

if [ -z "${ANDROID_HOME:-}" ] && [ -d "$HOME/Android/Sdk" ]; then
  export ANDROID_HOME="$HOME/Android/Sdk"
fi
if [ -z "${ANDROID_HOME:-}" ]; then
  echo "ANDROID_HOME is not set and ~/Android/Sdk was not found." >&2
  exit 1
fi
printf 'sdk.dir=%s\n' "$ANDROID_HOME" > "$ANDROID/local.properties"

# VITE_API_URL may be set to a deployed HTTPS API; otherwise the bundle uses relative URLs.
cd "$FRONTEND"
VITE_API_URL="${ZYNORA_API_URL:-${VITE_API_URL:-}}" npm run build
npx cap sync android
cd "$ANDROID"
chmod +x ./gradlew
./gradlew assembleDebug --no-daemon

mkdir -p "$ROOT/build"
cp app/build/outputs/apk/debug/app-debug.apk "$ROOT/build/zynora-debug.apk"
echo "Debug APK: $ROOT/build/zynora-debug.apk"
