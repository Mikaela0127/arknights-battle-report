# State: arknights-report

## Working on / how far
- Live: binding, archive, report, backups, calibration upload, play style v2 with 總評 /
  盟約 tabs (`docs/alliance-style.md`), the locked design (`docs/design-system.md`).
- 集成戰略 v1 live (`docs/rogue-report.md`): same image with `SITE=rogue`
  (`src/public/rogue/`), linked both ways via `PEER_URL` (server-only setting). Redesign
  (banner, averages strip, clear-rate bars, operator wall), CDN art and the menu fix pushed.
- Committed, not pushed: the alliance tab counts only the ten core alliances (depth =
  tier-2 share), 绝技 counts half in synergy (anchors moved down 0.5), upload schema 2
  (server accepts 1 and 2); bilingual README; rename to `arknights-report` (links, image
  path, `deploy/update.sh` reads an old-path `.env` once). T3 pre-push review: no blockers.

## Next step
- Rename on GitHub (`gh repo rename arknights-report`), `git remote set-url`, push, watch
  the release; the new GHCR package `arknights-report` must be made public (owner, in
  Package settings); then copy `deploy/update.sh` to the server atomically (`.next` + mv,
  owner's go-ahead) and watch one deploy. Do not delete the old package before that.
- Real-schema check: log in on `rogue-dev`, Update, compare with `docs/rogue-report.md`.
- Text review of `src/public/rogue/rogue-strings.js`. At 7 uploads: pipe calibration.json
  into `node src/calibration-anchors.js` (synergy from schema 2 only), copy into `ANCHORS`.

## Known broken / left alone
- Anchors from few uploads; ja terms, B服, `grid.*` text unverified; backup blobs unpadded.
- 集成戰略 runs are not in JSON export, backups or calibration yet (owner decision).
- Squad (band) icons: no CDN path found, so squads keep text initials.
- Kept on purpose: IndexedDB name, archive format and vault salt say `arknights-battle-report`.

## Needs a human
- The Skland Cred: the user only, never an agent.
- Making the new GHCR package public; visual changes need owner approval.
- 集成戰略 runs in export/backup? Push = deploy (high-risk review).

## Last verified
- 2026-12-14: `(cd src && npm test)` 171/171 after merging origin/main; core-only alliance tab in a
  preview on :3002; `update.sh` `.env` parsing tested with GNU sed (debian:13-slim).
- The `:dev` tag is shared with other sessions; build branch work under its own tag.
