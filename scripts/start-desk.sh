#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOG="$HOME/Library/Logs/ulanzi-desk.log"
PIDFILE="$HOME/Library/Logs/ulanzi-desk.pid"

mkdir -p "$HOME/Library/Logs"

if [[ -f "$PIDFILE" ]] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
  echo "ulanzi-desk already running pid=$(cat "$PIDFILE")"
  exit 0
fi

export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  # shellcheck disable=SC1091
  source "$HOME/.nvm/nvm.sh"
fi

cd "$ROOT"
nohup yarn start >>"$LOG" 2>&1 &
echo $! >"$PIDFILE"
echo "ulanzi-desk started pid=$(cat "$PIDFILE") log=$LOG"
