<!-- Draft 1 of 2 (2026-12-13). The second, independent draft and the combined review are pending. -->
# Accounts, server storage and calibration data: proposal

## 1. What the request is really for

Two different needs hide behind "accounts and storage":

| Need | Who benefits | Needs identity? | Needs server storage? |
|---|---|---|---|
| A. Better radar anchors and style thresholds | every player (better reports) | no | yes, but only aggregates |
| B. History that survives a browser wipe or follows the player to another device | the player | some way to find "my" data again | yes, the full records |

A is the reason the owner wants data now: the anchors rest on one player's ~100 matches.
B is a convenience that JSON export and import already cover by hand. They should be
designed separately, because A can be nearly anonymous, while B holds the most sensitive
thing the tool touches: a full play history tied to a game account.

**Recommendation:** build A now, with no account system. Postpone B. If B is wanted
later, use end-to-end encrypted sync with a recovery code, not accounts with passwords.

## 2. Options compared

| Option | What the server holds | What a breach exposes | Burden for one maintainer |
|---|---|---|---|
| 0. Nothing (today) | nothing | nothing | none |
| 1. Anonymous opt-in contribution | per-player aggregate figures under a random id | coarse statistics, no game identity | low: one endpoint, one append-only file |
| 2. Identity from the game account (log in by proving the uid) | records keyed by uid | play histories tied to real game accounts | high: the server must check a Skland Cred or token, which breaks today's promise that the Cred never reaches the server |
| 3. The tool's own accounts (email or password) | emails, password hashes, records | all of that, plus password reuse | highest: sign-up, reset mail, lockout, abuse handling |
| 4. End-to-end encrypted sync | encrypted blobs under a random id | ciphertext only (metadata: size and timing) | medium: a key-handling UX, and a lost code means lost data |

Option 2 is worth calling out. It looks convenient ("you already bind your game
account"), but proving the uid to the server means the server receives a Cred or token
it can use. Today's whole security story is that the server never sees a Cred. Do not
trade that away for sign-in.

## 3. Phase A in detail: the calibration contribution

### What is sent
A per-player aggregate, not per-match rows: the existing `calibration()` output with
these changes:

- **Coarsen:** percentiles rounded (seconds to 5 s, kills per round to 0.5); counts above
  50 bucketed. Activity becomes a bucket (1, 2–3, 4–7, 8+ matches per active day).
- **Never sent:** uid, nickname, match ids, any timestamp, strategy and operator
  names beyond the alliance and tier figures already in the aggregate, and anything about
  other players in multiplayer matches.
- **Guards:** only when the player has at least 10 rated matches; with a version field
  so old clients cannot pollute new anchors.
- **Shown first:** a "show exactly what will be sent" view prints the JSON before any
  upload.

Why not hash the uid: Arknights uids are short numeric strings, so all of them can be
hashed in minutes. A hashed uid is a pseudonym anyone can reverse, not anonymisation.

### Identity without identity
The browser makes a random contribution id (128-bit, `crypto.getRandomValues`) and keeps
it in localStorage. Re-uploads from the same browser replace the earlier row, so one
player is not counted ten times. The same id lets the player delete their row (a
"withdraw and delete my data" button). The id is pseudonymous, not anonymous; the
privacy notice says so. A player who clears the browser loses the ability to delete by
id. The notice says that too, and gives a contact for manual deletion.

### Server side
- `POST /api/contribute` and `DELETE /api/contribute/<id>`: JSON only, same Origin
  checks and size cap as the relay, rate-limited per client in memory.
- **IP addresses:** not stored or logged. The rate limiter keeps them in memory only,
  as the relay already does.
- **Storage:** one JSON Lines file on a small writable volume. Today's container is
  read-only, so that is a server change.
- **Retention:** rows older than 24 months are dropped. An anchor release keeps only the
  derived figures.
- **Abuse:**
  - schema and range validation;
  - robust statistics (medians, trimmed percentiles), so a few forged rows barely move
    an anchor;
  - a daily cap per client;
  - the maintainer reviews outliers before each anchor release.
- **CSP:** no change, since `connect-src 'self'` already covers it.

### Publishing
New anchors only when at least 20 contributors are in the cohort. Only derived anchor
values go into the repo, never contribution rows. The rows stay on the server.

## 4. Consent

- **Separate from binding.** Binding, reports and export work the same whether the
  player agrees or not. Declining has no cost and no repeated nagging.
- **When to ask:** once, after the first successful bind and fetch, when the player has
  seen their own report. It is easier to judge "help calibrate this radar" after seeing
  it. Asking inside the bind flow mixes consent with getting the tool to work, which
  reads as a condition.
- **Default:** no. No pre-ticked box. Both buttons equally prominent.
- **Change later:** a toggle in the data menu, with "delete my contributed data". The
  choice is kept in localStorage, per browser, and asked again only when what is
  collected changes (a consent version).
- **Withdrawal:** stops future uploads and deletes the row by id. Anchors already
  derived from many players are not recomputed. The notice says this plainly.

### Dialog text

**Traditional Chinese**

> **幫忙改進雷達與風格判定？**
> 雷達與風格判定的標準目前只參考了少數玩家的對局。願意的話，本工具會把你的對局整理成匿名統計（例如各難度的回合用時分布），上傳到位於德國的伺服器，用來校準標準。
> 不會上傳遊戲 UID、暱稱、對局時間，也不會上傳隊友的資料。你可以先查看要上傳的內容，之後也可以隨時在「資料管理」撤回並刪除。
> 不同意也能照常使用所有功能。
> [不同意] [同意] · 查看會上傳的內容 · 隱私說明

**English**

> **Help improve the radar and play-style results?**
> The radar and play-style thresholds are based on only a few players' matches so far. If you agree, this tool turns your matches into anonymous statistics (such as how long rounds take at each difficulty) and uploads them to a server in Germany to recalibrate those thresholds.
> Your game UID, nickname, match times and teammates' data are never uploaded. You can view exactly what is sent first, and withdraw and delete it at any time under Data.
> Everything works the same if you decline.
> [No thanks] [Agree] · See what is sent · Privacy notice

(These are first drafts. The four-language strings go through the usual two-draft text
process.)

## 5. Legal exposure (not legal advice; hedged where uncertain)

- **GDPR.**
  - The server is in Germany, so GDPR applies to what it stores.
  - The random contribution id makes the rows pseudonymous, and pseudonymous data is
    still personal data. Plan for: consent as the legal basis; a privacy notice (who,
    what, why, how long, rights, contact); deletion on request; no processing beyond the
    stated purpose.
  - The household exemption does not cover a public site.
- **PIPL (mainland players).**
  - Uploading to Germany is a cross-border transfer. PIPL asks for separate consent and
    a notice naming the recipient and location; the dialog names Germany for that
    reason.
  - Truly anonymised information falls outside PIPL. The coarsened aggregate without
    the id would be closer to that, but then deletion and de-duplication are lost.
  - Whether a hobby site with no mainland entity is ever enforced against is uncertain.
    Building to the rule is cheap here.
- **Publisher terms.**
  - The tool already uses an unofficial API.
  - Storing aggregated, derived statistics is a smaller step than storing or
    redistributing raw records, and much smaller than option 2 or 3, which would mirror
    account-linked data from the platform.
  - Never publish rows; publish only anchors.
- **Non-commercial** status does not remove these duties. It does keep the risk
  profile low.

## 6. Phased plan

| Phase | Work | Touches |
|---|---|---|
| 1 | Privacy notice page; the "what would be sent" view built from `calibration()` with coarsening; consent dialog and data-menu toggle, with upload disabled behind a flag | page only |
| 2 | `POST`/`DELETE /api/contribute`, a writable volume, retention job, rate limits; turn the flag on | server, compose, update.sh (volume), T3 review |
| 3 | A local script that reads the rows (copied off the server by the maintainer), computes robust anchors, and prints them for review; release new anchors once at least 20 contributors | repo only |
| 4 (optional) | E2E encrypted sync with a recovery code, if cross-device history is still wanted | server storage of blobs, key UX |

Phase 1 can ship without the server, but the dialog should not be shown until phase 2
exists. A consent prompt for an upload that does not happen yet would mislead.

## 7. Decisions for the owner

1. Build only calibration contributions now (recommended), or also cross-device sync?
2. Keep the random contribution id, which gives deletion and de-duplication but is
   pseudonymous? The alternative is truly anonymous one-shot uploads that cannot be
   deleted or de-duplicated.
3. Ask after the first report (recommended), or inside the bind flow as first requested?
4. A contact for deletion requests and privacy questions, published in the notice: an
   email or GitHub issues? (GitHub issues are public, so they are poor for deletion
   requests.)
5. Retention: 24 months?
6. If option 4 is ever built: is a lost recovery code meaning lost data acceptable?
