#!/bin/sh
# Собирает Astra.ipa без подписи. Нужны Mac, Xcode и XcodeGen (brew install xcodegen).
set -e
cd "$(dirname "$0")"
xcodegen generate
xcodebuild -project Astra.xcodeproj -scheme Astra -configuration Release -destination 'generic/platform=iOS' \
  -derivedDataPath build CODE_SIGNING_ALLOWED=NO build
rm -rf build/ipa Astra.ipa
mkdir -p build/ipa/Payload
cp -R build/Build/Products/Release-iphoneos/Astra.app build/ipa/Payload/
test -f build/ipa/Payload/Astra.app/start.html
test -x build/ipa/Payload/Astra.app/Astra
(cd build/ipa && zip -qry ../../Astra.ipa Payload)
