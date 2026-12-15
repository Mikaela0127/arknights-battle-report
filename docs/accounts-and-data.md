# Accounts, server storage and calibration data

Status: proposal, 2026-12-13. Merged from two independent drafts written from
`docs/accounts-and-data-brief.md`, with a combined review applied; awaiting the owner's
decisions (section 8). Nothing here is built yet.

## 1. Two needs, opposite privacy requirements

| Need | Who benefits | Needs identity? | Server holds |
|---|---|---|---|
| A. Better radar anchors and play-style thresholds | every player | no | coarse per-player aggregates |
| B. History that survives a browser wipe or follows the player to another device | the player | a way to find "my" data again | the full records |

- **Need A** is urgent: the anchors rest on one player's ~100 matches.
- **Need B** is a convenience. JSON export and import already cover it by hand.
- **History already grows past Skland's window:** each sync merges the recent matches
  Skland returns into the browser's IndexedDB archive, which keeps every match it has
  seen. Matches are lost only if:
  - the player plays more matches between two visits than Skland's window holds;
  - the browser's storage is cleared without a backup;
  - the player switches device. Without sync, the archive is per browser.
- **Why they are designed separately:** A can be close to anonymous, while B holds the
  most sensitive thing the tool touches, a full play history tied to a game account.

**Recommendation:** no account system. Build A now as an opt-in upload of coarsened
per-player aggregates. For B, first improve local persistence. Add end-to-end encrypted
sync with a recovery code only if players ask for cross-device history.

**Update, 2026-12-13:** the owner asked for the recovery code, so phase 3b (encrypted
sync) was built ahead of phases 0–2. See "Recovery-code backup as built" in section 6.

## 2. Options compared

| Option | Meets | Burden for one maintainer | What a breach exposes |
|---|---|---|---|
| 0. Nothing (today) | neither | none | nothing |
| 1. Opt-in aggregate upload, no accounts | A | low: two endpoints, one small data file | coarse statistics under random slot ids; no game identity |
| 2. Identity from the game account | A, B | high and brittle | play histories and schedules tied to game uids |
| 3. The tool's own accounts | A, B | prohibitive | emails, password hashes, sessions, full histories |
| 4. End-to-end encrypted sync (recovery code) | B | low to moderate | ciphertext and random vault ids; blob size and timing |

**Option 2: why not.** Proving a uid to the server means the server receives a Cred or
token it could use. That breaks the tool's central promise: the relay is stateless and
the Cred never leaves the browser. Even a keyed `HMAC(secret, uid)` is only
pseudonymisation, because the secret sits on the same server; one breach reverses every
row. It would also build exactly the kind of central database of player identities that
raises the publisher's and players' concerns most.

**Option 3: why not.**
- Sessions and CSRF handling to build and maintain.
- Password resets by email, and mail into mainland China delivers poorly.
- Password hashing inside a 128 MB container.
- Support requests for a single maintainer.

## 3. Calibration upload (need A)

### Payload
Built in the browser as `calibrationPayload(matches)` from the existing
`calibration()` aggregate. Only for players with at least 10 rated matches, meaning the
records `rated()` counts: cleared or interrupted runs, tutorial matches left out.

- **Kept:**
  - percentile summaries (p25, p50, p75), coarsened, for kills per round, seconds per
    round (overall and by difficulty), alliance tiers, active alliances and top layer,
    squad quality and size, and rounds cleared or interrupted;
  - matches per active day as a bucket (1, 2–3, 4–7, 8+);
  - a `schema` version, so old clients cannot pollute new anchors.
  - Sub-strata (a difficulty, a mode, interrupted runs) get percentiles only with at
    least 3 matches in them; otherwise the field is omitted. A single-match "p25 = p50 =
    p75" would leak that match's exact values.
- **Changed:**
  - mode, difficulty and result counts become **proportions**, rounded to 2 decimals;
  - the exact match total becomes a `matchTier` (10–24, 25–49, 50–99, 100+);
  - the exact number of active days is dropped. Exact counts let a player who posts a
    screenshot of their report be picked out.
- **Never sent:**
  - uid, nickname, match ids, any timestamp;
  - operator or strategy names;
  - the Cred or account token;
  - anything about other players in multiplayer matches.
- **Shown first:** a "see exactly what is sent" view prints the JSON before any upload.

**Why not hash the uid:** Arknights uids are short numbers, under 10⁹ candidates. An
unsalted hash of every possible uid takes seconds to compute, so a hashed uid is a
reversible pseudonym, not anonymisation.

**Why per player, not per match:**
- The radar and the style type are player-level measures. Pooling raw matches would let
  one 400-match player outweigh twenty 20-match players.
- A sequence of per-match tuples (difficulty, rounds, kills, alliances) is a
  fingerprint: anyone who knows two of a player's matches could single out the rest.

### De-duplication and deletion without identity
- **Slot:** on opt-in, the browser creates a random 256-bit `submissionSecret` and keeps
  it locally. The server stores only `slot = SHA-256(submissionSecret)`.
- **Uploads overwrite:** a new upload replaces the slot's row, with no history, so the
  data holds one current snapshot per browser. Uploads are at most weekly, and only
  after at least 5 new matches.
- **Deletion:** "Delete my contributed data" sends the secret. The server hashes it and
  deletes the row; the browser then forgets the secret.
- **Leak safety:** a leaked data file holds only slot hashes, which cannot be used to
  delete or overwrite anyone's row.
- **Two browsers = two slots:** one player who opts in on two browsers fills two slots.
  That small duplication is accepted rather than collecting any identity.

### Server
- **Endpoints:** `POST /api/calibration` and `DELETE /api/calibration`. JSON only, under
  4 KB, with the same Origin checks as the relay.
- **Validation:** a strict schema with no unknown keys; optional strata may be absent.
  Game-physics invariants:
  - p25 ≤ p50 ≤ p75;
  - each proportion lies in [0, 1], and they sum to 1 within ±0.02 (rounding makes
    1/3 + 1/3 + 1/3 = 0.99);
  - every value within hard game bounds.
- **No IP or User-Agent is stored or logged.** Rate limits live in memory only (as in
  the relay), plus a global daily cap.
- **Storage:** the root filesystem stays read-only. Add a small dedicated volume
  (`/data`, `noexec,nosuid`) holding one JSON map keyed by slot. Node 22's `node:sqlite`
  is still experimental, and a few hundred rows do not need it.
  - **Writes are serialised:** every change goes through one in-memory queue.
  - **Atomic replace:** each write goes to a temp file inside `/data`, then `fsync`, then
    rename.
  - **Size cap:** `MAX_SLOTS = 5000` keeps the file and heap well inside 128 MB.
- **Before launch, check:**
  - the container's user can write and rename on the volume (fresh volumes are often
    root-owned);
  - the reverse proxy writes no access log for `/api/*`. Node not logging IPs means
    nothing if the proxy does.
- **Timestamps:** each row keeps only a server-set `YYYY-MM`, used for expiry.
- **Retention:** rows expire after 180 days, about one season. Published anchors keep
  only derived values.

### Publishing anchors
- **Offline:** a local script reads a copy of the data file, computes anchors with
  robust statistics, and prints histograms, so forged spikes are visible before
  anything ships.
- **Robust anchors:** anchors come from trimmed percentiles, or from p25, p50 and p75
  extended by the interquartile range, never from raw p90, p95 or max. With 30 slots a
  p90 rests on 3 of them, which a few forged uploads could move.
- **Cohort floor, in two gates:**
  - first release at 50 slots overall, and 30 within any difficulty or mode stratum
    whose figures are used;
  - recut the anchors again at 100 overall and 50 per stratum.
- **What gets published:** only anchor values go into the repo, with N and the date.
  Rows are never published.

## 4. Consent

- **Placement (owner's decision, 2026-12-13): a required choice before the first
  import.**
  - After the bind succeeds and before the first matches are imported, the bind panel
    asks the question.
  - The import continues only after the player picks one of the two buttons. Either
    answer imports and unlocks every feature; there is no way to skip the question, and
    no third path.
  - Asked once per browser, and again only when the payload changes (a consent version).
    Uploads still wait until the player has at least 10 rated matches.
  - It is shown as a step of the bind panel, not inside the token or Cred fields, so it
    is not mistaken for part of logging in.
  - **Why this is still free consent:** declining costs nothing, both buttons have equal
    weight, and the wording says either answer continues the import. A forced choice is
    allowed; a forced "yes" is not (GDPR Art. 7(4)).
- **Opt-in:** off by default, no pre-ticked box, both buttons equally prominent.
  Binding, sync, reports and backups work the same either way. Declining has no cost,
  and the question does not return.
- **What it must state:**
  - the purpose;
  - what is sent, with a link to the live JSON preview;
  - what is never sent;
  - where the data is stored (Germany) and for how long (180 days);
  - how to withdraw.
- **Changing one's mind:** a toggle in the Data menu ("Anonymous calibration sharing"),
  plus "Delete my contributed data" while a secret exists. Consent is asked again only
  when the payload changes (a consent version).
- **What withdrawal can and cannot undo:**
  - It stops uploads and deletes the row at once.
  - It cannot find a row whose secret was lost with a wiped browser; that row expires
    within 180 days. GDPR Art. 11 does not require keeping extra identifying data just
    to be able to honour such a request.
  - It cannot "un-average" anchors already released.

### Dialog text (first drafts; the four-language strings go through the two-draft process)

**繁體中文**

> **幫忙改進雷達與風格判定？**
> 目前的判定標準只建立在一位玩家的對局上。若你同意，瀏覽器會把對局整理成匿名統計摘要（例如各難度比例、每回合用時與擊殺的分布），上傳到位於德國的伺服器（180 天內未更新即刪除），之後同步新對局時每週最多更新一次。
> 摘要不會包含遊戲 UID、暱稱、登入憑證、幹員與策略名稱、對局時間或隊友的資料。
> 不論選哪一個都會繼續匯入對局，所有功能照常使用；之後可隨時在這個瀏覽器的「資料管理」更改，並刪除已上傳的摘要。
> 查看實際上傳內容 · 隱私說明　［不分享］［同意分享］

**English**

> **Help improve the radar and play-style results?**
> The current thresholds are calibrated on just one player's matches. If you agree, your browser turns your matches into an anonymous summary (such as difficulty ratios and how round times and kills are spread), uploads it to a server in Germany (deleted within 180 days if not updated), and updates it at most weekly as you sync new matches.
> The summary never includes your game UID, nickname, login credentials, operator or strategy names, match times, or teammates' data.
> Either choice continues the import and everything works the same. You can change this and delete your summary from this browser at any time under Data.
> See exactly what is sent · Privacy notice　[Don't share] [Agree to share]

## 5. Legal and platform exposure (not legal advice)

- **GDPR (server in Germany).**
  - The household exemption does not cover a public site, even a non-commercial
    noindex one.
  - Slot hashes plus the IP address seen during upload make the rows arguably
    pseudonymous, not anonymous, so plan as if GDPR applies:
    - consent as the legal basis (Art. 6(1)(a)), with withdrawal as easy as giving it;
    - a privacy notice (controller contact, purpose, data, retention, rights). For PIPL
      Art. 39 it also names the recipient and how to contact it, the purpose and method,
      the data categories, and how to exercise rights, rather than relying on the word
      "Germany" in the card;
    - minimisation and the 180-day expiry.
- **PIPL (mainland players).**
  - It applies to services offered to people in mainland China. Uploading to Germany is
    a cross-border transfer if the data is personal information, which needs separate
    consent and a notice naming the recipient and country. The dialog names Germany for
    that reason.
  - Truly anonymised information falls outside PIPL. The coarsened aggregate is close
    to that, but the deletable slot keeps it pseudonymous.
  - The March 2024 cross-border provisions exempt operators below 100,000 individuals a
    year (non-sensitive data, not critical infrastructure) from all three transfer
    mechanisms: security assessment, standard contract and certification. They do not
    exempt from consent and notice.
  - Direct collection by an overseas site also sits near PIPL's local-representative rule
    (Art. 53), which a hobby site cannot realistically meet.
  - Enforcement against a foreign hobby site is untested, and building to the rule is
    cheap.
- **Publisher terms: the main practical risk.**
  - Reverse-engineered API access is already outside the platform's terms.
  - Fan tools are tolerated in practice when they stay non-commercial, never look
    official, keep request rates low, and do not build central databases of credentials,
    uids or other players. Option 1 stays inside that line; options 2 and 3 would cross
    it.
- **Baseline even for a hobby project:**
  - a privacy notice page;
  - the unofficial-tool disclaimer (already in the footer);
  - a non-personal contact address.
  - A German Impressum is generally tied to business-like services; staying free of
    ads, donations and affiliate links keeps the site clearly non-commercial (uncertain;
    a contact address is good practice regardless).

## 6. Phased plan

| Phase | Work | Server | CSP | Relay |
|---|---|---|---|---|
| 0 | Strip other players' data on local save if match cards do not show it, plus a one-time scrub of records already stored; `calibrationPayload()` with tests; JSON preview; privacy notice page; `navigator.storage.persist()` on bind | no | no | no |
| 1 | `/api/calibration` endpoints, `/data` volume, validation, expiry sweep; consent card and Data-menu toggle | yes: compose volume, review at T3 | no (`connect-src 'self'` already) | no |
| 2 | Offline recalibration script; release new anchors once the cohort floor is met | no | no | no |
| 3 (only if asked) | Backup reminders after many unsaved matches; then E2E encrypted sync (AES-256-GCM in the browser, padded blobs, 180-day inactivity expiry) | 3b: yes | no | no |

The consent card ships with phase 1, never before it. A prompt for an upload that
does not exist yet would mislead.

### Recovery-code backup as built (phase 3b, 2026-12-13)

- **Code:** 28 Crockford base32 characters, made of 120 random bits and a 16-bit
  SHA-256 check. The 4 trailing bits must be zero.
- **Keys:** HKDF-SHA-256 derives two values from the code with different info strings:
  a 256-bit vault id and an AES-256-GCM key.
- **Blob:** a format byte, then the IV, then AES-GCM of the gzipped archive JSON. The
  AAD is the format byte plus the id.
- **API:** `GET`/`PUT`/`DELETE /api/vault`, with the id in the `X-Vault-Id` header so
  it stays out of access logs.
  - Writes are conditional: `If-None-Match: *` to create, `If-Match` to replace.
  - The server stores the blob in a file named SHA-256(id), writing it atomically.
  - Caps: 1 MB per blob, 2000 vaults, 512 MB in total.
  - Expiry: 180 days without use.
  - Creating vaults is limited per client: 3 an hour and 6 a day.
- **Client:**
  - Backups share the archive lock with sync, import and clear. A backup runs after new
    matches arrive and when the page opens; it pulls, merges, re-encrypts and pushes,
    retrying on a version conflict.
  - A blob that fails to decrypt is never overwritten.
  - Clearing the archive turns backup off in that browser. "Turn off in this browser"
    keeps the server copy; "Turn off and delete" removes it.
- **Not done:** blob padding (sizes leak roughly how many matches a player has).

## 7. What stays the same

- The Cred never leaves the browser except to Skland.
- The relay stays stateless.
- Match records stay in IndexedDB.

## 8. Decisions for the owner

Answered 2026-12-13:

1. No account system: yes. The recovery-code sync was also built (phase 3b).
2. Consent placement: a required choice on the bind panel before the first import.
3. The deletable slot is kept.
4. Thresholds as designed: at least 10 rated matches per upload, at most weekly and
   after 5 new matches; 180 days promised. Rows expire after 5 calendar months, about
   151 days at most, because the server keeps only the month.
   - **Early anchors:** until the first gate (30 players), recompute the anchors every 3
     new players. Each early anchor is a blend: (n × cohort value + k × current value) /
     (n + k), with k = 10. This keeps a cohort of 3 from replacing the one-player anchors
     outright, and from publishing values that sit close to one person's figures.
   - As built (`src/calibration-anchors.js`): the cohort scale is the current one moved
     onto the median of the players' medians, so each point shifts by n/(n+k) of that
     gap and the spread stays until a gate. At least 3 players per measure. Tempo uses
     the non-极速 seconds per round weighted by difficulty share. First run 2026-12-14
     with n = 4 (Tempo, Synergy, Build); Activity stays (only a coarse bucket is sent).
5. Teammates' data stays in local records for now; it is never uploaded.
6. Privacy contact: the repository's GitHub Issues page.

### Payload schema 1 as built

- **Modes:** only `SINGLE`, `MULTI` and `OTHER`. A closed list, so a modified client
  cannot store free text in a key.
- **Difficulties:** `FUNNY`, `NORMAL`, `HARD`, `ABYSS`, `FAST` and `OTHER`.
- **Bounds:** `topLayer` up to 200 (real layers reach about 150). `squadQuality` is the
  0–1 score.
- **Quartile values:** non-zero values are at least 0.01, with 2 significant digits. The
  server stores the snapped values, not what was sent.
- **Code:** `src/calibration-validate.js` (server) and `src/public/calibration.js`
  (browser).
- **Schema 3 (2026-12-15):** adds `resultsByMode` (result shares for `SINGLE` and
  `MULTI`, each only from 3 matches) and `stats.secondsPerRoundByMode` (quartiles outside
  极速, solo capped at 600 s as the radar caps it). Same kinds of figures as before, so
  the consent version stays 1. Schemas 1 and 2 are still accepted.
  `src/calibration-anchors.js` then reads Tempo from team only and adds solo figures.
