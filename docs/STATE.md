# State: arknights-report

## Working on / how far
- Increments 1–3 done: binding, IndexedDB archive, JSON export/import, four languages,
  report with radar and play style (`docs/report-design.md`), themes, match cards.
- Release: every push to main touching `src/` deploys (`deploy/update.sh`); server facts in the local ops log only.
- Live since 2026-12-13/14: recovery-code backups, anonymous calibration upload, 3D entry
  animation, play style v2 (`docs/play-style-v2.md`). Details in git history.
- 2026-12-14: widening to a comprehensive Arknights report (folder renamed).
- 集成戰略 v1 on its own branch (`docs/rogue-report.md`): an independent site, same image
  with `SITE=rogue` (`src/public/rogue/`), linked both ways via `PEER_URL`.
  Owner ran it once on a live account; `endingText` is rich text, now parsed. Not merged.
- Same branch: two login lock bugs fixed on both pages (failed QR, unbind mid-task).

## Next step
- Owner reviews the branch: `git diff main...HEAD` (code in `src/public/rogue/`).
- Real-schema check: build the image, start preview `rogue-dev` (`http://localhost:3003/`),
  log in, Update, copy "Fields received"; compare with "Unverified" in `docs/rogue-report.md`.
- Two-draft text review of `src/public/rogue/rogue-strings.js` and `site.rogue`.
- Deploy: add the `rogue-report` service and Caddy site (`deploy/*` examples) on the server.

## Known broken / left alone
- Anchors calibrated on one player only; images unseen with real metadata; ja alliance terms unverified.
- No grid month labels; B服 untested; `grid.*` strings await text review; backup blobs unpadded.
- Offline anchor script with the early-anchor blend not written (`docs/accounts-and-data.md` §8).
- 集成戰略 runs are not in JSON export, backups or calibration yet (owner decision).

## Needs a human
- The Skland Cred: the user only, never an agent.
- Whether to rename the GitHub repo, image and site title (server pulls by image name).
- 集成戰略: include runs in export/backup? keep the `/user/me` fallback? Push is a deploy:
  review it as high-risk (new Cred-signed requests).

## Last verified
- 2026-12-14 (branch): `(cd src && npm test)` → 162/162. Then `docker build -t
  arknights-battle-report:dev src` + previews `battle-report-dev` and `rogue-dev`, stubbed
  Skland: bind, update, unbind mid-task, failed QR, four languages, dark, 375 px, links.
