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
- Public repo (tag ruleset, signed GHCR releases). Deployed v0.2.0 to the user's VPS as a public test (HTTPS, no password, noindex):
  container healthy, Caddy site live, systemd timer installed (every 15 min, first
  run exit 0). The user bound a Cred on the live site without problems. Server facts
  are only in the user's local server-ops log.
- Now: three ways to get a Cred (paste / QR / official-site token). Chosen: token via a
  console snippet on ak.hypergryph.com; QR via a server relay plus a Shumei-SDK dId
  sidecar (SDK fetched at run time, sha256-pinned, never in this repo). Waiting on the
  user's test: does generate_cred_by_code work without dId (decides the sidecar).
- Later: text review of `grid.*` strings; push local doc commits.

## Known broken / left alone
- Anchors calibrated on one player only; recheck when more data exists.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; no QR login; Chrome may offer to save the Cred field (untested).

## Needs a human
- The Skland Cred: the user only, never an agent.
- Server details for the deploy: SSH alias, domain, Caddy config location, CPU arch.
- Later: game names in 繁中/English/日本語 (ja difficulty names unverified); R6 share image.

## Last verified
- 2026-12-13: timer-run `update.sh` Result=success; live site 200 over HTTPS with CSP/HSTS/noindex headers; Skland preflight
  allows any origin; `update.sh` first deploy healthy on the server.
- 2026-12-13: `(cd src && npm test)` 45/45; activity views checked at 127.0.0.1:3001
  with synthetic data (week, 30 days, season; light and dark; hover tooltips).
- 2026-12-12: `deploy/update.sh` run locally against the v0.1.0 release (verify,
  healthy, no-op rerun; failure path skips the digest).
