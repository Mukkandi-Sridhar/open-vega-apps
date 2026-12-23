#!/bin/sh
# Downloads the public *.local-ip.sh certificate. The Fire TV's video player
# refuses plain http://, and this gives a home computer a trusted https address.
# Run it again when the certificate expires.
set -e
cd "$(dirname "$0")"
mkdir -p certs
for f in server.pem server.key; do
  curl -fsS -m 30 -o "certs/$f.new" "https://local-ip.sh/$f"
done
mv certs/server.pem.new certs/server.pem
mv certs/server.key.new certs/server.key
chmod 600 certs/server.key
echo "Certificate saved."
openssl x509 -in certs/server.pem -noout -enddate 2>/dev/null || true
