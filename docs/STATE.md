# State: arknights-report

## Working on / how far
- Increments 1–3 done: binding, archive, export/import, report (`docs/report-design.md`).
- Live: backups, calibration upload, entry animation, play style v2, the locked design
  (`docs/design-system.md`, owner-approved 2026-12-14, run 49306705017).
- 集成戰略 v1 live (`docs/rogue-report.md`): an independent site, same image with
  `SITE=rogue` (`src/public/rogue/`), linked both ways via `PEER_URL`; its own entry
  animation, owner-approved 2026-12-14. Server setup not done yet.
- Merged, not pushed: play style split into 總評 / 盟約 tabs (`docs/alliance-style.md`);
  thresholds for the alliance tab are first guesses.

## Next step
- Push main (play style 總評 / 盟約 tabs, `docs/alliance-style.md`, merged 2026-12-14);
  the push deploys. 集成戰略 v1 is already live (b843fe4, run 49312966301).
- Real-schema check in preview `rogue-dev`: log in, Update, compare "Fields received" with `docs/rogue-report.md`.
- Two-draft text review of `src/public/rogue/rogue-strings.js` and `site.rogue`.
- Server: `rogue-report` service + PEER_URL in the server's compose.override.yml, a Caddy site
  in the shared Caddyfile; DNS for the rogue domain (waits for the owner's approval).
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
- 2026-12-14 (main after the alliance-tab merge): `(cd src && npm test)` 170/170. Earlier, rogue branch: `docker build -t
  arknights-battle-report:dev src` + previews `battle-report-dev` and `rogue-dev`, stubbed
  Skland: bind, update, unbind mid-task, failed QR, four languages, dark, 375 px, links;
  art pass: intro light/dark/375 px, Enter/Space skip, synthetic runs, image fallbacks.
