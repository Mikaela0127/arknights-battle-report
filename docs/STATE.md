# State: arknights-battle-report

## Working on / how far
- Increments 1–3 done: Cred binding, IndexedDB archive, JSON export/import, four
  languages, home-page report (six-axis radar calibrated on the user's matches,
  alliance tiers from `src/public/alliance-tiers.js`), header menus, light/dark themes,
  match cards with images. Design and calibration: `docs/report-design.md`.
- Release prep: public GitHub repo (MIT), tag-release workflow
  (`.github/workflows/release.yml`, signed images on GHCR), deployment
  examples in `deploy/` (Caddy HTTPS, verified-digest updates).

## Next step
- Published (public repo, tag ruleset); `v0.1.0` released, image public and signed.
- Deploying to the user's VPS (public test, no password). DNS and target folder done;
  read-only probes logged (server facts only in the user's local server-ops log).
  `deploy/update.sh` reviewed (three rounds) and tested in `docker:cli`. Next: push,
  copy `deploy/` files plus the server-only override to the target folder, run
  `update.sh` once, append the Caddy site (backup, validate, reload), then the user
  installs the systemd units with sudo.
- Activity redesign committed (9c56bb3); its `grid.*` strings still need the text
  review.

## Known broken / left alone
- Anchors calibrated on one player only; recheck when more data exists.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; no QR login; Chrome may offer to save the Cred field (untested).

## Needs a human
- The Skland Cred: the user only, never an agent.
- Server details for the deploy: SSH alias, domain, Caddy config location, CPU arch.
- Later: game names in 繁中/English/日本語 (ja difficulty names unverified); R6 share image.

## Last verified
- 2026-12-13: `(cd src && npm test)` 45/45; activity views checked at 127.0.0.1:3001
  with synthetic data (week, 30 days, season; light and dark; hover tooltips).
- 2026-12-12: `deploy/update.sh` run locally against the v0.1.0 release (verify,
  healthy, no-op rerun; failure path skips the digest).
