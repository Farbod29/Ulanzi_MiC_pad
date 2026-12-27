#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="com.ulanzi.micpad"
PLIST="$HOME/Library/LaunchAgents/${LABEL}.plist"
SUPPORT="$HOME/Library/Application Support/UlanziMicPad"
LOG="$HOME/Library/Logs/ulanzi-desk.log"

mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs" "$SUPPORT"

# LaunchAgents cannot read Desktop/Documents without extra macOS permission.
# Copy the runtime out of those folders so login startup can open the scripts.
rsync -a --delete \
  --exclude .git \
  --exclude .DS_Store \
  --exclude node-path \
  --exclude '*.sock' \
  "$ROOT/" "$SUPPORT/"

if [[ ! -f "$SUPPORT/.pnp.cjs" ]]; then
  echo "runtime copy is missing Yarn files. Run yarn in the repo first."
  exit 1
fi

cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/zsh</string>
    <string>${SUPPORT}/scripts/boot.sh</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <key>StandardOutPath</key>
  <string>${LOG}</string>
  <key>StandardErrorPath</key>
  <string>${LOG}</string>
</dict>
</plist>
EOF

launchctl bootout "gui/$(id -u)/${LABEL}" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
launchctl enable "gui/$(id -u)/${LABEL}"
echo "Mac startup on: ${PLIST}"
echo "runtime copy: ${SUPPORT}"
