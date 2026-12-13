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
  `docs/accounts-and-data.md` §8). Off on the server: no CALIBRATION_DIR yet, so the
  route answers 503 and the page says it is not collecting.

## Next step
- With the owner's approval, add `CALIBRATION_DIR: /data/calibration` to the server
  compose (as in `deploy/compose.yml`), recreate, then POST/DELETE a test row.
- Later: offline anchor script with the early-anchor blend (`docs/accounts-and-data.md` §8).

## Known broken / left alone
- Anchors calibrated on one player only; recheck when more data exists.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; `grid.*` strings await text review; backup blobs unpadded.

## Needs a human
- The Skland Cred: the user only, never an agent.
- Approve the server change that turns calibration on (CALIBRATION_DIR).

## Last verified
- 2026-12-13: `docker build -t arknights-battle-report:dev src`, preview `battle-report-dev`:
  backup create, restore, clear, turn off locally, delete; role pick; 375 px.
- 2026-12-13: run 49140795431 passed; backups enabled on the server (volume + VAULT_DIR);
  live `/api/vault` create, read, delete with a random id: 200, 200, 200, then 404.
- 2026-12-13: `(cd src && npm test)` 121/121; run 49165720193 passed; live `calibration.js`
  200 and `POST /api/calibration` 503 (feature off).
- The calibration worktree `.claude/worktrees/calib-main` and the `wf/20261213-calib/*` branches
  are merged and can be removed (ask first).
