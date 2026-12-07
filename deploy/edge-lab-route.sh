#!/usr/bin/env bash
# Add the Python lab route to the edge Caddy. Run on the production host, by the
# owner, after the web release with the lab server block is live. Safe to run
# twice. Restores the previous file if Caddy rejects the new one.
set -euo pipefail

FILE="${CADDYFILE:-/home/deploy/edge/Caddyfile}"
CADDY="${CADDY_EXEC:-docker exec edge-caddy caddy}"
LAB=lab.tahamohamadi.ir
backup="$FILE.bak-$(date -u +%Y%m%dT%H%M%SZ)"
next=$(mktemp)
trap 'rm -f "$next"' EXIT

cp "$FILE" "$backup"
echo "backup: $backup"

# The lesson page frames the lab (the policy is report-only today).
sed "s#frame-src 'self';#frame-src 'self' https://$LAB;#" "$FILE" > "$next"

# No shared security headers here: they forbid framing. nginx sets the lab's own.
if ! grep -q "^$LAB {" "$next"; then
  printf '\n%s {\n\tencode zstd gzip\n\treverse_proxy taha-prod-web:8080\n}\n' "$LAB" >> "$next"
fi

# Write into the same file: it is bind-mounted on its own, so replacing it
# (mv, sed -i) would leave the container reading the old one.
cat "$next" > "$FILE"

if ! $CADDY validate --config /etc/caddy/Caddyfile --adapter caddyfile; then
  cat "$backup" > "$FILE"
  echo "Caddy rejected the new file; previous file restored." >&2
  exit 1
fi
$CADDY reload --config /etc/caddy/Caddyfile --adapter caddyfile
echo "done: $LAB is routed"
