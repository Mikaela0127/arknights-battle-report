# State: arknights-battle-report

## Working on / how far
- Increments 1–3 done: binding, IndexedDB archive, JSON export/import, four languages,
  report with radar and play style (`docs/report-design.md`), themes, match cards.
- Release: every push to main touching `src/` deploys (signed GHCR image, `deploy/update.sh`).
  Server facts only in the local ops log.
- Live since 2026-12-13 (run 49140795431): GitHub link in the header, pick a stored role
  to update it, recovery-code backups (`src/public/vault.js`, `src/vault-store.js`,
  `/api/vault`; "Recovery-code backup as built" in `docs/accounts-and-data.md`).
- Live since 2026-12-13 (run 49165720193): anonymous calibration upload + consent card
  (`src/public/calibration.js`, `src/calibration-*.js`, `/api/calibration`; schema 1 in
  `docs/accounts-and-data.md` §8). Enabled on the server (CALIBRATION_DIR on the /data
  volume); no rows yet.
- Live since 2026-12-14 (run 49186989108): 3D entry animation (`src/public/intro.js`, `#intro` in
  `index.html`; dark scene, blueprint palette in light) and a tactical art pass in `styles.css`.
- Play-style v2 proposed, not built (`docs/play-style-v2.md`): letter code dropped, six
  tiered dimensions, synonym seed, 區 and alliance-landslide titles, stamps.

## Next step
- Build play-style v2 once the owner settles the open decisions at the end of
  `docs/play-style-v2.md` (`traits()` in `report-core.js`, `report-view.js`, `share-card.js`).
- Offline anchor script with the early-anchor blend (`docs/accounts-and-data.md` §8):
  read the calibration file, recompute anchors every 3 players until 30.

## Known broken / left alone
- Anchors calibrated on one player only. main has unpushed docs commits; push with the next change.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; `grid.*` strings await text review; backup blobs unpadded.

## Needs a human
- The Skland Cred: the user only, never an agent.
- Play-style v2: the five open decisions in `docs/play-style-v2.md`.

## Last verified
- 2026-12-13: `(cd src && npm test)` 121/121; run 49165720193 passed; live
  `/api/calibration` with a random secret: POST 200, DELETE deleted:true, cross-site 403.
- 2026-12-14: `(cd src && npm test)` 121/121; run 49186989108 passed; live `intro.js` is the
  latest build; preview: intro in both themes, tap skips, page unlocks after the exit fade.
