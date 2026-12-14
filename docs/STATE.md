# State: arknights-report

## Working on / how far
- Increments 1–3 done: binding, archive, export/import, report (`docs/report-design.md`).
- Live: backups, calibration upload, entry animation, play style v2, the locked design
  (`docs/design-system.md`, owner-approved 2026-12-14, run 49306705017).
- 集成戰略 v1 on branch `rogue-report` (`docs/rogue-report.md`): an independent site, same
  image with `SITE=rogue` (`src/public/rogue/`), linked both ways via `PEER_URL`. Owner
  ran it once on a live account. Login lock fixes on both pages. Main merged in.
  Art pass and run-map intro owner-approved; live since 2026-12-14 (local ops log).
- Operator and relic art now from the game CDN by asset id (d1895f4; Skland sends none).
- Rogue redesign PROTOTYPE, uncommitted in the working tree (`src/public/rogue/view.js`,
  `rogue.css`, `core.js` operatorPortrait): theme hero with headline figures and top-3
  operator portraits, averages strip, clear-rate bars, operator avatar wall, relic icon
  row on run cards. Before/after screenshots were shown to the owner; awaiting approval.

## Next step
- Owner approves the prototype → commit it (add tests for operatorPortrait, note it in
  `docs/design-system.md`); rejected → `git checkout -- src/public/rogue`.
- Unpushed: menu fix 1333242 and CDN art d1895f4. Needs the owner's go, a T2 pre-push
  review, then `git push origin HEAD:main` (deploys both sites).
- Real-schema check: log in on `rogue-dev`, Update, compare with `docs/rogue-report.md`.
- Text review of `src/public/rogue/rogue-strings.js`. At 7 uploads: pipe calibration.json into `node src/calibration-anchors.js`, copy into `ANCHORS`.

## Known broken / left alone
- Anchors from few uploads; ja terms, B服, `grid.*` text unverified; backup blobs unpadded.
- 集成戰略 runs are not in JSON export, backups or calibration yet (owner decision).
- Squad (band) icons: no CDN path found, so squads keep text initials.

## Needs a human
- The Skland Cred: the user only, never an agent.
- Repo/image rename (server pulls by image name); visual changes need owner approval.
- 集成戰略 runs in export/backup? Push = deploy (high-risk review); PEER_URL is server-only.

## Last verified
- 2026-12-14: `(cd src && npm test)` 170/170; prototype viewed in preview `rogue-dev` with
  synthetic runs (real char/relic ids), light, dark and 375 px, no horizontal overflow.
- Earlier: `docker build -t arknights-battle-report:dev src`, previews `battle-report-dev`
  and `rogue-dev` with stubbed Skland: bind, update, unbind mid-task, QR, languages, dark.
