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
- Public repo (tag ruleset, signed GHCR releases). v0.2.0 deployed as a public test
  (HTTPS, no password, noindex), update timer every 15 min; Cred binding works live.
  Server facts are only in the user's local server-ops log.
- Now: three binding methods implemented, uncommitted: paste Cred; QR via a stateless
  relay (`src/qr-relay.js`, `/api/qr/*`, no Shumei SDK: the cred exchange works
  without dId); official-site console snippet (`buildTokenSnippet`). Own QR encoder
  `src/public/qr-code.js`. T3 review round 1 running. Next: apply it, merge its text
  draft into strings.js, commit; the user tests a real scan after a release.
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
