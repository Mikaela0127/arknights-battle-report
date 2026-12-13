# State: arknights-battle-report

## Working on / how far
- Increments 1–3 done: binding (Cred, QR, official site), IndexedDB archive, JSON export/import, four
  languages, home-page report (six-axis radar calibrated on the user's matches,
  alliance tiers from `src/public/alliance-tiers.js`), header menus, light/dark themes,
  match cards with images. Design and calibration: `docs/report-design.md`.
- Release prep: public GitHub repo (MIT), tag-release workflow
  (`.github/workflows/release.yml`, signed images on GHCR), deployment
  examples in `deploy/` (Caddy HTTPS, verified-digest updates).

## Next step
- Public repo (tag ruleset, signed GHCR releases). v0.2.0 deployed as a public test
  (HTTPS, no password, noindex), updated by a timer; Cred binding works live.
  Server facts are only in the user's local server-ops log.
- v0.3.0 live: Cred paste and official-site snippet work; QR fails after the app
  confirms. Uncommitted fix (`src/qr-relay.js`, `src/public/skland.js`): base64 grant
  codes, grant success via msg 'OK', reason code in the error. T3 review running. Next: commit, tag `v0.3.1` on the
  user's go; user retries a scan. Later: `grid.*` text review.

## Known broken / left alone
- Anchors calibrated on one player only; recheck when more data exists.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; Chrome may offer to save the Cred field (untested).

## Needs a human
- The Skland Cred: the user only, never an agent.
- Server details for the deploy: SSH alias, domain, Caddy config location, CPU arch.
- Later: game names in 繁中/English/日本語 (ja difficulty names unverified); R6 share image.

## Last verified
- 2026-12-13: `(cd src && npm test)` 62/62; QR tab checked at 127.0.0.1:3001 (code
  shown, polling stops on tab switch and menu close).
- 2026-12-13 (v0.2.0 live): site 200 over HTTPS with CSP/HSTS/noindex headers; Skland
  preflight allows any origin; first timed update succeeded.
- 2026-12-13: `(cd src && npm test)` 45/45; activity views checked at 127.0.0.1:3001
  with synthetic data (week, 30 days, season; light and dark; hover tooltips).
- 2026-12-12: `deploy/update.sh` run locally against the v0.1.0 release (verify,
  healthy, no-op rerun; failure path skips the digest).
