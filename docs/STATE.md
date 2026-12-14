# State: arknights-report

## Working on / how far
- Live: binding, archive, report, backups, calibration upload, play style v2 with 總評 /
  盟約 tabs (`docs/alliance-style.md`), the locked design (`docs/design-system.md`).
- 集成戰略 v1 live (`docs/rogue-report.md`): same image with `SITE=rogue`
  (`src/public/rogue/`), linked both ways via `PEER_URL` (server-only setting). Redesign
  (banner, averages strip, clear-rate bars, operator wall), CDN art and the menu fix pushed.
- Live, build 1501 (1d5ed3f): core-only alliance tab, 绝技 half weight, upload schema 2,
  bilingual README, rename to `arknights-report`. Server switched 2026-12-14: new
  `update.sh` in place (old kept as `update.sh.before-rename-20261214`), `.env` on the new
  image path, both services healthy.
- Alliance tab v3 (owner, 2026-12-14), pushed: focus on shares of core appearances with
  a lead over the runner-up, stricter roamer, depth deep >= 70% / light < 30%, core +
  additional columns, balanced/roamer lines name alliances (`docs/alliance-style.md`).
## Next step
- Watch whether real players land mostly in one focus title; thresholds are first
  guesses (`allianceStyle()` in `src/public/report-core.js`).
- Old GHCR package `arknights-battle-report` is unused now; delete it only if the owner asks.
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
- Visual changes need owner approval; the deploy key is loaded by the owner (passphrase).
- 集成戰略 runs in export/backup? Push = deploy (high-risk review).

## Last verified
- 2026-12-14: `(cd src && npm test)` 171/171 with v3; preview with synthetic data (favourite
  via lead, roamer line, two columns, mobile stack, no console errors); `update.sh` `.env` parsing tested with GNU sed (debian:13-slim).
- The `:dev` tag is shared with other sessions; build branch work under its own tag.
