# State: arknights-battle-report

## Working on / how far
- Increments 1–3 done: binding (Cred, QR, official site), IndexedDB archive, JSON export/import, four
  languages, home-page report (six-axis radar calibrated on the user's matches,
  alliance tiers from `src/public/alliance-tiers.js`), header menus, light/dark themes,
  match cards with images. Design and calibration: `docs/report-design.md`.
- Release: public GitHub repo (MIT), signed images on GHCR; every push to main touching
  `src/` or the workflow deploys (build = run*100+attempt; `deploy/update.sh` refuses lower
  builds). build-501 is serving. Server facts only in the local ops log.
- Committed, not pushed:
  - GitHub link in the header;
  - pick a stored role to update it (remembered across visits);
  - recovery-code backups (`src/public/vault.js`, `src/vault-store.js`, `/api/vault`; see
    "Recovery-code backup as built" in `docs/accounts-and-data.md`).

## Next step
- Before the push: the server's compose needs the `/data` volume and `VAULT_DIR` (see
  `deploy/compose.yml`), and its reverse proxy must not log request headers. Then a T3
  review of the push diff, and `git push`. Check with
  `gh run list --workflow release.yml -L 1`.
- Then: calibration upload with its consent card (phases 0–1 in `docs/accounts-and-data.md`).

## Known broken / left alone
- Anchors calibrated on one player only; recheck when more data exists.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; `grid.*` strings still await their text review.
- Backup blobs are not padded (size hints at match count).

## Needs a human
- The Skland Cred: the user only, never an agent.
- Design decisions in `docs/accounts-and-data.md` section 8, incl. a privacy contact.
- Approve the server compose change for backups (a push deploys).

## Last verified
- 2026-12-13: `(cd src && npm test)` 79/79; then `docker build -t arknights-battle-report:dev src` and
  preview `battle-report-dev` (adds the `/data` volume and `VAULT_DIR`): backup create,
  restore with typos, clear, turn off locally, delete; role pick; 375 px.
- 2026-12-13: run 49069330472 passed; live site serves `slider.js` (HTTP 200).
