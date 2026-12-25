#!/usr/bin/env bash
set -euo pipefail

mkdir -p build/artifacts
{
  sw_vers
  xcodebuild -version
  xcodebuild -showsdks
  xcodegen --version
} > build/artifacts/toolchain.txt

python3 scripts/sync-preview.py
xcodegen generate
swiftc Sources/Infrastructure/PreviewHTTPRouter.swift scripts/router-tests.swift -o build/router-tests
build/router-tests Resources/PreviewSite > build/artifacts/offline-router-tests.txt

xcodebuild \
  -project LynxDenProbe.xcodeproj \
  -scheme LynxDenProbe \
  -configuration Release \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  -derivedDataPath build/device \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO \
  build > build/artifacts/device-build.log 2>&1 || {
    tail -n 100 build/artifacts/device-build.log
    exit 1
  }

device_app=build/device/Build/Products/Release-iphoneos/LynxDenProbe.app
python3 - "$device_app" <<'PY'
import plistlib
import sys
from pathlib import Path
app = Path(sys.argv[1])
info = plistlib.loads((app / 'Info.plist').read_bytes())
assert info['CFBundleIdentifier'] == 'dev.weiwei.lynxdenprobe'
assert info['CFBundleVersion'] == '3', 'Incorrect generated build number'
assert info['CFBundleShortVersionString'] == '0.2.1', 'Incorrect generated version'
assert (app / 'PreviewSite/preview/app.mjs').is_file(), 'Missing offline preview'
print('Built offline app metadata and resource entry verified.')
PY
# Reserve a valid signature container for the local Linux signing tool.
# This ad-hoc signature contains no developer credentials or provisioning profile.
/usr/bin/codesign --force --sign - "$device_app"
/usr/bin/codesign --verify --strict "$device_app"
mkdir -p build/package/Payload
ditto "$device_app" build/package/Payload/LynxDenProbe.app
(
  cd build/package
  /usr/bin/zip -q -r ../artifacts/LynxDenProbe.ipa Payload
)

/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$device_app/Info.plist"
file "$device_app/LynxDenProbe"
