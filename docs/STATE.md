# State: arknights-battle-report

## Working on / how far
- Increments 1–3 done: binding (Cred, QR, official site), IndexedDB archive, JSON export/import, four
  languages, home-page report (six-axis radar calibrated on the user's matches,
  alliance tiers from `src/public/alliance-tiers.js`), header menus, light/dark themes,
  match cards with images. Design and calibration: `docs/report-design.md`.
- Release: public GitHub repo (MIT), release workflow
  (`.github/workflows/release.yml`, signed images on GHCR), deployment
  examples in `deploy/` (Caddy HTTPS, verified-digest updates).

## Next step
- Public test site; server facts only in the local ops log. Deploy on push: every push to main touching `src/` or the workflow builds,
  signs and moves :release (build = run*100+attempt); `deploy/update.sh` refuses lower
  builds. build-501 (30-day default, sliding pills `src/public/slider.js`) is serving.
- Footer links the GitHub repo (local commit, not pushed).
- Designing accounts, server storage and an opt-in calibration upload with consent:
  first draft `docs/accounts-and-data.md` (brief: `docs/accounts-and-data-brief.md`).
  Next: compare with the second draft, merge, review the result, then put the
  decisions in its section 7 to the user. No code until the user decides.
- The 2-minute timer is installed. Next: a `git push` of an app change should
  reach the site within ~7 min; check with `gh run list --workflow release.yml -L 1`.

## Known broken / left alone
- Anchors calibrated on one player only; recheck when more data exists.
- Images unseen with real metadata (hosts: bbs/web.hycdn.cn); ja alliance terms unverified.
- No grid month labels; B服 untested; Chrome may offer to save the Cred field (untested);
  `grid.*` strings still await their text review.

## Needs a human
- The Skland Cred: the user only, never an agent.
- Later: game names in 繁中/English/日本語 (ja difficulty names unverified).

## Last verified
- 2026-12-13: run 49069330472 passed; live site serves `slider.js` (HTTP 200).
- 2026-12-13: `(cd src && npm test)` 66/66; restyle checked at 127.0.0.1:3001 in light,
  dark and 375 px (pill follows the selection, no overflow, share preview).
- 2026-12-13 (v0.2.0 live): site 200 over HTTPS with CSP/HSTS/noindex headers; Skland
  preflight allows any origin; first timed update succeeded.
