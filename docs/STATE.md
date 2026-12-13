# State: arknights-battle-report

## Working on / how far
- Increments 1–3 done: binding (Cred, QR, official site), IndexedDB archive, JSON export/import, four
  languages, home-page report (six-axis radar calibrated on the user's matches,
  alliance tiers from `src/public/alliance-tiers.js`), header menus, light/dark themes,
  match cards with images. Design and calibration: `docs/report-design.md`.
- Release: public GitHub repo (MIT), signed images on GHCR; every push to main touching
  `src/` or the workflow deploys (build = run*100+attempt; `deploy/update.sh` refuses lower
  builds). build-501 is serving. Server facts only in the local ops log.
- Live since 2026-12-13 (run 49140795431): GitHub link in the header, pick a stored role
  to update it, recovery-code backups (`src/public/vault.js`, `src/vault-store.js`,
  `/api/vault`; "Recovery-code backup as built" in `docs/accounts-and-data.md`).
- In progress: workflow run `20261213-calib` (server + client modules for the
  calibration upload and consent card) builds in `.claude/worktrees`, ending on branch
  `wf/20261213-calib/integration`; nothing merged into main yet.

## Next step
- Backups answer 503 on the site until the server's compose gets the `/data` volume and
  `VAULT_DIR=/data/vaults` (see `deploy/compose.yml`); its reverse proxy must not log
  request headers. Needs the owner's approval (server change).
- When the workflow finishes: review `git diff main..wf/20261213-calib/integration`,
  run the four-language text through the two-draft review, then ask before merging.

## Known broken / left alone
- Anchors calibrated on one player only; recheck when more data exists.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; `grid.*` strings await text review; backup blobs unpadded.

## Needs a human
- The Skland Cred: the user only, never an agent.
- Design decisions in `docs/accounts-and-data.md` section 8, incl. a privacy contact.
- Approve the server compose change for backups; approve merging the calibration branch.

## Last verified
- 2026-12-13: `(cd src && npm test)` 79/79; then `docker build -t arknights-battle-report:dev src` and
  preview `battle-report-dev` (adds the `/data` volume and `VAULT_DIR`): backup create,
  restore with typos, clear, turn off locally, delete; role pick; 375 px.
- 2026-12-13: run 49140795431 passed; live `app.js` has the backup code, `/api/vault` 503.
