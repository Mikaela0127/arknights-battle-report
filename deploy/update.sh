#!/bin/sh
# Deploy the latest release if it is new, newer than what runs, signed by this
# repository's release workflow, and healthy; otherwise keep (or roll back to) the old
# one. Run as root from a root-owned folder (0755; update.sh 0755, other files 0644).
# Needs docker compose >= 2.17 and cosign v3 or newer (https://github.com/sigstore/cosign).
set -eu
REPO=ghcr.io/mikaela0127/arknights-battle-report
IDENTITY='^https://github\.com/Mikaela0127/arknights-battle-report/\.github/workflows/release\.yml@refs/tags/v[0-9]+\.[0-9]+\.[0-9]+$'
ISSUER=https://token.actions.githubusercontent.com
export HOME="${HOME:-/root}" # cosign keeps its trust cache under HOME

docker pull --quiet "$REPO:release" >/dev/null
new="$(docker image inspect --format '{{index .RepoDigests 0}}' "$REPO:release")"
# A digest that failed before is never retried; a fixed release gets a new digest.
if [ "$new" = "$(cat .failed 2>/dev/null || true)" ]; then echo "skip $new: failed before" >&2; exit 1; fi
old="$(sed -n 's/^IMAGE=//p' .env 2>/dev/null || true)"
[ "$new" = "$old" ] && exit 0

cosign verify --certificate-identity-regexp "$IDENTITY" --certificate-oidc-issuer "$ISSUER" "$new" >/dev/null

# Never move backwards (the version label is inside the verified digest).
version() { docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.version"}}' "$1"; }
if [ -n "$old" ]; then
    newer="$(printf '%s\n%s\n' "$(version "$old")" "$(version "$new")" | sort -V | tail -n 1)"
    if [ "$newer" != "$(version "$new")" ] || [ "$(version "$new")" = "$(version "$old")" ]; then
        echo "refuse $new: not newer than the running version" >&2; exit 1
    fi
fi

printf 'IMAGE=%s\n' "$new" > .env.next && mv .env.next .env
if ! docker compose up -d --wait --wait-timeout 120; then
    echo "new image unhealthy: rolling back" >&2
    printf '%s\n' "$new" > .failed
    if [ -n "$old" ]; then printf 'IMAGE=%s\n' "$old" > .env && docker compose up -d; else docker compose down; rm -f .env; fi
    exit 1
fi
rm -f .failed
docker image prune -f --filter "label=org.opencontainers.image.source=https://github.com/Mikaela0127/arknights-battle-report" >/dev/null
