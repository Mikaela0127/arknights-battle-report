# Stronghold Protocol Battle Report

A small web page that reads **your own** Arknights 卫戍协议 (Stronghold Protocol)
match history from Skland (森空岛), keeps every match in your browser, and turns it into
a battle report: play-style evaluation, a six-axis radar, most-used strategies,
alliances and operators, and a GitHub-style activity grid.

Skland only shows your latest 100 matches. Sync now and then and the page keeps the
older ones for you.

## Privacy model

- No accounts. The server serves the page and a login relay, which stores and logs
  nothing. The only thing it stores is an opt-in recovery-code backup, and only as
  ciphertext (see below).
- Three ways to bind: paste a Cred from skland.com (computer), scan a QR code with
  the Skland app (computer and phone), or copy the account token shown at
  web-api.hypergryph.com/account/info/hg after logging in to the official site (works
  on a phone alone).
- QR and official-site login need the relay because Hypergryph's login service
  answers only its own sites. The relay turns the scan, or the pasted account token,
  into a one-time code; the page trades that code for a Cred directly with Skland, so
  the Cred never reaches the server. An account token exists in the relay only during
  one request. Pasting a Cred does not use the relay.
- Your Skland Cred stays in the page's memory (gone on reload) and is sent only to
  Skland's API, signed in the browser (Web Crypto HMAC + MD5).
- Matches live in this browser's IndexedDB for this site's address. Export a JSON
  backup from the Data menu; import it to move to another browser or address.
- Optional recovery-code backup (Data menu):
  - The browser makes a 28-character code: 120 random bits plus a check.
  - From the code it derives a vault id and an AES-256-GCM key (HKDF-SHA-256).
  - It encrypts the gzipped archive and stores the ciphertext on the server under the
    id. The server keeps only a hash of the id, so its files alone cannot be used to
    fetch a backup.
  - Entering the code on another device restores and merges everything.
  - The server cannot read a backup or recover a lost code.
  - Backups unused for 180 days are deleted.
- A strict Content-Security-Policy allows scripts only from the site itself, network
  requests only to the site itself (the login relay) and Skland's API, and images only
  from the site itself and Hypergryph's CDN.

## Run locally

Node 22 or newer, or Docker.

```bash
(cd src && npm test)
docker build -t arknights-battle-report:dev src
docker run --rm -p 127.0.0.1:3001:3001 arknights-battle-report:dev
```

Then open <http://localhost:3001>. Web Crypto and the clipboard need a secure context,
so anything other than localhost must be served over HTTPS.

## Releases and deployment

Every push to `main` that changes the app (`src/`) or the release workflow runs the
tests, publishes the image to `ghcr.io/mikaela0127/arknights-battle-report` as
`:build-N` (N grows with every run and re-run, and is kept as a label in the image),
signs it with cosign (keyless, bound to this repository's release workflow, `main` and
a push) and moves `:release` to it unless `main` has newer app changes, which their own
run deploys. Version tags (`v1.2.3`) are plain git markers.

`deploy/` holds deployment examples: a compose file that runs a pinned digest, a Caddy
site with HTTPS (and an optional password), and a systemd timer whose `update.sh`
pulls `:release` every 2 minutes, deploys it only if the signature verifies (signed
from `main`), and rolls back if the new container is not healthy; it never moves to a
lower build number or retries a digest that failed. It verifies with a digest-pinned cosign image. Run it as a
non-root user in the docker group, from a folder only that user can write. The GHCR package must be public for an anonymous pull.

## Notes

- The Skland API is unofficial and community reverse-engineered; it may change.
  This tool only reads your own data, and only when you press Sync.
- Alliance tier rules (`src/public/alliance-tiers.js`) come from the game's activity
  table as mirrored by [ArknightsGameData](https://github.com/Kengxxiao/ArknightsGameData).
- Unofficial and non-commercial; not affiliated with Hypergryph or Skland. Arknights
  names, data and artwork belong to Hypergryph and are not covered by this project's
  license. Images are loaded from Hypergryph's CDN, not redistributed.

## License

MIT for the code in this repository; see [LICENSE](LICENSE).
