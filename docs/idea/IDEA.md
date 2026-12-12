---
slug: arknights-battle-report
status: exploring        # exploring | validating | graduated | shelved | killed
created: 2026-12-04
updated: 2026-12-12
graduated_to:
---

# Arknights 衛戍協議 Battle Report

**One-liner**: Read the user's own 衛戍協議 (卫戍协议) match history from 森空島
(Skland, Hypergryph's official community app) and generate fuller battle reports per
match and per season; maybe gacha history too.

## Problem

The official game and Skland show 衛戍協議 records in a limited view. The user wants
a more complete report. Data sources the user suggested (2026-12-04): Skland (一圖流
already pulls operator data through it), or 小黑盒's account login for gacha records.
If not feasible, park it.

## Target user

The user, as a player keeping their own records.

## What is possible (checked 2026-12-04)

**Feasible.** Skland returns 衛戍協議 records for the signed-in account, and several
open-source projects already read them. No game reverse engineering is needed. The
API is unofficial (reverse-engineered from the Skland app), can change without notice,
and only lets an account read its own data.

| Project | What it reads / does | Stars, licence, last push | Source |
|---|---|---|---|
| RLayk/arknights-stronghold-protocol | Web page (Node 22). Bind by Skland QR scan or pasted Cred; per match: squad lineup, skills, modules, equipment, alliances (盟约) and layers, normal and hidden boss kills, duration; season stats; PNG export. Skland returns only a recent window, so it accumulates matches locally per role UID and season | 0, Apache-2.0, 2026-11-27 | [GitHub](https://github.com/RLayk/arknights-stronghold-protocol) |
| mumoaurora/astrbot_plugin_weizhu | QQ bot plugin (AstrBot): season stats, last N matches filtered by solo/multi, 极速/终极, finished/interrupted; alliance trends; match detail; optional new-match broadcast (polls every 120 s or more) | 1, MIT, 2026-11-24 | [GitHub](https://github.com/mumoaurora/astrbot_plugin_weizhu) |
| yingchao6622/GarrisonHelperMac | macOS side panel for live play; reads the current-season record from the Skland page after login and merges it with local records | 1, Apache-2.0, 2026-11-26 | [GitHub](https://github.com/yingchao6622/GarrisonHelperMac) |
| LBEILC/StrongholdAssistant, Moonfair/ASP_Assistant, kalibing/StrongholdLogbook | In-game helpers and logbooks (recognition, lineup planning) | 176 / 34 / 0 | GitHub search, 2026-12-04 |
| Skland API references | gxy12345/arknights-plugin (signing and record mapping the above build on), FrostN0v0/nonebot-plugin-skland (77), ProbiusOfficial/Skland_API docs (96; last push 2024-05, partly stale), aynakeya/skland-api SDK | | [arknights-plugin](https://github.com/gxy12345/arknights-plugin), [Skland_API](https://github.com/ProbiusOfficial/Skland_API) |

Gacha history: gugugaga55/ArknightsUID advertises gacha queries through its own
Skland login ([GitHub](https://github.com/gugugaga55/ArknightsUID)); not checked. 小黑盒's
route not researched.

So the competition is a handful of days-old hobby projects with almost no users; the
data fields are known. What "a more complete report" adds beyond them is not defined
yet.

## Rules for this idea

- **Credentials**: the tool's developers never handle a player's Skland Cred or token. The user
  scans the QR code or pastes the Cred into the tool themself. Prefer running a tool
  locally or self-hosted over third-party trial sites, which receive the Cred.
- **Third-party code that handles the Cred**: read it before running it.
- Reading the user's own data is fine; operator art and names are Hypergryph's, so
  reports stay private and non-commercial.

## Edge

A chat-bot report command could reuse the same reader later; a standalone page comes
first.

## Smallest test

Proposal (2026-12-04), to agree with the user before anything runs.

1. Review, then run RLayk/arknights-stronghold-protocol locally (`npm ci && npm start`,
   http://localhost:3000); the user binds with their own Skland app.
2. Look at the user's recent matches and season stats; the user lists what a "more
   complete report" needs that this does not show.

- **Pass if**: the missing items are derivable from the data Skland returns (e.g.
  trends, per-operator win rates, an AI-written match summary).
- **Kill / shelve if**: the missing items are not in the API (e.g. per-round
  economy), or the existing tool already covers what the user wants (then just use
  it).

## Test run (started 2026-12-12)

- **Tool**: [gxy12345/arknights-stronghold-protocol](https://github.com/gxy12345/arknights-stronghold-protocol)
  at `63c38bf` (2026-11-16), the original. RLayk's repo is a fork whose 2026-11-28
  commits replaced the Chinese UI with an English "Stronghold Tracker" page that links
  to an outside site (stronghold-explorer.onrender.com); not used. Clone in
  `upstream.nosync/` (git-ignored, outside iCloud sync).
- **Review** (2026-12-12): read `server.js`, `lib/qr-auth.js`,
  `lib/share-assets.js`, `public/skland.js` in full; grepped the rest for network
  calls and storage.
  - Hosts: only Hypergryph / Skland (`as.hypergryph.com`, `zonai.skland.com`,
    `*.hycdn.cn`, `assets.skland.com`) and Shumei's device-profile endpoint
    (`fp-it.portal101.cn`). The page's CSP allows connections only to itself and
    `zonai.skland.com`.
  - Cred: the QR exchange runs on the local server and hands the Cred to the browser;
    the browser keeps it in localStorage and calls Skland directly. The server stores
    nothing.
  - Risk: `lib/sm.sdk.cjs` is a 278 KB obfuscated Shumei fingerprint SDK, run in
    jsdom / `vm` (not a sandbox) during QR login only. Same blob as
    `utils/sm.sdk.js` in gxy12345/arknights-plugin (38 stars, since 2023); not
    verifiable, so the server runs in Docker.
  - Dependencies: 4 direct (js-md5, jsdom, modern-screenshot, qrcode) from npm; no
    install scripts.
- **Run**: in the clone, `docker build -t stronghold-local:63c38bf .` (non-root,
  `npm ci --ignore-scripts`); start with `.claude/launch.json` config
  `stronghold-local` (port bound to 127.0.0.1:3000), open http://localhost:3000.
  Running since 2026-12-12 (after a macOS prompt the user handled); page loads.
- **Binding by Cred instead of QR** (user's suggestion, 2026-12-12): the same Skland
  Cred that 一圖流 imports also opens the garrison endpoints this tool calls
  (`/api/v1/game/garrison/guide/history-log`, `/api/ms/game/arknights/garrison/info`).
  Pasting the Cred also means the obfuscated Shumei SDK never runs (it is only used in
  the QR exchange). The user gets the Cred themself on skland.com; this tool needs only
  the Cred, not 一圖流's "cred,token" pair.

### 一圖流 (checked 2026-12-12)

- Source is public on GitHub: [Arknights-yituliu/frontend-v2-plus](https://github.com/Arknights-yituliu/frontend-v2-plus)
  (135 stars, active) and [BackEndV3](https://github.com/Arknights-yituliu/BackEndV3)
  (75 stars). Neither has an open-source licence: the frontend's `LICENSE` file holds
  only a suggestion to add one, the backend has none. Readable, not reusable.
- Its Skland import (`src/utils/survey/skland.js`) calls `player/binding`,
  `cultivate/player` and `player/info`; neither repo calls the garrison endpoints, so
  一圖流 does not read 衛戍協議 records.
- Its F12 method: on skland.com, run in the console a one-liner that copies
  `localStorage` keys `SK_OAUTH_CRED_KEY` and `SK_TOKEN_CACHE_KEY` joined by a comma
  (`src/pages/survey/operator.vue`, `CONSOLE_CODE`).

## Open questions & risks

- What does "complete" mean: per-round detail, per-operator stats, trends, a written
  narrative, a shareable image?
- Standalone web page, a chat-bot command, or both?
- Include gacha history?
- The Skland API can change or add stricter signing at any time.

## Log

- 2026-12-04 — idea recorded; Skland data and existing
  衛戍協議 record tools researched. Feasible, so not parked.
- 2026-12-12 — user chose to run the smallest test. Switched to the original upstream,
  reviewed it, built the Docker image; waiting for the user to bind with their own
  Skland app and list what a complete report still needs.
- 2026-12-12 — container running. User pointed at 一圖流's F12 Cred method: same Cred
  works here, and binding by Cred skips the obfuscated SDK. 一圖流 is source-available
  (no licence) and does not read 衛戍協議 records.
