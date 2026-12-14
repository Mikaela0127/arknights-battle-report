# State: arknights-report

## Working on / how far
- Live: binding, archive, report, backups, calibration upload, play style v2 with 總評 /
  盟約 tabs (`docs/alliance-style.md`), the locked design (`docs/design-system.md`).
- 集成戰略 v1 live (`docs/rogue-report.md`): same image with `SITE=rogue`
  (`src/public/rogue/`), linked both ways via `PEER_URL` (server-only setting). Redesign
  (banner, averages strip, clear-rate bars, operator wall), CDN art and the menu fix pushed.
- Pushed 1d5ed3f (release run 49389500986): core-only alliance tab, 绝技 half weight,
  upload schema 2, bilingual README, rename to `arknights-report` (GitHub renamed). The new
  image (public, signed, build 1501) is not on the server yet: it still runs the old path.
## Next step
- Server switch: owner loads the deploy key (`ssh-add ~/.ssh/netcup_deploy`) and approves;
  then upload `deploy/update.sh` as `update.sh.next` in the deploy folder, check its hash,
  back up the old one, `mv` it in place, and watch the timer deploy build 1501 (`.env` moves
  to the new path). Log every command. Do not delete the old GHCR package before that.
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
- Deploy key passphrase (owner) and approval for the server switch; visual changes too.
- 集成戰略 runs in export/backup? Push = deploy (high-risk review).

## Last verified
- 2026-12-14: `(cd src && npm test)` 171/171 after merging origin/main; core-only alliance tab in a
  preview on :3002; `update.sh` `.env` parsing tested with GNU sed (debian:13-slim).
- The `:dev` tag is shared with other sessions; build branch work under its own tag.
