# State: arknights-report

## Working on / how far
- Increments 1–3 done: binding, IndexedDB archive, JSON export/import, four languages,
  report with radar and play style (`docs/report-design.md`), themes, match cards.
- Release: every push to main touching `src/` deploys (signed GHCR image, `deploy/update.sh`).
  Server facts only in the local ops log.
- Live: backups, anonymous calibration upload, 3D entry animation, play style v2.
- Design locked 2026-12-14 (`docs/design-system.md`, owner-approved); live since run 49306705017.
- 集成戰略 v1 on branch `rogue-report` (`docs/rogue-report.md`): an independent site, same
  image with `SITE=rogue` (`src/public/rogue/`), linked both ways via `PEER_URL`. Owner
  ran it once on a live account. Login lock fixes on both pages. Main merged in.
  Now: art pass to `docs/design-system.md` (images, own entry animation). Not merged.

## Next step
- Owner reviews the branch: `git diff main...HEAD` (code in `src/public/rogue/`).
- Real-schema check: build the image, start preview `rogue-dev` (`http://localhost:3003/`),
  log in, Update, copy "Fields received"; compare with "Unverified" in `docs/rogue-report.md`.
- Two-draft text review of `src/public/rogue/rogue-strings.js` and `site.rogue`.
- Deploy: add the `rogue-report` service and Caddy site (`deploy/*` examples) on the server.
- At 7 uploads: pipe calibration.json into `node src/calibration-anchors.js`, copy into `ANCHORS`.

## Known broken / left alone
- Anchors: 4-upload blend live; Activity anchors from one player. ja alliance terms unverified.
- No grid month labels; B服 untested; `grid.*` strings await text review; backup blobs unpadded.
- 集成戰略 runs are not in JSON export, backups or calibration yet (owner decision).

## Needs a human
- The Skland Cred: the user only, never an agent.
- Whether to rename the GitHub repo, image and site title (server pulls by image name).
- Any major visual change needs the owner's approval first (`docs/design-system.md`).
- 集成戰略: include runs in export/backup? keep the `/user/me` fallback? Push is a deploy:
  review it as high-risk (new Cred-signed requests, server routing).

## Last verified
- 2026-12-14 (branch): `(cd src && npm test)` all pass. Then `docker build -t
  arknights-battle-report:dev src` + previews `battle-report-dev` and `rogue-dev`, stubbed
  Skland: bind, update, unbind mid-task, failed QR, four languages, dark, 375 px, links.
