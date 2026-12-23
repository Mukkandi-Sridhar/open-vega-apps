# Security

## Reporting a problem

Please don't open a public issue. Use [private vulnerability reporting](https://github.com/Mukkandi-Sridhar/open-vega-apps/security/advisories/new) instead.

Fixes go into the latest version only.

## Known by design

- **The Send to TV server has no password.** Anyone on the same network can view, add and remove videos. Use it only on a home network you trust, and never expose it to the internet.
- **The local-ip.sh private key is public.** It satisfies the TV's https requirement but doesn't keep traffic secret on your network.

A way for a website, or anyone outside your network, to reach the server is a real problem. Please report it.
