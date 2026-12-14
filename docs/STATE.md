# State: arknights-report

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
  volume); 4 rows on 2026-12-14.
- Live since 2026-12-14 (run 49186989108): 3D entry animation (`src/public/intro.js`, `#intro` in
  `index.html`; dark scene, blueprint palette in light) and a tactical art pass in `styles.css`.
- Live since 2026-12-14 (run 49194965662): play style v2 (`docs/play-style-v2.md`):
  `playStyle()` in `report-core.js`, reword button, stamps on the card and share image, `style.*` copy.
- 2026-12-14: widening to a comprehensive Arknights report (folder renamed from
  `arknights-battle-report`). 集成戰略 report v1 in progress on its own worktree branch
  (`rogue-report`); not merged.

## Next step
- 集成戰略 v1: finish on its branch (`docs/rogue-report.md` there), then owner review and merge.
- At 7 uploads: pipe calibration.json into `node src/calibration-anchors.js`, copy into `ANCHORS`.

## Known broken / left alone
- Anchors: 4-upload blend live (run 49300107498); Activity anchors still from one player.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; `grid.*` strings await text review; backup blobs unpadded.

## Needs a human
- The Skland Cred: the user only, never an agent.
- Whether to rename the GitHub repo, image and site title (server pulls by image name).

## Last verified
- 2026-12-14: `(cd src && npm test)` 132/132; run 49300107498 passed; live `report-core.js` has `[394, 0]`.
- 2026-12-14: run 49194965662 (play style v2); preview: title, reword, stamps, share image,
  en/ja copy. 區, nation titles and three stamps checked by unit tests only.
