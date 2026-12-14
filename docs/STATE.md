# State: arknights-report

## Working on / how far
- Increments 1–3 done: binding, archive, export/import, report (`docs/report-design.md`).
- Release: a push to main touching `src/` deploys (`deploy/update.sh`); server facts in the local ops log.
- Live: backups, calibration upload, entry animation, play style v2, the locked design
  (`docs/design-system.md`, owner-approved 2026-12-14, run 49306705017).
- 集成戰略 v1 on branch `rogue-report` (`docs/rogue-report.md`): an independent site, same
  image with `SITE=rogue` (`src/public/rogue/`), linked both ways via `PEER_URL`. Owner
  ran it once on a live account. Login lock fixes on both pages. Main merged in.
  Art pass done to `docs/design-system.md`: images (theme art, portraits, icons) and its
  own entry animation (a run map). Not merged.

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
- Major visual changes need the owner's approval (`docs/design-system.md`); pending: the
  集成戰略 run-map entry animation and image layout (screenshots sent).
- 集成戰略: include runs in export/backup? keep the `/user/me` fallback? Push is a deploy:
  review it as high-risk (new Cred-signed requests, server routing).

## Last verified
- 2026-12-14 (branch): `(cd src && npm test)` 169/169. Then `docker build -t
  arknights-battle-report:dev src` + previews `battle-report-dev` and `rogue-dev`, stubbed
  Skland: bind, update, unbind mid-task, failed QR, four languages, dark, 375 px, links;
  art pass: intro light/dark/375 px, Enter/Space skip, synthetic runs, image fallbacks.
