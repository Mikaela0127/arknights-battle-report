# State: arknights-battle-report

## Working on / how far
- Increments 1–3 done: Cred binding, IndexedDB archive, JSON export/import, four
  languages, home-page report (six-axis radar calibrated on the user's matches,
  alliance tiers from `src/public/alliance-tiers.js`), header menus, light/dark themes,
  match cards with images. Design and calibration: `docs/report-design.md`.
- Release prep: public GitHub repo (MIT), tag-release workflow
  (`.github/workflows/release.yml`, signed images on GHCR), private deployment
  examples in `deploy/` (Caddy password + HTTPS, verified-digest updates).

## Next step
- Waiting for the user's go-ahead to push. Then: `gh repo create
  Mikaela0127/arknights-battle-report --public --source . --push` (needs the token's
  `workflow` scope first), add a ruleset protecting `refs/tags/v*`, tag `v0.1.0`, make
  the GHCR package public, set up the server from `deploy/`.
- Pre-push review done as fallback (Gemini 429): cold-review two rounds, findings fixed;
  `/security-review` cannot run without a remote base.

## Known broken / left alone
- Anchors calibrated on one player only; recheck when more data exists.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; no QR login; Chrome may offer to save the Cred field (untested).

## Needs a human
- The Skland Cred: the user only, never an agent.
- Pushing workflow files needs the gh token's `workflow` scope (`gh auth refresh -s workflow`).
- Server details for the deploy (host, domain, Caddy setup); GHCR package visibility.
- Later: game names in 繁中/English/日本語 (ja difficulty names unverified); R6 share image.

## Last verified
- 2026-12-12: `(cd src && npm test)` 45/45 pass; image built and run read-only with
  the health check (`docker run --read-only --cap-drop ALL`); report rendered at 127.0.0.1:3001
  with synthetic data (zh-Hant, en, ja; season and week views), no console errors;
  synthetic data cleared afterwards.
