#!/bin/zsh
# macOS: double-click to start the server that sends videos to the TV.
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
exec "$(dirname "$0")/server/start.sh"
