#!/bin/zsh
set -euo pipefail

LABEL="com.ulanzi.micpad"
PLIST="$HOME/Library/LaunchAgents/${LABEL}.plist"
PIDFILE="$HOME/Library/Logs/ulanzi-desk.pid"

launchctl bootout "gui/$(id -u)/${LABEL}" 2>/dev/null || true
pkill -f "$HOME/Applications/NodeMic.app/Contents/MacOS/NodeMic" 2>/dev/null || true
pkill -f "UlanziMicPad/.pnp.cjs" 2>/dev/null || true
rm -f "$PLIST" "$PIDFILE"
echo "Mac startup off"
