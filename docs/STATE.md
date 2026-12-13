# State: arknights-battle-report

## Working on / how far
- Increments 1–3 done: binding, IndexedDB archive, JSON export/import, four languages,
  report with radar and play style (`docs/report-design.md`), themes, match cards.
- Release: every push to main touching `src/` deploys (signed GHCR image, `deploy/update.sh`).
  Server facts only in the local ops log.
- Live since 2026-12-13 (run 49140795431): GitHub link in the header, pick a stored role
  to update it, recovery-code backups (`src/public/vault.js`, `src/vault-store.js`,
  `/api/vault`; "Recovery-code backup as built" in `docs/accounts-and-data.md`).
- In progress: calibration upload + consent card on branch `wf/20261213-calib/integration`
  (worktree `.claude/worktrees/calib-main`): built by workflow run `20261213-calib`, T1
  reviewed per module, T3 security pass, main merged in, schema tightened (closed mode
  list, FAST, 5-month retention). Not merged into main, not deployed.

## Next step
- Gemini T3 is drafting the 39 new `consent.*`/`calibShare.*`/`preview.*`/`privacy.*`
  strings (scratchpad `strings3/`); merge with the current ones, run a T3 synthesis,
  commit on the integration branch.
- Then ask the owner to merge into main; before the push, a T3 push review, and the
  server compose needs `CALIBRATION_DIR=/data/calibration` (see `deploy/compose.yml`).
- Later: offline anchor script with the early-anchor blend (`docs/accounts-and-data.md` §8).

## Known broken / left alone
- Anchors calibrated on one player only; recheck when more data exists.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; `grid.*` strings await text review; backup blobs unpadded.

## Needs a human
- The Skland Cred: the user only, never an agent.
- Approve merging the calibration branch, and its server change (CALIBRATION_DIR).

## Last verified
- 2026-12-13: `docker build -t arknights-battle-report:dev src`, preview `battle-report-dev`:
  backup create, restore, clear, turn off locally, delete; role pick; 375 px.
- 2026-12-13: run 49140795431 passed; backups enabled on the server (volume + VAULT_DIR);
  live `/api/vault` create, read, delete with a random id: 200, 200, 200, then 404.
- 2026-12-13, integration branch: `(cd src && npm test)` 120/120; preview `battle-report-dev`
  with CALIBRATION_DIR: toggle on uploads on load, delete leaves `{}`; consent card layout.
