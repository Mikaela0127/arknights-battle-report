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
- Public test deployment (HTTPS, noindex); server facts only in the local ops log.
- v0.3.1 live. Committed locally, not pushed: deploy on every push to main touching
  `src/` or the workflow (build = run*100+attempt, signed label; `deploy/update.sh`
  refuses lower builds; timer every 2 min). The server's update.sh and timer must be
  replaced by hand before or with that push; the old script rejects main-signed images.
- Also committed: report opens on 30 days; sliding pills (`src/public/slider.js`).
- Push review passed (all four commits up to f494d25); push is approved by the user.
- The server has the new `deploy/update.sh`; the new timer waits for the user's sudo.
- Next: after the push, check the release run and the live site's new `slider.js`.

## Known broken / left alone
- Anchors calibrated on one player only; recheck when more data exists.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; Chrome may offer to save the Cred field (untested);
  `grid.*` strings still await their text review.

## Needs a human
- The Skland Cred: the user only, never an agent.
- Installing the 2-minute timer needs sudo on the server: the user does it.
- Later: game names in 繁中/English/日本語 (ja difficulty names unverified).

## Last verified
- 2026-12-13: `(cd src && npm test)` 66/66; restyle checked at 127.0.0.1:3001 in light,
  dark and 375 px (pill follows the selection, no overflow, share preview).
- 2026-12-13 (v0.2.0 live): site 200 over HTTPS with CSP/HSTS/noindex headers; Skland
  preflight allows any origin; first timed update succeeded.
