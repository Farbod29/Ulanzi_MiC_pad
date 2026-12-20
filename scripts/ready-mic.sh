#!/bin/zsh
set -euo pipefail

# Keep the Mac input live so dictation apps receive AU05 audio after login.
osascript -e 'set volume input volume 80'
echo "mic input volume 80"
