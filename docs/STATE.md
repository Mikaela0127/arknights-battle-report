# State: arknights-battle-report

## Working on / how far
- Increments 1–3 done: binding, IndexedDB archive, JSON export/import, four languages,
  report with radar and play style (`docs/report-design.md`), themes, match cards.
- Release: every push to main touching `src/` deploys (signed GHCR image, `deploy/update.sh`).
  Server facts only in the local ops log.
- Live since 2026-12-13 (run 49140795431): GitHub link in the header, pick a stored role
  to update it, recovery-code backups (`src/public/vault.js`, `src/vault-store.js`,
  `/api/vault`; "Recovery-code backup as built" in `docs/accounts-and-data.md`).
- Merged into main (not pushed, not deployed): anonymous calibration upload + consent
  card (`src/public/calibration.js`, `src/calibration-*.js`, `/api/calibration`), schema 1
  as built in `docs/accounts-and-data.md` §8; strings dual-drafted and T3-reviewed.

## Next step
- Push when the owner asks: T3 push review of `git diff origin/main..main`, disclosure
  scan, and approval to add `CALIBRATION_DIR=/data/calibration` to the server compose.
- Later: offline anchor script with the early-anchor blend (`docs/accounts-and-data.md` §8).

## Known broken / left alone
- Anchors calibrated on one player only; recheck when more data exists.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; `grid.*` strings await text review; backup blobs unpadded.

## Needs a human
- The Skland Cred: the user only, never an agent.
- Approve the push and the server change it needs (CALIBRATION_DIR).

## Last verified
- 2026-12-13: `docker build -t arknights-battle-report:dev src`, preview `battle-report-dev`:
  backup create, restore, clear, turn off locally, delete; role pick; 375 px.
- 2026-12-13: run 49140795431 passed; backups enabled on the server (volume + VAULT_DIR);
  live `/api/vault` create, read, delete with a random id: 200, 200, 200, then 404.
- 2026-12-13, main after merge `e66e5f6`: `(cd src && npm test)` 120/120. Before the merge, preview
  `battle-report-dev` (CALIBRATION_DIR set): upload on load, delete leaves `{}`, four languages.
- The calibration worktree `.claude/worktrees/calib-main` and the `wf/20261213-calib/*` branches
  are merged and can be removed (ask first).
