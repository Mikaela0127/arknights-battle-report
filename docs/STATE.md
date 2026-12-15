# State: arknights-report

## Working on / how far
- Live: binding, archive, report, backups, calibration upload, play style v2, locked design.
- 集成戰略 v1 live (`docs/rogue-report.md`): same image with `SITE=rogue`
  (`src/public/rogue/`), linked both ways via `PEER_URL` (server-only); redesign pushed.
- Live, build 1501 (1d5ed3f): core-only alliance tab, 绝技 half weight, upload schema 2,
  rename to `arknights-report`. Server switched 2026-12-14 (new `update.sh`, old kept as
  `update.sh.before-rename-20261214`, `.env` on the new image path), both services healthy.
- Alliance tab v3/v4 and nation titles (owner, 2026-12-14/15), pushed: shares of core
  appearances, favourite vs the mean of the rest, duo tier, 炎國天師-style titles, two
  columns, depth 70/30 (`docs/alliance-style.md`); zh-Hans README.
- README screenshots (owner, 2026-12-15): `docs/images/*.webp` (overview, 叙拉古 alliance
  card, share image per README language), synthetic data, pushed; 二阶成瘾 -> 常驻二阶.
- Solo/team split (player request, 2026-12-15), pushed: Win and Tempo per mode
  (`ANCHORS.tempoSolo`/`winSolo`, first guesses) blended by match count, Overall/Solo/
  Team switch, calibration schema 3 (`docs/play-style-v2.md`, "Modes"). 區 stays.
## Next step
- Once schema-3 uploads arrive: set `ANCHORS.tempoSolo` (script) and `winSolo` (by hand).
- Old GHCR package `arknights-battle-report` is unused now; delete it only if the owner asks.
- Real-schema check: log in on `rogue-dev`, Update, compare with `docs/rogue-report.md`.
- Text review of `src/public/rogue/rogue-strings.js`. At 7 uploads: pipe calibration.json
  into `node src/calibration-anchors.js` (synergy from schema 2 only), copy into `ANCHORS`.

## Known broken / left alone
- Anchors from few uploads (solo scales provisional); ja terms, B服, `grid.*` unverified.
- 集成戰略 runs are not in JSON export, backups or calibration yet (owner decision).
- Squad (band) icons: no CDN path found, so squads keep text initials.
- Kept on purpose: IndexedDB name, archive format and vault salt say `arknights-battle-report`.

## Needs a human
- The Skland Cred: the user only, never an agent.
- Visual changes need owner approval; the deploy key is loaded by the owner (passphrase).
- 集成戰略 runs in export/backup? Push = deploy (high-risk review).

## Last verified
- 2026-12-15: `(cd src && npm test)` 178/178; d2434f3 released, live `strings.js` serves
  `modeView.*`; Overall/Solo/Team checked headless on a local synthetic seed. No schema-3 upload yet.
- The `:dev` tag is shared with other sessions; build branch work under its own tag.
