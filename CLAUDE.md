# arknights-report

## What this is
A private tool that reads the user's own Arknights records from 森空島 (Skland) and
turns them into fuller reports. It started with 衛戍協議 (卫戍协议, Stronghold Protocol
mode) match history, per match and per season, and since 2026-12-14 is widening into a
comprehensive Arknights report: 集成戰略 (Integrated Strategies) runs next, then an
account overview from `player/info`. Graduated from the idea incubator on 2026-12-12;
the origin card, research and test log are in `docs/idea/IDEA.md`. Current state and
next step: `docs/STATE.md`.

The folder and the GitHub repo were renamed from `arknights-battle-report` to
`arknights-report` on 2026-12-14 (owner's decision); the GHCR image moved with it
(`ghcr.io/mikaela0127/arknights-report`) and `deploy/update.sh` reads a `.env` that still
names the old image once. The browser database name, the archive format and the backup
key salt keep the old name on purpose: changing them would orphan users' data.

## Layout
- `src/`  — main source; the files actually being changed
- `docs/` — documentation written for this project (`docs/idea/` = incubator card)
- `refs/` — reference material (PDFs, specs, third-party code). **Read-only, do not modify.**
  - `refs/stronghold-upstream.nosync/arknights-stronghold-protocol/` — clone of
    [gxy12345/arknights-stronghold-protocol](https://github.com/gxy12345/arknights-stronghold-protocol)
    at `63c38bf` (Apache-2.0), the reader reviewed and run in the incubator test. Kept
    out of git and iCloud by the `.nosync` suffix.
- `data/` — data files

## Stack
New code (decided 2026-12-12), reusing only the reference's API knowledge. Plain browser
JS modules, no framework and no npm dependencies; Skland requests are signed in the
browser (Web Crypto HMAC + own MD5 in `src/public/md5.js`). `src/server.js` serves
`src/public` with a strict CSP, plus the login relay (`src/qr-relay.js`, no storage
or logs) under `/api/qr/` and `/api/token/`, and opt-in recovery-code backups
(`src/vault-store.js`, ciphertext only, encrypted in `src/public/vault.js`) under
`/api/vault` when `VAULT_DIR` is set. Matches are kept in the browser's IndexedDB.
With `SITE=rogue` the same server runs the Integrated Strategies site from
`src/public/rogue/` instead (its own domain; `PEER_URL` links the two sites).
Node 22+ for the server and `node --test`. Runs in Docker.

- `src/public/`: page (`index.html`, `app.js`), Skland client (`skland.js`), backup
  crypto (`vault.js`), sliding selection (`slider.js`), menu sizing (`layout.js`), share image (`share-card.js`), archive
  rules and storage (`archive-core.js`, `archive-db.js`), languages (`i18n.js`,
  `strings.js`), console snippet and platform detection (`platform.js`), QR encoder
  (`qr-code.js`).
- UI text: two independent drafts, best kept per key, then a combined review.

## Conventions
- Everything written to a file is in English: comments, identifiers, docs, commit messages.
- Chat with the user is in Traditional Chinese.
- Confirm `git status` is clean before making changes; summarise `git diff` afterwards.
- The folder is in iCloud-synced `~/Documents`: dependency and build folders get a
  `.nosync` suffix, or the code runs in Docker.
- Public GitHub repo (MIT), commits under the GitHub noreply address. Push only when the
  user asks; before any push the user-level security review applies. Never commit real
  deploy values (domain, server paths, password hashes): `deploy/` holds examples only.
- Releases: every push to `main` that touches `src/` or the workflow makes
  `.github/workflows/release.yml` test and publish the image to GHCR (`:build-N`,
  `:release`), so a push is a deploy; `v*.*.*` tags are plain markers. The user's
  server pulls `:release` itself every 2 minutes.
  The deployment is a public test since 2026-12-13 (HTTPS, no password, noindex): each
  visitor's Cred stays in their own browser; the server serves static files, the
  stateless login relay (account tokens pass through it, Creds never do) and encrypted
  backups (a `/data` volume).

## Commands
```bash
# Run the reviewed reference tool, bound to localhost only (or preview config `stronghold-local`)
docker run --rm --name stronghold-local -p 127.0.0.1:3000:3000 stronghold-local:63c38bf
# Stopping the preview does not stop the container; stop it explicitly (stateless, --rm)
docker stop stronghold-local
# Rebuild its image from the reference clone
docker build -t stronghold-local:63c38bf refs/stronghold-upstream.nosync/arknights-stronghold-protocol

# This tool: unit tests, then build and run on 127.0.0.1:3001 (or preview config `battle-report-dev`)
(cd src && npm test)
docker build -t arknights-battle-report:dev src
docker run --rm --name battle-report-dev -p 127.0.0.1:3001:3001 arknights-battle-report:dev
docker stop battle-report-dev
# The Integrated Strategies site: same image with SITE=rogue on 127.0.0.1:3003 (preview `rogue-dev`)
docker run --rm --name rogue-dev --read-only -e SITE=rogue -e PEER_URL=http://localhost:3001/ -p 127.0.0.1:3003:3001 arknights-battle-report:dev
docker stop rogue-dev
```

## Watch out for
- **Visual design is locked**: `docs/design-system.md` fixes the shape scale,
  translucency, controls and game trim (shape and translucency follow the owner's
  personal site). Any major visual change needs the owner's explicit approval, with a
  before/after screenshot, before it is built. Never restyle "in passing" inside
  another task.
- **Skland Cred**: the user's own credential. Never ask for it, read it, log it, write
  it to a file or put it on a command line, and never read the browser's
  localStorage. The user pastes it into the page themself.
- **Unofficial API**: Skland's endpoints and signing are community reverse-engineered
  and can change; an account can read only its own data. Keep request rates low.
- **Recent window only**: Skland returns only recent matches, so history must be
  accumulated locally. The reference keeps it in the browser's localStorage for the
  `http://localhost:3000` origin; changing the port or host loses that view.
- **Obfuscated SDK**: the reference's `lib/sm.sdk.cjs` (Shumei device fingerprint) runs
  only for QR login and cannot be verified. Cred binding avoids it; if QR login is
  kept, run it in Docker.
- **Assets and scope**: operator art, names and data belong to Hypergryph, so reports
  stay private and non-commercial. This reads the user's own records; it does not
  rebuild or modify the game or the Stronghold-Protocol fan remake.
- `refs/` holds reference material — do not modify it.
