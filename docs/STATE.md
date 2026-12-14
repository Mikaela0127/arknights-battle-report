# State: arknights-report

## Working on / how far
- Increments 1–3 done: binding, IndexedDB archive, JSON export/import, four languages,
  report with radar and play style (`docs/report-design.md`), themes, match cards.
- Release: every push to main touching `src/` deploys (`deploy/update.sh`); server facts in the local ops log only.
- Live since 2026-12-13/14: recovery-code backups, anonymous calibration upload, 3D entry
  animation, play style v2 (`docs/play-style-v2.md`). Details in git history.
- 2026-12-14: widening to a comprehensive Arknights report (folder renamed).
- 集成戰略 report v1 built on its own branch (`docs/rogue-report.md`):
  report switch, `userId()` + `rogue()` in `skland.js`, `rogue-core.js` (tested),
  `rogue-db.js` (own IndexedDB `arknights-rogue`), `rogue-view.js`, `rogue-page.js`.
  Not merged, not pushed; checked on synthetic runs only.

## Next step
- Owner reviews the branch: `git diff main...HEAD` (code in `src/public/rogue-*.js`).
- Real-schema check: `docker build -t arknights-battle-report:dev src`, start preview
  `battle-report-dev`, log in, press Update on 集成戰略, copy "Fields received"; compare
  with "Unverified" in `docs/rogue-report.md`.
- Two-draft text review of `view.*` and `rogue.*` in `src/public/strings.js` (terms to
  confirm: "Copy" in `docs/rogue-report.md`).

## Known broken / left alone
- Anchors calibrated on one player only; recheck when more data exists.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; `grid.*` strings await text review; backup blobs unpadded.
- Offline anchor script with the early-anchor blend not written (`docs/accounts-and-data.md` §8).
- 集成戰略 runs are not in JSON export, backups or calibration yet (owner decision).

## Needs a human
- The Skland Cred: the user only, never an agent.
- Whether to rename the GitHub repo, image and site title (server pulls by image name).
- 集成戰略: include runs in export/backup? keep the `/user/me` fallback? Push is a deploy:
  review it as high-risk (new Cred-signed requests).

## Last verified
- 2026-12-14 (branch): `(cd src && npm test)` → 152/152. Then `docker build -t
  arknights-battle-report:dev src` + preview `battle-report-dev` with synthetic runs and a
  stubbed Skland: 6 themes read in order, four languages, both themes, 375 px, 衛戍 unchanged.
