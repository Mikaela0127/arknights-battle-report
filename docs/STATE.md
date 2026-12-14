# State: arknights-report

## Working on / how far
- Increments 1–3 done: binding, archive, export/import, report (`docs/report-design.md`).
- Live: backups, calibration upload, entry animation, play style v2, the locked design
  (`docs/design-system.md`, owner-approved 2026-12-14, run 49306705017).
- 集成戰略 v1 on branch `rogue-report` (`docs/rogue-report.md`): an independent site, same
  image with `SITE=rogue` (`src/public/rogue/`), linked both ways via `PEER_URL`. Owner
  ran it once on a live account. Login lock fixes on both pages. Main merged in.
  Art pass done to `docs/design-system.md`: images (theme art, portraits, icons) and its
  own entry animation (a run map), owner-approved 2026-12-14. On main; rogue site not set up.

## Next step
- Pushed to main as b843fe4 (release run 49312966301 passed, live 2026-12-14). Local `main`
  in the main checkout still needs `git merge --ff-only origin/main`.
- Real-schema check in preview `rogue-dev`: log in, Update, compare "Fields received" with `docs/rogue-report.md`.
- Two-draft text review of `src/public/rogue/rogue-strings.js` and `site.rogue`.
- Server, only after the new image is live: `rogue-report` service + PEER_URL in the server's
  compose.override.yml, a Caddy site in the shared Caddyfile; DNS for the rogue domain.
- At 7 uploads: pipe calibration.json into `node src/calibration-anchors.js`, copy into `ANCHORS`.

## Known broken / left alone
- Anchors: 4-upload blend live; Activity anchors from one player. ja alliance terms unverified.
- No grid month labels; B服 untested; `grid.*` strings await text review; backup blobs unpadded.
- 集成戰略 runs are not in JSON export, backups or calibration yet (owner decision).

## Needs a human
- The Skland Cred: the user only, never an agent.
- Whether to rename the GitHub repo, image and site title (server pulls by image name).
- Major visual changes need the owner's approval (`docs/design-system.md`).
- 集成戰略: include runs in export/backup? keep the `/user/me` fallback? Push is a deploy:
  review it as high-risk. Owner: confirm the rogue domain (the one given resolves elsewhere).

## Last verified
- 2026-12-14 (branch, with the round-1 fixes): `(cd src && npm test)` 169/169. Then `docker build -t
  arknights-battle-report:dev src` + previews `battle-report-dev` and `rogue-dev`, stubbed
  Skland: bind, update, unbind mid-task, failed QR, four languages, dark, 375 px, links;
  art pass: intro light/dark/375 px, Enter/Space skip, synthetic runs, image fallbacks.
