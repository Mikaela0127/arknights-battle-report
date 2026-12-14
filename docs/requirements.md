# Requirements: a complete 衛戍協議 battle report

Status: collecting. The user's requirements go in "Requirements" below; each is checked
against "Data available", which was read from the reference tool
(`refs/stronghold-upstream.nosync/arknights-stronghold-protocol` at `63c38bf`).

## Data available

### Skland endpoints the reference calls

All are read-only and return only the bound account's own data. Requests are signed in
the browser (HMAC-SHA256 then MD5, `public/skland.js`).

| Endpoint | What it returns | Used for |
|---|---|---|
| `/api/v1/auth/refresh` | Short-lived token (≤ 300 s cached) | Signing |
| `/api/v1/game/player/binding` | Arknights roles (uid, nickname, channel, default) | Role picker |
| `/api/v1/game/player/info` | Player profile | Header (name, level) |
| `/api/v1/game/garrison/guide/resource` | Season list, current version metadata: `chars`, `items`, `strategies`, `bonds`; per `seasonId` + `versionId` | Names, icons, skills, modules, bond effects |
| `/api/v1/game/garrison/guide/history-log` | `records[]`: recent matches for a season | Match list, season statistics |
| `/api/ms/game/arknights/garrison/info` | Base64 JSON `career` for a season | Career view |

### Endpoints added for Integrated Strategies (集成战略, v1)

Not used by the reference; from community notes, unverified on a live account. Rules
and stored shape in `docs/rogue-report.md`.

| Endpoint | What it returns | Used for |
|---|---|---|
| `/api/v1/user/teenager` | `teenager.userId`: the Skland account id (not the game uid) | `targetUserId` of the rogue call; memory only |
| `/api/v1/user/me` | `user.id` | Fallback for the line above, only when it gives no id |
| `/api/v1/game/arknights/rogue` | Per theme (`topicId`): `topics[]`, `career`, `history.records[]` and `favourRecords[]`, `itemInfo`, `userCharInfo`, `gameUserInfo`; per `uid` + `targetUserId` + `topicId` | Theme list, run archive, lifetime block |

### Per-match record (`history-log` → `records[]`)

| Raw field | Meaning | Shown per match | Kept after it leaves the window |
|---|---|---|---|
| `id`, `activityId`, `versionId` | Match id, season, game version | yes | yes |
| `modeType` | `LOCAL` tutorial / `SINGLE` solo / `MULTI` team | yes | yes |
| `modeDifficulty` | `TRAINING` `FUNNY` `NORMAL` `HARD` `ABYSS` `FAST` | yes | yes |
| `completeState` | Success / interrupted | yes | yes |
| `gameStartTs`, `gameEndTs` | Start and end (seconds) → date, duration | yes | end time and duration |
| `passRound` | Rounds passed | yes | **no** |
| `killCnt` | Normal enemies defeated | yes | yes |
| `acBossInfo[]` | Per boss: `isKilled`, `isHidden` | normal/hidden kill counts | counts only |
| `trophyBefore`, `trophyAfter` | Trophies before and after | yes | `trophyAfter` only |
| `coinCost` | Funds spent | yes | **no** |
| `syncCnt` | Not interpreted (read, never displayed) | no | **no** |
| `bandId` | Strategy (策略) chosen | yes | yes |
| `bondInfo[]` | Alliances (盟约): `bondId`, `activate`, `layer` | yes | active ids and layers |
| `chessSquad[]` | Final squad: `charId`, `skillId`, `moduleId`, `mergeLevel` (elite/level via traits), `chessInfo.chessLevel` (tier 1–6), `equips[]` | yes | **no** |

### Season career (`garrison/info` → `career`)

- `titleTypeCnt`: counts for six title types (`COIN` 資金管理, `KILL` 補救能力,
  `DAMAGE` 領袖挑戰, `BOND` 盟約理解, `CHAR` 人力調度, `EQUIP` 裝備活用), drawn as a hexagon.
- `normalTitles[]`, `specialTitles[]`: title name, count, icon.
- `bandBadges[]`: strategy badges, `masterVictor` = plated.

This is a season-level summary from the server, not per match.

### What the reference already shows

- **Per match**: mode, difficulty, result, date, duration, rounds passed, kills, normal
  and hidden boss kills, trophies before → after, funds spent, strategy, alliances with
  layers, squad (operator, tier, elite/level, merge level, skill, module, equipment).
- **Per season** (local accumulation): matches and wins, latest trophies, total kills,
  table by mode × difficulty, top 5 strategies with win rate, top 5 alliances with max
  layer, boss kills, duration total/avg/min/max, coverage per metric.
- **Career**: title hexagon, title lists, strategy badges.
- PNG export of the current view.

## Limits that shape any report

1. **Recent window only.** Skland returns only recent matches; anything older exists
   only if it was accumulated locally while still in the window.
2. **The reference accumulates metrics, not matches.** Its local snapshot
   (`stronghold.statistics.v2:[uid, seasonId]` in localStorage) keeps the fields marked
   "yes" above. Squad, equipment, rounds, funds and `trophyBefore` are dropped once a
   match leaves the window, so any per-operator or per-item history needs the full
   record stored locally from now on. Matches already gone cannot be recovered.
3. **Metadata is per game version.** Names and icons must match `seasonId + versionId`;
   older versions are fetched separately (`historyResources`).
4. **Unknown raw fields.** The reference may ignore fields Skland sends (for example
   teammates in `MULTI`, per-round detail). Not checked: needs one look at a real
   `history-log` response, with the user's go-ahead (match data only, never the
   `auth/refresh` response or request headers).
5. **No per-round economy or damage per operator** is in any field the reference reads.

## Requirements

To be filled in from the user's suggestions. Verdicts:
**have** (already read), **derive** (computable from read fields),
**accumulate** (computable, but only for matches stored locally from now on),
**unknown** (needs the raw-field check), **no** (not in the API).

| # | Requirement (user's words, summarised) | Data source | Verdict | Notes |
|---|---|---|---|---|
| R1 | Guided Cred binding like 一圖流: tell the user to open devtools, with the shortcut for their OS and browser (Safari ⌘⌥I, Windows Chrome F12, …), give the code to run | Page only (no API) | have | Design in `docs/cred-binding-flow.md`. Safari also needs "Show features for web developers" enabled first |
| R2 | After the code runs, the console tells the user the Cred is on the clipboard | Page only | have | Plus a "not found, log in first" branch; copy the Cred only, not the token |
| R3 | Once the site has languages, that console reply follows the page language | Page only | have | Snippet regenerated whenever the page language changes |
| R5 | Guests only at first; user accounts maybe later (decided 2026-12-12) | Page only now | have | Guest = browser-only: static server, Cred and records in the browser, no server compute. Keep the stored record format self-contained so a later account can import it. Accounts bring a backend (see `docs/competitors.md`) |
| R6 | Later: an evaluation of the player from their records, rendered as a shareable report image in the style of online personality tests | `career.titleTypeCnt` (six official style axes) + per-match fields | derive / accumulate | Signals: win rate, difficulty and mode mix, strategy and alliance preferences, duration, kills, normal vs hidden boss, funds spent, time of day, streaks, squad tiers and equipment (accumulate). Image drawn in the browser (no server cost). Text rule-based (free) or LLM-written (needs a paid API and a server or the user's key): open |
| R7 | Home page top left: an evaluation of the player from their records | All per-match fields | derive / accumulate | Five traits chosen (32 types); see `docs/report-design.md` |
| R8 | Home page top right: a radar chart (eight axes chosen) | Per-match fields; or `career.titleTypeCnt` | derive / accumulate | Eight axes chosen; see `docs/report-design.md` |
| R9 | Below: most used strategies, operators, alliances | `bandId`, `chessSquad`, `bondInfo` | have (window) / accumulate | Operators need full records stored locally |
| R10 | Below that: GitHub-style activity grid, switchable week / month / season / year / all. 衛戍協議 is now a permanent season-based mode | `gameEndTs` | accumulate | Only matches stored from the first binding on; season dates unknown; only the current season is queryable |
| R11 | Keep every match locally, in full, so old matches survive whatever Skland later shows or limits (decided 2026-12-12) | Whole `history-log` record + the metadata version it needs | accumulate | Store the raw record per match id in the browser (IndexedDB), never delete on a fetch; plus export to / import from a JSON file, since browser storage can be cleared. Basis for R5 (later account import), R9, R10 |
| R12 | Small explanatory text under the radar chart and under the evaluation: the sample shown, the rest collapsed (decided 2026-12-12) | Page only | have | Content in `docs/report-design.md` "Footnotes" |
| R13 | Summary figures include total play time, if the data allows | `gameStartTs`, `gameEndTs` | have (window) / accumulate | Duration per match is in every record the reference has seen; tile shows coverage when some timestamps are missing |
| R4 | Page in 简体中文, 繁體中文, English, 日本語; default follows the system language; language switcher in a prominent place on the home page (decided 2026-12-12) | Page only | have, with a gap | See "Languages" below: game names from Skland are 简中 only |

### Languages (R4)

- **Default**: first match in `navigator.languages`: `zh-Hant`, `zh-TW`, `zh-HK`,
  `zh-MO` → 繁體中文; other `zh*` → 简体中文; `ja*` → 日本語; anything else → English.
  A manual choice is saved by the page and wins over the system language.
- **Switcher**: in the home page header, always visible, labelled with each language's
  own name (简体中文 / 繁體中文 / English / 日本語), not flags.
- **Gap: game data stays in 简中.** Operator, skill, module, item, strategy and alliance
  names come from Skland's `guide/resource`, which the reference requests as
  `zh-hans-CN`. Translating the UI does not translate these. Options, to decide later:
  keep 简中 names in every language; script-convert for 繁中 only; or map ids to
  localised names from a game-data source (衛戍協議 content may not exist on the
  global servers, so en/ja names may be missing).
- **skland.com is Chinese only**, so the en/ja binding steps must quote its Chinese
  labels (e.g. 登录) next to the translation.
