# State: arknights-report

## Working on / how far
- Increments 1–3 done: binding, IndexedDB archive, JSON export/import, four languages,
  report with radar and play style (`docs/report-design.md`), themes, match cards.
- Release: every push to main touching `src/` deploys (signed GHCR image, `deploy/update.sh`).
  Server facts only in the local ops log.
- Live: recovery-code backups and the anonymous calibration upload (2026-12-13; see
  `docs/accounts-and-data.md`, 4 rows on 2026-12-14), the 3D entry animation and art pass
  (run 49186989108), play style v2 (run 49194965662, `docs/play-style-v2.md`).
- Branch `design/site-controls` (not merged): restores the shape scale and translucency taken
  from the owner's site (the art pass had set all radii to 6/4/3px), a mint accent in light,
  intro replays on theme switch; draft `docs/design-system.md`.
- Live since 2026-12-14 (run 49194965662): play style v2 (`docs/play-style-v2.md`):
  `playStyle()` in `report-core.js`, reword button, stamps on the card and share image, `style.*` copy.
- 2026-12-14: widening to a comprehensive Arknights report (folder renamed from
  `arknights-battle-report`). 集成戰略 report v1 in progress on its own worktree branch
  (`rogue-report`); not merged.

## Next step
- Owner approves the design branch → mark `docs/design-system.md` approved, merge into main.
- 集成戰略 v1: finish on its branch (`docs/rogue-report.md` there), then owner review and merge.
- At 7 uploads: pipe calibration.json into `node src/calibration-anchors.js`, copy into `ANCHORS`.

## Known broken / left alone
- Anchors: 4-upload blend live (run 49300107498); Activity anchors still from one player.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; `grid.*` strings await text review; backup blobs unpadded.

## Needs a human
- The Skland Cred: the user only, never an agent.
- Whether to rename the GitHub repo, image and site title (server pulls by image name).
- Approval of the design branch; any major visual change needs it (`docs/design-system.md`).

## Last verified
- 2026-12-14: `(cd src && npm test)` 132/132; run 49300107498 passed; live `report-core.js` has `[394, 0]`.
- Design branch: 132/132; preview `docker build -t arknights-battle-report:design src`, port 3002:
  light, dark, 375 px, Data menu; computed radii match the token table.
