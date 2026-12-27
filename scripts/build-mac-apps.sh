#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APPS="$HOME/Applications"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "Mac apps can only be built on macOS"
  exit 1
fi

if ! command -v swiftc >/dev/null 2>&1; then
  echo "swiftc missing. Install Xcode Command Line Tools: xcode-select --install"
  exit 1
fi

mkdir -p "$APPS/NodeMic.app/Contents/MacOS" "$APPS/AppMute.app/Contents/MacOS"
mkdir -p "$APPS/Ulanzi Mic Pad.app/Contents/MacOS" "$APPS/Ulanzi Mic Pad.app/Contents/Resources"
cp "$ROOT/macos/NodeMic-Info.plist" "$APPS/NodeMic.app/Contents/Info.plist"
cp "$ROOT/macos/AppMute-Info.plist" "$APPS/AppMute.app/Contents/Info.plist"
cp "$ROOT/macos/UlanziPad-Info.plist" "$APPS/Ulanzi Mic Pad.app/Contents/Info.plist"
cp "$ROOT/macos/AppIcon.icns" "$APPS/Ulanzi Mic Pad.app/Contents/Resources/AppIcon.icns"

swiftc -O "$ROOT/macos/NodeMic.swift" \
  -o "$APPS/NodeMic.app/Contents/MacOS/NodeMic" \
  -framework ApplicationServices \
  -framework CoreGraphics

swiftc -O "$ROOT/macos/AppMute.swift" \
  -o "$APPS/AppMute.app/Contents/MacOS/AppMute" \
  -framework AppKit \
  -framework CoreAudio

swiftc -O "$ROOT/macos/UlanziPad.swift" \
  -o "$APPS/Ulanzi Mic Pad.app/Contents/MacOS/UlanziPad" \
  -framework AppKit \
  -framework WebKit

codesign --force --deep --sign - --identifier com.ulanzi.nodemic "$APPS/NodeMic.app"
codesign --force --deep --sign - --identifier com.ulanzi.appmute "$APPS/AppMute.app"
codesign --force --deep --sign - --identifier com.ulanzi.micpad.app "$APPS/Ulanzi Mic Pad.app"

echo "built $APPS/NodeMic.app"
echo "built $APPS/AppMute.app"
echo "built $APPS/Ulanzi Mic Pad.app"
