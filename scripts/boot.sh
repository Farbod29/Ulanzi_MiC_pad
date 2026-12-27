#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOG="$HOME/Library/Logs/ulanzi-desk.log"
PIDFILE="$HOME/Library/Logs/ulanzi-desk.pid"
SUPPORT="$HOME/Library/Application Support/UlanziMicPad"
NODEMIC="$HOME/Applications/NodeMic.app/Contents/MacOS/NodeMic"

mkdir -p "$HOME/Library/Logs" "$SUPPORT"

# Volume is best-effort. A failed osascript must not block login startup.
"$ROOT/scripts/ready-mic.sh" || true

if [[ -f "$PIDFILE" ]] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
  echo "ulanzi-desk already running pid=$(cat "$PIDFILE")"
  exit 0
fi

export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  # shellcheck disable=SC1091
  source "$HOME/.nvm/nvm.sh"
fi

if ! command -v node >/dev/null 2>&1; then
  echo "node missing" >>"$LOG"
  exit 1
fi

export NODE_BIN="$(command -v node)"
printf '%s\n' "$NODE_BIN" >"$SUPPORT/node-path"

cd "$ROOT"
# Stay in the foreground so launchd owns the driver. A background job is
# killed as soon as this script exits.
echo $$ >"$PIDFILE"

LOADER="file://${ROOT// /%20}/.pnp.loader.mjs"
if [[ -x "$NODEMIC" && -f "$ROOT/.pnp.cjs" ]]; then
  exec "$NODEMIC" --require "$ROOT/.pnp.cjs" --experimental-loader "$LOADER" src/index.js >>"$LOG" 2>&1
fi

exec yarn start >>"$LOG" 2>&1
