#!/bin/bash
# Запускает приложение в симуляторах iPhone и iPad, проверяет, что оно не упало, и снимает экран.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p shots
xcodebuild -quiet -project Astra.xcodeproj -scheme Astra -destination 'generic/platform=iOS Simulator' -derivedDataPath build-sim CODE_SIGNING_ALLOWED=NO build
app=build-sim/Build/Products/Debug-iphonesimulator/Astra.app
for kind in iPhone iPad; do
  id=$(xcrun simctl list devices available | grep "^ *$kind" | head -1 | grep -oE '[0-9A-F-]{36}')
  xcrun simctl bootstatus "$id" -b
  xcrun simctl install "$id" "$app"
  xcrun simctl launch "$id" app.astra.browser
  sleep 25
  xcrun simctl io "$id" screenshot "shots/$kind.png"
  xcrun simctl spawn "$id" launchctl list | grep app.astra.browser
  xcrun simctl shutdown "$id"
done
