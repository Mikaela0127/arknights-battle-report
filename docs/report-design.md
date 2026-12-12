# Home page report: layout and scoring proposal

Status: 2026-12-12. Layout, radar axes and evaluation traits chosen by the user
(R7–R10 in `docs/requirements.md`); measures, thresholds and naming are proposals to
calibrate on stored matches. The share image is a later version.

## As built in increment 2 (2026-12-12)

Code: `src/public/report-core.js` (figures, anchors in `ANCHORS`), `report-view.js` (DOM).

- The range switch applies to the whole page and is remembered. Week, Month and Year
  are rolling (last 7 / 30 / 365 days); Season is the season of the newest stored
  match; All is everything stored. The report follows the role chosen in the match list.
- Tutorial (`LOCAL`) matches count in the summary and grid, not in radar or evaluation.
- Firepower and Tempo are ratios of totals (all kills / all rounds, all time / all
  rounds), so short interrupted runs do not outweigh full ones.
- Synergy per match: number of active alliances. (Changed at calibration: alliance
  "layers" turned out to be stack counts, median 50 and up to 427, which drowned the
  count.)
  Build per match: mean of tier (1–6 → 0–1), merge level (0–2 → 0–1) and equipment
  (0–3 → 0–1) over the squad.
- Activity: half from matches per active day (anchors), half from the share of days
  in the range with a match, not counting days before the first stored match.
- Tempo needs 5 timed matches. 死守 / 果断 compares each interruption with the median
  rounds of cleared runs at the same difficulty (from the second draft, adopted).
- Text: two independent drafts, merged per key. The second draft's anchor
  proposal, kept for calibration (both sets are guesses until checked on real data):
  firepower kills/round 10→0, 28→35, 48→70, 75→100; boss 0→0, 1→65, 2.4→100;
  tempo s/round 180→0, 105→50, 45→100; H/Q early = round ≤ 40% of the typical cleared
  run, decisive when ≥ 35% of interruptions are early.
- Type name = epithet (B/D × H/Q/X) + core (S/T × A/R/X); F/V shows in the code and
  description only. Grade from the mean of available axes: S ≥ 75, A ≥ 60, B ≥ 45.
- Highlights, in order, up to three: best strategy (≥ 5 matches), longest win streak,
  hidden bosses, most kills in one match, favourite starting hour.
- Names of strategies, alliances and operators come from the stored season metadata
  (Chinese only); unknown ids show as the id. No icons yet (CSP allows `self` images only).
- Anchors calibrated 2026-12-12 on the user's 100 matches (calibration JSON from the
  report's "Calibration data" section, aggregates only): kills/round median 13.4
  (p10 10.4, p90 19.2); s/round about 60–80 in 极速 and about 200 elsewhere, so Tempo
  leaves 极速 out; boss value median 1; active alliances median 4 (max 7); squad
  quality median 0.30 (p10 0.22, p90 0.36); matches per active day median 5 (max 47).
  Each scale puts that median near its middle. One player only: recheck with more.
- Interruptions all came at round 6 or later (clears take 14–15 rounds, 9 in 极速), so
  the "first third" rule for 死守 / 果断 stands.

## Layout (user's)

```
┌──────────────────────────────┬──────────────────────┐
│ Evaluation (top left)        │ Radar chart (top     │
│ type, grade, short text      │ right), 8 axes       │
├──────────────────────────────┴──────────────────────┤
│ Summary: matches · wins · trophies · play time · …   │
├─────────────────────────────────────────────────────┤
│ Most used: strategies · operators · alliances        │
├─────────────────────────────────────────────────────┤
│ Activity grid (GitHub-style)                         │
│ [Week] [Month] [Season] [Year] [All]                 │
└─────────────────────────────────────────────────────┘
```

Suggestion: the range switch applies to the **whole page** (evaluation, radar, most
used and grid all read the same matches), placed above both rows rather than inside
the grid. To agree with the user.

## Activity grid

- One cell per day, shade = matches played; tooltip: date, matches, wins, trophy change.
- **Week**: 7 days × 24 hours (when you play), since 7 cells say little.
  **Month**: calendar layout. **Season / Year / All**: GitHub-style weeks as columns.
- Days before the first stored match are drawn hatched as "no data", not as zero: only
  matches stored locally from the first binding on can ever appear (Skland returns a
  recent window only).
- **Season** bounds: Skland's season list gives ids and names; start and end dates
  are not read by the reference. Unknown whether `guide/resource` has them; fallback is
  first to last match stored for that season.
- **All**: across seasons. The reference can query only the current season (asking for
  another resets to the current one), so older seasons exist only if stored while
  current.

## Radar: eight axes, 0–100 (chosen by the user 2026-12-12)

The user picked all eight candidates, so the chart is an octagon. Own axes computed
from the matches in range, each on a fixed scale (piecewise linear between documented
anchor values), so a score means the same thing next month:

| Axis | Measure | Fields |
|---|---|---|
| Win 勝率 | Win rate with a prior (add 5 matches at 50%), so 3/3 is not 100 | `completeState` |
| Challenge 挑戰 | Mean difficulty: 入門 0, 標準 1, 險境 2, 絕境 3, 終極 4 | `modeDifficulty` |
| Firepower 火力 | Kills per round | `killCnt`, `passRound` |
| Boss hunter Boss 獵手 | Boss kills per match, hidden boss counts double | `acBossInfo` |
| Tempo 節奏 | Seconds per round, faster = higher | `gameStartTs/EndTs`, `passRound` |
| Synergy 盟約 | Mean of the highest alliance layer and number of active alliances | `bondInfo` |
| Build 陣容 | Mean operator tier and merge level, equipment per operator | `chessSquad` (stored locally only) |
| Activity 活躍 | Matches per active day and longest run of consecutive days | `gameEndTs` |

- Build uses only matches with a stored squad; with fewer than 10 such matches that
  one axis is greyed out while the others still show.
- Activity depends on the range length: in Week view it compares days within the week.

- Minimum sample: below 10 matches in range, draw the radar greyed with "not enough
  data".
- Anchors: first guesses, then calibrated on the user's own stored history (and
  friends' later); a debug view prints each measure's distribution, like
  `closure_garrison`'s `/卫戍 校准`.
- Alternative or second tab: Skland's official six (`career.titleTypeCnt`: 資金管理,
  補救能力, 領袖挑戰, 盟約理解, 人力調度, 裝備活用). Official and free, but per season
  only (no week/month), and they are counts of titles, not a skill score.

## Evaluation: a personality-test style type (traits chosen by the user 2026-12-12)

Five two-way traits from the matches in range give 32 types (like MBTI's letters):

| Trait | Split | Measure |
|---|---|---|
| Solo **S** / Team **T** | more solo or team matches | `modeType` |
| Bold **B** / Steady **D** | ≥ 50% of matches at 絕境 or harder vs not | `modeDifficulty` |
| Focused **F** / Varied **V** | top strategy ≥ 40% of matches vs spread out | `bandId` |
| Stubborn **H** / Decisive **Q** 死守 / 果斷 | share of interrupted matches that ended early | `completeState`, `passRound` |
| Alliance **A** / Roster **R** 盟約流 / 陣容流 | Synergy axis vs Build axis, whichever is higher | `bondInfo`, `chessSquad` |

- **死守 / 果斷 caveat**: Skland marks a match only as success or 模擬中斷; it does
  not say whether the player quit or lost. Proposal: an interruption in the first
  third of the rounds counts as "restarted early" (果斷), a later one as "fought to the
  end" (死守); thresholds to calibrate on stored matches.
- **盟約流 / 陣容流** needs stored squads; without 10 of them the trait shows as
  undecided (letter `X`) and the type falls back to the other four letters.
- **32 types × 4 languages**: too many to write one by one. Proposal: compose the
  name from parts (an adjective per trait pair plus a noun from the strongest radar
  axis, e.g. 「果斷的孤狼盟約師」) and write short sentences per trait (10 traits × 4
  languages), joined into the description. Still no AI cost.
- Under the type: an overall grade (S/A/B/C from the radar mean) and two or three
  generated highlights from rules: best strategy by win rate (≥ 5 matches), longest win
  streak, record kills, first hidden boss, favourite hour.
- Same sample minimum as the radar. Later option: an LLM rewrites the highlights in
  a character's voice (costs per call; needs a server or the user's own key).

## Footnotes (R12)

Small grey text directly under each block, in the page language. Only the sample line
is always visible; everything else sits in a collapsed "how is this calculated?"
section (user, 2026-12-12).

- **Under the radar**, visible: the sample ("based on 42 matches, 12/12–12/31";
  Build: "18 with a stored squad"). Collapsed: one line per axis on what it measures;
  that scales are fixed, so scores compare across weeks and seasons; greyed axes and why.
- **Under the evaluation**, same pattern. Visible: the sample. Collapsed: how the type
  is decided (five traits, each from one measure, with the split used); that 死守 /
  果斷 is inferred from when an interruption happened because Skland does not say
  whether the player quit; undecided traits and why; that this is a fan-made reading
  of the player's own records, not an official rating.

## Summary figures (R13)

Small stat tiles for the selected range: matches, wins and win rate, trophies,
**play time** (sum of `gameEndTs − gameStartTs`; matches with missing or invalid
timestamps are left out and the tile says "n of m matches"), longest win streak, kills.
Placement agreed 2026-12-12: one row between the top blocks (evaluation, radar) and
"Most used".

## Most used

Top strategies (matches, win rate), top alliances (activations, highest layer), top
operators (appearances, win rate; from stored squads only). Sorted by use; win rate
shown only with ≥ 5 matches.

## Increment 3 changes (2026-12-12, from the user's review of the calibrated report)

- Firepower and Boss axes removed (radar is now six axes). Enemy counts per round are
  random, and a cleared match is exactly one where the round-14 boss fell (the hidden
  boss is round 15), so both axes repeated luck or the win rate. Kills stay as a summary
  tile; hidden-boss kills stay as a highlight.
- Skland's history endpoint returns at most the latest 100 matches (the user has played
  more than 100 this season and the archive holds exactly 100), so regular syncs are
  what keeps older matches; the welcome card and the data menu say so.
- Strategies are shown by the character or squad behind them (e.g. 变形者集群, not its
  strategy 变形同构). The metadata field that holds that name is not confirmed yet:
  `strategyName()` tries `STRATEGY_NAME_FIELDS` and falls back to `name`; calibration
  v3 reports the strategy metadata's field names to settle it.
- Alliances (PRTS, squad-pool): 10 core alliances (3 operators to activate) and 16
  additional ones (mostly 2; 投资人 3, 调和 and 独行 1). Layers are stacks that scale an
  alliance's effect and come from cards and strategies; some alliances do not stack. A
  build can be strong on additional alliances alone, so Synergy must not require a core
  alliance. Calibration v3 splits core/additional counts and top layers by result to
  design the new Synergy and Build measures; until then both keep the calibrated
  increment-2 measures.
- Images: operator avatars, strategy and alliance icons from the stored season
  metadata, only from Hypergryph hosts (`imageUrl()`; CSP `img-src` lists
  *.hycdn.cn, *.hypergryph.com, *.skland.com), loaded with no referrer; a failed image is
  removed.
- UI: header with the data menu (left) and language, theme and account (right); binding
  and roles live in the account popover; light and dark themes (dark uses the
  reference's tokens: #141414 / #00ffc4); recent matches as cards (result band, rounds,
  mode, difficulty, strategy, squad with tiers, alliances with layers).

## Calibration v3 findings (2026-12-12)

- Strategy metadata has `initiatorName` / `initiatorIconUrl` (the character, e.g. 阿米娅
  for 众志合一); the report shows those. Image hosts: bbs.hycdn.cn, web.hycdn.cn.
- 52 of the user's 64 clears were 极速 (9 rounds) and nearly every interruption was 终极
  (rounds 6–13), so splitting by result only showed run length: interrupted runs had
  more alliances (core 1, additional 3), higher layers (core median 138) and more merged
  operators. Synergy and Build therefore leave out 极速, as Tempo does.
- 37 of 64 clears ran no core alliance, so Synergy counts core and additional alike:
  per match, the mean of scale(active alliances) and scale(highest layer of any alliance),
  anchors centred on the 终极 medians (4 alliances, layer ~140). Build keeps the squad
  quality formula, re-centred on the 终极 median 0.27. Calibration v4 adds the same
  splits by 极速 / other to recheck these anchors.

## Alliance tiers and strategy names (2026-12-12, user correction)

- Strategies show as the game does, character-strategy: `initiatorName-name`
  (e.g. 阿米娅-众志合一, 变形者集群-变形同构).
- Alliances have tiers. Skland's metadata lacks the rules; they come from the game's
  activity table (`autoChessData`, `effectDescParamDataDict.phaseType` and
  `bondPhaseCountList`, via Kengxxiao/ArknightsGameData, act3autochess V3_1 and V3_1_1)
  and live in `src/public/alliance-tiers.js`: core alliances by distinct operators 3/6;
  精准 坚守 助力 不屈 聚合 奥术 by operators 2/3; 绝技 by elite operators 2/5; 迅捷 灵巧
  by layers (tier 2 at 40), 突袭 50, 奇迹 and 投资人 100, 远见 80/150; 调和 协防干员 独行
  have none. MAA (MaaAssistantArknights) has only map tile data for this mode.
- Layer tiers come from the match record; operator-count tiers from the final squad and
  each operator's alliances in Skland's metadata (`chars[].bonds`). Operators moved into
  an alliance by equipment are not seen, so an activated alliance is always at least
  tier 1. Synergy = mean over non-极速 matches of the summed tiers (`synergyPoints`),
  anchors provisional until calibration v5, which also reports how often the squad count
  explains an activated people-count alliance and the records' field names.

## Calibration v5 (2026-12-12)

- Squad counts explain 96% of activated people-count alliances, so the final squad
  covers the field. Synergy outside 极速: summed tiers median 6 (p25 5, p75 8, max 10);
  anchors 3/6/9/12 → 25/55/85/100. Build outside 极速: quality median 0.29 (p10 0.14,
  p90 0.42); anchors re-centred on 0.29.
- Per alliance (outside 极速): 绝技 never reached tier 2 (40 of 40 at tier 1), 远见 never
  reached its first tier (7 below 80 layers), 奇迹 and 投资人 stayed at tier 1.
- Unused record fields worth a look later: `title` (the game's per-match title, cf.
  `playerTitleDataDict` such as 百花齐放 / 坚实盟约), `events`, `teamComplete`, `coinCost`.
