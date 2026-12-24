#!/usr/bin/env bash
set -euo pipefail

xcodebuild \
  -project LynxDenProbe.xcodeproj \
  -scheme LynxDenProbe \
  -configuration Debug \
  -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath build/simulator \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO \
  build > build/artifacts/simulator-build.log 2>&1 || {
    tail -n 100 build/artifacts/simulator-build.log
    exit 1
  }

xcrun simctl list devices available --json > build/artifacts/simulator-devices.json
device_id=$(python3 - <<'PY'
import json
from pathlib import Path

inventory = json.loads(Path("build/artifacts/simulator-devices.json").read_text())
for runtime, devices in reversed(list(inventory["devices"].items())):
    if ".iOS-" not in runtime:
        continue
    for device in devices:
        if device.get("isAvailable") and device["name"].startswith("iPhone"):
            print(device["udid"])
            raise SystemExit(0)
raise SystemExit("No available iPhone simulator found")
PY
)

cleanup() {
  xcrun simctl shutdown "$device_id" >/dev/null 2>&1 || true
}
trap cleanup EXIT

device_state=$(xcrun simctl list devices --json | python3 -c 'import json,sys; target=sys.argv[1]; print(next(d["state"] for ds in json.load(sys.stdin)["devices"].values() for d in ds if d["udid"]==target))' "$device_id")
if [[ "$device_state" != "Booted" ]]; then
  xcrun simctl boot "$device_id"
fi
xcrun simctl bootstatus "$device_id" -b
xcrun simctl status_bar "$device_id" override --time '9:41' --batteryState charged --batteryLevel 100
xcrun simctl install "$device_id" build/simulator/Build/Products/Debug-iphonesimulator/LynxDenProbe.app
xcrun simctl launch "$device_id" dev.weiwei.lynxdenprobe | tee build/artifacts/simulator-launch.txt
sleep 3
xcrun simctl io "$device_id" screenshot build/artifacts/simulator.png
echo 'Simulator installed and launched; interaction and real-device acceptance are pending.' > build/artifacts/validation.txt
