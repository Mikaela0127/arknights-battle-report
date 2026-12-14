# State: arknights-report

## Working on / how far
- Live: binding, archive, report, backups, calibration upload, play style v2, the locked
  design (`docs/design-system.md`, owner-approved 2026-12-14).
- 集成戰略 v1 live (`docs/rogue-report.md`): an independent site, same image with
  `SITE=rogue` (`src/public/rogue/`), linked both ways via `PEER_URL`; its own entry
  animation, owner-approved 2026-12-14. Server setup not done yet.
- 總評 / 盟約 tabs live (`docs/alliance-style.md`). Committed, not pushed: the alliance tab
  counts only the ten core alliances (depth = tier-2 share), 绝技 counts half in synergy
  (anchors moved down 0.5), upload schema 2 (server accepts 1 and 2).
## Next step
- Push (T2 review first: the server's upload check changed).
- Repo rename (proposed `arknights-report`): needs the owner. It moves the GHCR image path
  and the cosign identity, so `deploy/update.sh` (REPO, IDENTITY, workflow repository,
  prune label) and the server's copy must change with it, plus links in `src/public`.
- 集成戰略: real-schema check in preview `rogue-dev` against `docs/rogue-report.md`; two-draft
  text review of `src/public/rogue/rogue-strings.js`.
- Server: `rogue-report` service + PEER_URL in the server's compose.override.yml, a Caddy site
  in the shared Caddyfile; DNS for the rogue domain (waits for the owner's approval).
- At 7 uploads: pipe calibration.json into `node src/calibration-anchors.js`, copy into `ANCHORS`.

## Known broken / left alone
- Anchors: 4-upload blend live; Activity anchors from one player. ja alliance terms unverified.
- No grid month labels; B服 untested; `grid.*` strings await text review; backup blobs unpadded.
- 集成戰略 runs are not in JSON export, backups or calibration yet (owner decision).

## Needs a human
- The Skland Cred: the user only, never an agent.
- Repo rename (see Next step). Major visual changes need approval (`docs/design-system.md`).
- 集成戰略: include runs in export/backup? keep the `/user/me` fallback? Push is a deploy:
  review it as high-risk. Owner: confirm the rogue domain (the one given resolves elsewhere).

## Last verified
- 2026-12-14, core-only alliance rules: `(cd src && npm test)` 170/170; preview on :3002.
- Earlier: `docker build -t arknights-battle-report:dev src`, previews `battle-report-dev` and
  `rogue-dev` (stubbed Skland, four languages, dark, 375 px); tabs checked in preview.
