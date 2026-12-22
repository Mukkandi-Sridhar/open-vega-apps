#!/bin/zsh
# Double-click to start the server that sends videos to the TV.
cd "$(dirname "$0")/sender" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
# First run, or the certificate runs out within a day: fetch a fresh one.
if ! openssl x509 -checkend 86400 -noout -in certs/server.pem >/dev/null 2>&1; then
  ./get-cert.sh || echo "Couldn't download the certificate; videos won't play on the TV."
fi
# Keep the Mac awake while the server runs.
exec caffeinate -ims node server.js
