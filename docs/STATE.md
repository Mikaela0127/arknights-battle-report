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
- Public repo, signed GHCR releases; public test deployment (HTTPS, noindex) updated
  by a timer. Server facts only in the user's local server-ops log. v0.3.0 live.
- Local commits since v0.3.0: QR fix; official-site method as a paste of
  web-api.hypergryph.com/account/info/hg (works on a phone alone); bind labels without
  "Skland"; phone layout. The user confirmed QR and official-site login locally.
- Share image (canvas, preview, phone share sheet / download) committed locally.
  Next: tag `v0.3.1` on the user's go; user checks album saving on a real phone.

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
