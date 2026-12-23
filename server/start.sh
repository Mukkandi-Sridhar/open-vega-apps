#!/bin/sh
# Starts the server and keeps the computer awake while it runs (macOS, Linux).
cd "$(dirname "$0")" || exit 1
# First run, or the certificate runs out within a day: fetch a fresh one.
if ! openssl x509 -checkend 86400 -noout -in certs/server.pem >/dev/null 2>&1; then
  ./get-cert.sh || echo "Couldn't download the certificate; videos won't play on the TV."
fi
if command -v caffeinate >/dev/null 2>&1; then
  exec caffeinate -ims node server.js
elif command -v systemd-inhibit >/dev/null 2>&1 &&
  systemd-inhibit --what=sleep --why=test true >/dev/null 2>&1; then
  exec systemd-inhibit --what=sleep:idle --who="Send to TV" --why="Streaming to the TV" node server.js
else
  exec node server.js
fi
