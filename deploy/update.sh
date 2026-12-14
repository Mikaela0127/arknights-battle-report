#!/bin/sh
# Deploy the latest release if it is new, signed by this repository's release workflow
# from main by a push, a higher build than what runs, and healthy; otherwise keep (or roll back to) the old
# one. Run as a non-root user in the docker group, from a folder only that user can
# write. Needs docker compose >= 2.24 and flock; cosign runs from its image, pinned by
# digest. A compose.override.yml beside compose.yml (e.g. to join a reverse proxy's
# network) is picked up automatically. State: .env holds IMAGE=<the deployed digest>
# and is written only after a healthy deploy; .failed holds a digest never to retry.
set -eu
REPO=ghcr.io/mikaela0127/arknights-report
# The repository was renamed from arknights-battle-report on 2026-12-14. A .env written
# before that still names the old image path; it is read as the running image, and the
# next healthy deploy rewrites it under REPO.
LEGACY_REPO=ghcr.io/mikaela0127/arknights-battle-report
IDENTITY='^https://github\.com/Mikaela0127/arknights-report/\.github/workflows/release\.yml@refs/heads/main$'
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
    old="$(printf '%s\n' "$env_file" | sed -n "s#^IMAGE=\(\($REPO\|$LEGACY_REPO\)@sha256:[0-9a-f]\{64\}\)\$#\1#p")"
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
    --certificate-github-workflow-repository Mikaela0127/arknights-report \
    --certificate-github-workflow-trigger push "$new" >/dev/null

# Never move backwards. The release.build label (run number * 100 + attempt) is inside
# the verified digest. An image from before build numbers (a tag release) has none and
# may be replaced by any verified build; a malformed number stops the run.
build() { docker image inspect --format '{{index .Config.Labels "release.build"}}' "$1"; }
number() { case "$1" in "" | *[!0-9]* | 0*) return 1 ;; esac; [ "${#1}" -le 9 ]; }
new_b="$(build "$new")"
number "$new_b" || { echo "bad build number on $new" >&2; exit 1; }
if [ -n "$old" ]; then
    docker image inspect "$old" >/dev/null 2>&1 || docker pull --quiet "$old" >/dev/null
    old_b="$(build "$old")"
    if [ -n "$old_b" ]; then
        number "$old_b" || { echo "bad build number on $old" >&2; exit 1; }
        [ "$new_b" -gt "$old_b" ] || { echo "refuse $new (build $new_b): not newer than build $old_b" >&2; exit 1; }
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
for source in https://github.com/Mikaela0127/arknights-report https://github.com/Mikaela0127/arknights-battle-report; do
    docker image prune -af --filter "label=org.opencontainers.image.source=$source" >/dev/null ||
        echo "warning: image prune failed" >&2
done
