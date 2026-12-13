Write an independent design proposal (English, Markdown, at most about 250 lines). Another author is writing one from the same brief; the owner will keep the best parts of each. Do not read any files: everything you need is below.

## The tool today
- A private, non-commercial fan web tool for the game Arknights. It reads a player's own match history for one game mode (Stronghold Protocol) from Skland, the publisher's community app, through its unofficial, community-reverse-engineered API. It turns that history into reports: a radar with 8 axes on fixed 0–100 scales, a 5-letter "play style" type, activity grids and per-match cards.
- Architecture:
  - a static site plus a tiny Node 22 server (no npm dependencies, a read-only Docker container with 128 MB) on one small VPS in Germany, under a strict CSP;
  - the server serves files and a stateless login relay. A Hypergryph account token passes through the relay to be exchanged for a short-lived code; the server stores and logs nothing;
  - the Skland credential (Cred), which grants read access to the player's Skland account, is held only in the browser's memory and is sent only to Skland;
  - matches are kept in the browser's IndexedDB, because Skland returns only recent matches, so the history exists in that one browser only. Players can export and import a JSON backup.
- It is a public test deployment (HTTPS, noindex). The players are mostly Chinese-speaking (mainland, Taiwan, Hong Kong), with some English and Japanese speakers. One maintainer, plain browser JavaScript, a public MIT repo.
- Game data and art belong to the publisher; the tool must stay non-commercial and must not look official.
- The radar anchors and style thresholds were calibrated on ONE player's ~100 matches, which is why the owner wants more data.
- There is already an aggregate function, `calibration(matches)`, that the player can copy by hand. It contains only counts and percentile summaries, with no ids, uids, names or timestamps. It holds:
  - mode, difficulty and result counts;
  - kills per round and seconds per round, overall and by difficulty;
  - alliance tier figures;
  - active alliances and top layer;
  - squad quality and squad size;
  - rounds cleared by difficulty, and rounds when interrupted;
  - matches per active day;
  - the number of active days.
- Raw match records contain: the game uid, match id, start and end timestamps, difficulty, mode (solo or multiplayer), result, rounds, kills, boss kills, strategy, alliances with tiers, a squad of operators with tiers and equipment, and, in multiplayer, possibly the other players' info.

## What the owner asked for
1. "Consider adding an account system and storing data" (server-side).
2. On the bind page, a consent dialog asking whether the user agrees to the collection of de-identified data, used to improve the radar and the play-style judgement.

## Cover, with a clear recommendation for each
1. The goals an account system and server storage would serve here (for example cross-device history, a backup that survives a browser wipe, calibration data). Is a full account system needed, or does a lighter design reach the same goals? Compare at least: no accounts with an anonymous opt-in upload; identity derived from the game account; the tool's own accounts; end-to-end encrypted sync. For each, cover the security and maintenance burden for one maintainer, and what a breach would expose.
2. If anything is stored server-side: what exactly, in what form, for how long, and how a user deletes it. Data minimisation.
3. De-identification for the calibration data:
   - per-match rows versus per-player aggregates;
   - why hashing a game uid is not anonymisation (the uid space is small);
   - timestamps, nicknames, and other players in multiplayer matches;
   - linkability across uploads, deduplication without identity, abuse and poisoned data;
   - a minimum cohort size before any figure is published.
4. Consent design:
   - when it is asked (on bind? after the first report?);
   - opt-in by default, separate from binding (binding must work without consent);
   - what the dialog must state;
   - how to change one's mind later, and what withdrawal can and cannot undo for data that was truly anonymous.
   Write the dialog text in Traditional Chinese and in English (short: a title, 3–5 lines, two buttons, and a "details" link).
5. Legal exposure, briefly, without overstating: GDPR (server in Germany), China's PIPL for mainland players (cross-border transfer), and the platform's terms on using unofficial-API data. Note what a non-commercial hobby project still has to do, such as a privacy notice. State uncertainty where it exists.
6. A phased plan, smallest useful step first, with which steps touch the server, the CSP or the relay.
7. The decisions the owner must make, as a short numbered list.
