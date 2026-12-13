# Stronghold Protocol Battle Report

A small web page that reads **your own** Arknights 卫戍协议 (Stronghold Protocol)
match history from Skland (森空岛), keeps every match in your browser, and turns it into
a battle report: play-style evaluation, a six-axis radar, most-used strategies,
alliances and operators, and a GitHub-style activity grid.

Skland only shows your latest 100 matches. Sync now and then and the page keeps the
older ones for you.

## Privacy model

- No accounts and no backend storage. The server serves the page and a login relay;
  the relay stores and logs nothing.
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

Tagging a version (`v1.2.3`; push one tag and let its run finish before the next) runs the tests, publishes the image to
`ghcr.io/mikaela0127/arknights-battle-report` as `:1.2.3`, signs it with cosign
(keyless, bound to this repository's release workflow and tag) and moves `:release` to
it when it is the highest version. Pushing to `main` deploys nothing.

`deploy/` holds deployment examples: a compose file that runs a pinned digest, a Caddy
site with HTTPS (and an optional password), and a systemd timer whose `update.sh`
pulls `:release`, deploys it only if the signature verifies, and rolls back if the new
container is not healthy; it never moves to an older version or retries a digest that
failed. It verifies with a digest-pinned cosign image. Run it as a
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
