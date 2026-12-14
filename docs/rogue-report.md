# Integrated Strategies (集成战略) report: v1

Status: 2026-12-14, v1 on its own branch, not merged. The owner ran the first version
on a live account: the rogue endpoint answered and runs were stored, and `endingText`
turned out to be rich text (a JSON list of styled pieces). Other fields are still
unchecked; see "Unverified".

## What v1 does

- An independent site on its own domain, in the Stronghold page's style (owner's
  decision, 2026-12-14, after a switch on one page and then a `/rogue/` path). The same
  image serves it with `SITE=rogue`: `src/public/rogue/` at the root, plus an allowlist
  of shared files from `src/public` (`server.js`, `SHARED`). The Stronghold site never
  serves `src/public/rogue/`. Each header links to the other site at `PEER_URL`
  (deploy setting; the link is left out when unset). Backups and calibration stay off
  on this site. Being another origin, it shares no storage with the Stronghold site.
  Deploy order: let the image with `SITE` support go live first, then add the
  `rogue-report` service (`deploy/compose.yml`); a rollback to an older image would
  otherwise serve the Stronghold site on the new domain.
- Login works as on the Stronghold page (paste a Cred, QR code, official-site token),
  through the same relay; the Cred stays in this page's memory. Binding reads only the
  role list. Logins are not shared between the two pages.
- With a bound account, "Update" reads every theme once, then the report shows one
  theme at a time: tiles, runs per difficulty, squads, operators, the lifetime block
  from Skland, the run list with details, and a "Fields received" panel.
- Runs are kept in a separate IndexedDB database, `arknights-rogue` (version 2 adds a
  `roles` store; the upgrade keeps stored runs). The Stronghold Protocol database
  (`arknights-battle-report`) is not upgraded or touched.
- Look: `docs/design-system.md` applies as on the Stronghold page (shared `styles.css`
  tokens and trim; `rogue.css` adds only report parts, on the same tokens). Images, as
  the Stronghold match cards have them: theme art (`topics[].pic`) as a banner over the
  theme, squad and collectible icons, operator portraits as `.op` tiles (elite top left,
  level bottom right, six-star edge in the accent). Each picture is read from the first
  image field a record has (`core.js` `IMAGE_FIELDS`) and kept only if it is https on a
  Hypergryph host, the CSP `img-src` set; otherwise, or when it fails to load, the tile
  shows the name's first two characters. Skland sends no operator or collectible
  pictures, so those come from the game CDN by asset id (`operatorPicture`,
  `itemPicture`); squads have no CDN icon and keep their initials.
- Layout per theme (owner-approved 2026-12-14): a banner with the theme name, span and
  four headline figures over the faded theme art (no operator portraits, at the
  owner's request); the four averages as one strip; difficulty and squad rows with a
  clear-rate bar; most-used operators as an avatar wall with run counts; each run card
  adds a row of collectible icons under its squad.
- Entry animation (`rogue/intro.js`, CSS at the end of `rogue.css`): the Stronghold
  page's overlay, HUD, title and leave transition, with a run map in place of the 8×8
  board: nodes drop in, one route lights up node by node to the boss, gyroscope rings
  over the boss. Same rules: once per tab (`abr.rogue.intro`), again on a theme switch,
  any key or press skips without pressing the focused control, off under reduced motion.
  The lifecycle code is a copy of `src/public/intro.js`: fix both together.
- Not in v1: JSON export and import, recovery-code backup, calibration upload, share
  image, play-style text. Each changes a format or a server contract and needs its own
  decision. The page says the runs are kept in this browser only.

Code in `src/public/rogue/`: `core.js` (pure rules, tested in
`src/test/rogue-core.test.js`), `db.js` (IndexedDB), `view.js` (DOM), `app.js` (login,
update, wiring; the login part is a copy of the Stronghold page's), `rogue-strings.js`
(this site's text, falling back to the shared `strings.js`), `index.html`, `rogue.css`. Shared:
`userId()` and `rogue()` in `skland.js`, `styles.css`, `theme.js`, `i18n.js`.

## Requests

All signed by the existing `get()` in `skland.js` and sent only to `zonai.skland.com`.

| Request | When | Read |
|---|---|---|
| `GET /api/v1/user/teenager` | Once per bound client, on the first update | `data.teenager.userId` |
| `GET /api/v1/user/me` | Only if the call above has no id or a server error | `data.user.id` |
| `GET /api/v1/game/arknights/rogue?uid=&targetUserId=&topicId=` | Once per theme per update, 800 ms apart | Everything below |

- The Skland user id stays in the client's memory, like the Cred; it is never stored.
- The first theme asked is the first one in the stored theme list, or `rogue_1` when
  nothing is stored yet. Its answer's `topics[]` lists the rest; each is asked once.
  If the first theme fails with a server error and no list exists, `rogue_1` is tried
  once. At most 12 themes are read from a list.
- A theme that fails with a server error is skipped and counted in the status line. A
  rejected Cred, a network failure or a clock (signature) error stops the update.
- The update takes the page's busy lock, so it never runs beside a login or a delete
  on the same page. Unbinding stops it before its next request.

## Stored data

`runs` store, key `[uid, topicId, id]`:
`{ uid, topicId, id, endTs, favoured, firstSeenAt, lastSeenAt, raw }`.

- `raw` is the run as Skland sent it, so fields added later stay available.
- One answer's `history.records[]` and `history.favourRecords[]` are read together; a
  run in both is stored once and marked `favoured`. A starred run older than the
  `records` window is therefore still kept.
- Merge rule (same as 衛戍 matches): the copy seen later wins field by field, but only
  with a real value; `null`, `''` and `[]` never erase a stored value. `favoured`
  follows the later copy. Nothing is deleted by an update.
- A run whose own ids name another theme (`rogue_N_` prefix on its squad, collectible
  or totem ids) is not stored under the theme asked, and the status line counts it.
  This guards against an answer that ignores `topicId`, without relying on
  `isSelected`.

`topics` store, key `[uid, topicId]`, the newest answer per theme without its runs:
`{ topic {id, name, pic}, topics[], selected, career, history (no records), itemInfo,
responseKeys, fetchedAt }`. `gameUserInfo` and `userCharInfo` are not kept.

`roles` store, key `uid`: `{ uid, name, channel }` of the bound account, so the role
list keeps names after the Cred is gone.

## Report rules (`rogue/core.js`)

- Unknown is never zero: a missing or malformed field reads as `null`, and averages
  say how many runs they rest on.
- `success`: boolean, `0`/`1` or `'true'`/`'false'`; anything else is unknown and left
  out of the success rate.
- Highest difficulty cleared: the largest `modeGrade` among successful runs. Skland's
  own `career.clearInfo.difficulty` is shown separately in the lifetime block.
- Runs per difficulty: every `modeGrade`, highest first, with its clear rate.
- Run summary: `endingText` is Skland's sentence about the run as a JSON list of
  pieces (`{type, content, color, fontSize}`). It is shown as text with the pieces
  that carry a size or a non-white colour in bold; plain text is shown as it is. It
  is never inserted as HTML.
- Favourite squads: `band.id` counted over all runs, with success rate.
- Most-used operators: `troopChars` (else `initChars`), each operator once per run.
- Averages: score, run time (`endTs - startTs`, seconds or milliseconds accepted),
  nodes (`cntArrivedNode`), zones (`cntCrossedZone`), boss fights (`cntBattleBoss`).
- Lifetime block: `clearInfo` plus every top-level number of `career`, in Skland's
  order. Only `game` and `node` get a label; every row also shows its raw field name
  until each meaning is confirmed. Nested theme-specific blocks are not shown.
- Run details: starting operators, `lastChars`, collectibles (names from `itemInfo`,
  else the id), totems, tags, last stage, seed.
- Ties in rankings sort by id (code point), so every browser language agrees.

## Unverified (check on a live account)

1. **Every other field shape.** The schema comes from community notes
   (FrostN0v0/nonebot-plugin-skland, ProbiusOfficial/Skland_API). The "Fields
   received" panel lists field names only, never values, so the owner can copy it and
   compare without sharing data.
2. **How many runs `records[]` holds.** Assumed a recent window, like 衛戍. Look at
   the run count after the first update, then again after a week of play.
3. **`isSelected`.** Whether it marks the theme asked for or the player's own choice.
   The fields panel shows `selected: requested / other / none`.
4. **`/user/teenager`** as the source of `targetUserId`, and `/user/me` as a fallback.
5. **`modeGrade`** as the difficulty number, and the meaning of `mode` (shown raw).
6. **Run ids**: unique per account and theme, stable between fetches. If ids repeat
   across themes the key still separates them; if they change between fetches, runs
   would be stored twice.
7. **`lastChars`** labelled "final squad", **`cntRecruitUpgrade`** labelled
   "promotions", **`tagList`** labelled "tags": meanings guessed.
8. **Image fields.** Which records carry a picture, under which field, and on which
   host. The fields panel lists the operator and squad field names; an image field
   that is missing or on another host simply shows the fallback.
9. **Theme names** come from Skland (Simplified Chinese) in every language, like
   operator names in the 衛戍 report.

## Copy

This site's text (`src/public/rogue/rogue-strings.js`: `rogue.*` and the keys it overrides,
such as `app.title`, `bind.intro`) and the Stronghold header link `site.rogue` were
written in one pass for v1 and await the two-draft review. Terms to confirm there: ja 収集品 (collectibles; the JP wiki uses
it), the English and Japanese names of 密文板 (shown as "Tablets (密文板)" and 密文板),
"boss fights" for `cntBattleBoss`, and whether en/ja should show official theme names
instead of Skland's Chinese ones.
