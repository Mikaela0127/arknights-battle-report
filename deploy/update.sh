#!/bin/sh
# Deploy the latest release if it is new, newer than what runs, signed by this
# repository's release workflow, and healthy; otherwise keep (or roll back to) the old
# one. Run as a non-root user in the docker group, from a folder only that user can
# write. Needs docker compose >= 2.24 and flock; cosign runs from its image, pinned by
# digest. A compose.override.yml beside compose.yml (e.g. to join a reverse proxy's
# network) is picked up automatically. State: .env holds IMAGE=<the deployed digest>
# and is written only after a healthy deploy; .failed holds a digest never to retry.
set -eu
REPO=ghcr.io/mikaela0127/arknights-battle-report
IDENTITY='^https://github\.com/Mikaela0127/arknights-battle-report/\.github/workflows/release\.yml@refs/tags/v[0-9]+\.[0-9]+\.[0-9]+$'
ISSUER=https://token.actions.githubusercontent.com
COSIGN_IMAGE=ghcr.io/sigstore/cosign/cosign@sha256:7d08ec40d6f6fd9ced81a498c367ee6d4dd90d73218f58a791f78661bdbef769 # v3.1.6

exec 9>.lock
flock -n 9 || { echo "another update is running" >&2; exit 0; }

# State files: missing means empty; unreadable or malformed stops the run.
present() { [ -e "$1" ] || [ -L "$1" ]; }
read_state() { if present "$1"; then cat "$1"; fi; }
failed="$(read_state .failed)"
old=""
if present .env; then
    env_file="$(cat .env)"
    old="$(printf '%s\n' "$env_file" | sed -n "s|^IMAGE=\($REPO@sha256:[0-9a-f]\{64\}\)$|\1|p")"
    if [ -z "$old" ] || [ "$env_file" != "IMAGE=$old" ]; then echo "malformed .env" >&2; exit 1; fi
fi

docker pull --quiet "$REPO:release" >/dev/null
digests="$(docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$REPO:release")"
new="$(printf '%s\n' "$digests" | sed -n "s|^\($REPO@sha256:[0-9a-f]\{64\}\)$|\1|p" | head -n 1)"
[ -n "$new" ] || { echo "no digest for $REPO:release" >&2; exit 1; }
# A digest that failed before is never retried; a fixed release gets a new digest.
if [ "$new" = "$failed" ]; then echo "skip $new: failed before" >&2; exit 1; fi
[ "$new" = "$old" ] && exit 0

docker run --rm --cap-drop ALL --security-opt no-new-privileges:true "$COSIGN_IMAGE" verify \
    --certificate-identity-regexp "$IDENTITY" --certificate-oidc-issuer "$ISSUER" \
    --certificate-github-workflow-repository Mikaela0127/arknights-battle-report "$new" >/dev/null

# Never move backwards; the version label is inside the verified digest.
label() {
    v="$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.version"}}' "$1")"
    case "$v" in *[!0-9.]* | "" | .* | *. | *..*) echo "bad version label on $1" >&2; return 1 ;; esac
    [ "$(printf '%s' "$v" | tr -cd . | wc -c)" -eq 2 ] || { echo "bad version label on $1" >&2; return 1; }
    printf '%s\n' "$v"
}
new_v="$(label "$new")"
if [ -n "$old" ]; then
    docker image inspect "$old" >/dev/null 2>&1 || docker pull --quiet "$old" >/dev/null
    old_v="$(label "$old")"
    IFS=. read -r n1 n2 n3 <<VERSION
$new_v
VERSION
    IFS=. read -r o1 o2 o3 <<VERSION
$old_v
VERSION
    if ! { [ "$n1" -gt "$o1" ] || { [ "$n1" -eq "$o1" ] && { [ "$n2" -gt "$o2" ] || { [ "$n2" -eq "$o2" ] && [ "$n3" -gt "$o3" ]; }; }; }; }; then
        echo "refuse $new ($new_v): not newer than $old_v" >&2; exit 1
    fi
fi

# Deploy with IMAGE from the environment (it overrides .env); record it only once healthy.
if ! IMAGE="$new" docker compose up -d --wait --wait-timeout 120; then
    echo "new image unhealthy: rolling back" >&2
    { printf '%s\n' "$new" > .failed.next && mv .failed.next .failed; } || echo "warning: could not record .failed" >&2
    if [ -n "$old" ]; then
        IMAGE="$old" docker compose up -d --wait --wait-timeout 120 || echo "error: rollback to $old failed" >&2
    else
        IMAGE="$new" docker compose down || echo "error: cleanup after the failed first deploy failed" >&2
    fi
    exit 1
fi
printf 'IMAGE=%s\n' "$new" > .env.next && mv .env.next .env
rm -f .failed
docker image prune -f --filter "label=org.opencontainers.image.source=https://github.com/Mikaela0127/arknights-battle-report" >/dev/null ||
    echo "warning: image prune failed" >&2
