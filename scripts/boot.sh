#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
"$ROOT/scripts/ready-mic.sh"
"$ROOT/scripts/start-desk.sh"
