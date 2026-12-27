#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="com.ulanzi.micpad"
SUPPORT="$HOME/Library/Application Support/UlanziMicPad"
LOG="$HOME/Library/Logs/ulanzi-desk.log"
PIDFILE="$HOME/Library/Logs/ulanzi-desk.pid"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "This setup is Mac-only."
  exit 1
fi

export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  # shellcheck disable=SC1091
  source "$HOME/.nvm/nvm.sh"
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node 20+ is required. Install it, then run ./install.sh again."
  exit 1
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if (( NODE_MAJOR < 20 )); then
  echo "Node 20+ is required. Found $(node -v)."
  exit 1
fi

if ! xcode-select -p >/dev/null 2>&1 || ! command -v swiftc >/dev/null 2>&1; then
  echo "Xcode Command Line Tools are required to compile NodeMic, AppMute, and node-hid."
  echo "Run: xcode-select --install"
  exit 1
fi

if ! command -v yarn >/dev/null 2>&1; then
  if command -v corepack >/dev/null 2>&1; then
    corepack enable
    corepack prepare yarn@4.6.0 --activate
  else
    echo "Yarn is required. Install Node 20+ with Corepack, then run ./install.sh again."
    exit 1
  fi
fi

echo "Installing JS dependencies..."
cd "$ROOT"
yarn

mkdir -p "$SUPPORT" "$HOME/Library/Logs" "$HOME/Applications"
printf '%s\n' "$(command -v node)" >"$SUPPORT/node-path"

echo "Stopping any running driver so USB devices can be reopened..."
launchctl bootout "gui/$(id -u)/${LABEL}" 2>/dev/null || true
pkill -f "$HOME/Applications/NodeMic.app/Contents/MacOS/NodeMic" 2>/dev/null || true
pkill -f "UlanziMicPad/.pnp.cjs" 2>/dev/null || true
pkill -f "$HOME/Applications/AppMute.app/Contents/MacOS/AppMute" 2>/dev/null || true
rm -f "$PIDFILE"
sleep 1

echo "Building NodeMic.app, AppMute.app, and Ulanzi Mic Pad.app..."
zsh "$ROOT/scripts/build-mac-apps.sh"

echo "Installing login auto-run..."
mkdir -p "$HOME/Library/Logs"
: >"$LOG"
zsh "$ROOT/scripts/install-startup-mac.sh"

echo "Waiting for the driver..."
for _ in {1..30}; do
  if pgrep -f "$HOME/Applications/NodeMic.app/Contents/MacOS/NodeMic" >/dev/null 2>&1; then
    if [[ -f "$LOG" ]] && grep -q "D200 open\|AU05 open\|config " "$LOG"; then
      break
    fi
  fi
  sleep 0.5
done

open "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility" >/dev/null 2>&1 || true
open "$HOME/Applications" >/dev/null 2>&1 || true

echo
echo "Ulanzi Mic Pad is installed and set to start at login."
echo "Apps: $HOME/Applications/Ulanzi Mic Pad.app"
echo "      $HOME/Applications/NodeMic.app"
echo "      $HOME/Applications/AppMute.app"
echo "Settings: http://127.0.0.1:17321"
echo "Log:  $LOG"
echo
echo "Activate permissions once:"
echo "  1. System Settings -> Privacy & Security -> Accessibility: turn on NodeMic"
echo "  2. System Settings -> Privacy & Security -> Input Monitoring: turn on NodeMic"
echo "  3. First APP MUTE may ask for System Audio Recording: allow AppMute"
if [[ -f "$LOG" ]] && grep -q "accessibility trusted=false" "$LOG"; then
  echo
  echo "NodeMic is not trusted yet. Remove NodeMic from Accessibility, add"
  echo "  $HOME/Applications/NodeMic.app"
  echo "then run ./install.sh again."
fi
echo
echo "Quit Ulanzi Studio first. Then use the D200 and AU05."
if [[ -f "$LOG" ]]; then
  echo
  echo "Recent log:"
  tail -n 20 "$LOG" || true
fi
