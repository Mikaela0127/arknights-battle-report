# State: arknights-report

## Working on / how far
- Increments 1–3 done: binding, IndexedDB archive, JSON export/import, four languages,
  report with radar and play style (`docs/report-design.md`), themes, match cards.
- Release: every push to main touching `src/` deploys (signed GHCR image, `deploy/update.sh`).
  Server facts only in the local ops log.
- Live: recovery-code backups and the anonymous calibration upload (2026-12-13; see
  `docs/accounts-and-data.md`, 4 rows on 2026-12-14), the 3D entry animation and art pass
  (run 49186989108), play style v2 (run 49194965662, `docs/play-style-v2.md`).
- Design locked 2026-12-14 (`docs/design-system.md`, owner-approved): site-derived shape
  scale and translucency, mint accent in light, intro replays on theme switch. Pushed d10f50c
  (release run 49306705017).
- 2026-12-14: widening to a comprehensive Arknights report (folder renamed from
  `arknights-battle-report`). 集成戰略 report v1 in progress on its own worktree branch
  (`rogue-report`); not merged.

## Next step
- Branch `feature/alliance-style` (worktree `.claude/worktrees/alliance-style`): play style split
  into 總評 / 盟約 tabs (`docs/alliance-style.md`); rules, view, tests, four-language copy and
  the T3 synthesis fixes done. Next: owner looks at the preview, then merge into main.
- 集成戰略 v1: finish on its branch (`docs/rogue-report.md` there), then owner review and merge.
- At 7 uploads: pipe calibration.json into `node src/calibration-anchors.js`, copy into `ANCHORS`.

## Known broken / left alone
- Anchors: 4-upload blend live (run 49300107498); Activity anchors still from one player.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; `grid.*` strings await text review; backup blobs unpadded.

## Needs a human
- The Skland Cred: the user only, never an agent.
- Whether to rename the GitHub repo, image and site title (server pulls by image name).
- Any major visual change needs the owner's approval first (`docs/design-system.md`).

## Last verified
- 2026-12-14: `(cd src && npm test)` 132/132; run 49300107498 passed; live `report-core.js` has `[394, 0]`.
- Design: 132/132; preview: light, dark, 375 px, Data menu, theme switch both ways, Enter/Space
  skip keeps the theme; light text contrast 4.6:1 or better. Live check after run 49306705017:
  `curl -s https://<site>/styles.css | grep -c control-inner-radius`.
