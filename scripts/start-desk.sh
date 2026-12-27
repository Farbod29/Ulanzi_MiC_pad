#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOG="$HOME/Library/Logs/ulanzi-desk.log"
PIDFILE="$HOME/Library/Logs/ulanzi-desk.pid"
SUPPORT="$HOME/Library/Application Support/UlanziMicPad"
NODEMIC="$HOME/Applications/NodeMic.app/Contents/MacOS/NodeMic"

mkdir -p "$HOME/Library/Logs" "$SUPPORT"

if [[ -f "$PIDFILE" ]] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
  echo "ulanzi-desk already running pid=$(cat "$PIDFILE")"
  exit 0
fi

export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  # shellcheck disable=SC1091
  source "$HOME/.nvm/nvm.sh"
fi

export NODE_BIN="$(command -v node)"
printf '%s\n' "$NODE_BIN" >"$SUPPORT/node-path"

cd "$ROOT"
LOADER="file://${ROOT// /%20}/.pnp.loader.mjs"
if [[ -x "$NODEMIC" && -f "$ROOT/.pnp.cjs" ]]; then
  nohup "$NODEMIC" --require "$ROOT/.pnp.cjs" --experimental-loader "$LOADER" src/index.js >>"$LOG" 2>&1 &
else
  nohup yarn start >>"$LOG" 2>&1 &
fi
echo $! >"$PIDFILE"
echo "ulanzi-desk started pid=$(cat "$PIDFILE") log=$LOG"
