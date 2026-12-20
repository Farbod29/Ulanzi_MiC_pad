#!/bin/zsh
set -euo pipefail

LABEL="com.ulanzi.micpad"
PLIST="$HOME/Library/LaunchAgents/${LABEL}.plist"

launchctl bootout "gui/$(id -u)/${LABEL}" 2>/dev/null || true
rm -f "$PLIST"
echo "Mac startup off"
