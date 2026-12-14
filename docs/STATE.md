# State: arknights-report

## Working on / how far
- Increments 1–3 done: binding, IndexedDB archive, JSON export/import, four languages,
  report with radar and play style (`docs/report-design.md`), themes, match cards.
- Release: every push to main touching `src/` deploys (signed GHCR image, `deploy/update.sh`).
  Server facts only in the local ops log.
- Live since 2026-12-13/14: recovery-code backups, anonymous calibration upload, 3D entry
  animation, play style v2 (`docs/play-style-v2.md`). Details in git history.
- 2026-12-14: widening to a comprehensive Arknights report (folder renamed from
  `arknights-battle-report`).
- 集成戰略 report v1 built on its own branch (`docs/rogue-report.md`):
  report switch, `userId()` + `rogue()` in `skland.js`, `rogue-core.js` (tested),
  `rogue-db.js` (own IndexedDB `arknights-rogue`), `rogue-view.js`, `rogue-page.js`.
  Not merged, not pushed; checked on synthetic runs only.

## Next step
- Owner: review the branch, then log in on a preview and copy "Fields received" to check
  the real schema and run count (`docs/rogue-report.md` "Unverified").
- Two-draft text review of the new `view.*` and `rogue.*` keys (written once for v1);
  terms to confirm are listed under "Copy" in `docs/rogue-report.md`.
- Offline anchor script with the early-anchor blend (`docs/accounts-and-data.md` §8).

## Known broken / left alone
- Anchors calibrated on one player only; recheck when more data exists.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; `grid.*` strings await text review; backup blobs unpadded.
- 集成戰略 runs are not in JSON export, backups or calibration yet (owner decision).

## Needs a human
- The Skland Cred: the user only, never an agent.
- Whether to rename the GitHub repo, image and site title (server pulls by image name).

## Last verified
- 2026-12-14 (branch): `(cd src && npm test)` 152/152. Preview with synthetic runs and a
  stubbed Skland: update reads 6 themes in order, report in four languages, both themes,
  375 px; 衛戍 view unchanged.
