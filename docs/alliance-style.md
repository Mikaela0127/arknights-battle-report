# Play style: the alliance tab

Built on 2026-12-14 from a user submission: the play-style card switches between
總評 (overall) and 盟約 (alliances) instead of mixing both. The owner chose its own
rules plus statistics over only moving the existing alliance text. Rules live in
`allianceStyle()` in `src/public/report-core.js`; copy is the `ally.*` keys in
`src/public/strings.js`.

Revised the same day (owner): the tab counts only the ten core (nation) alliances.
Additional alliances and 绝技 (`suntShip`) are side effects of the board rather than a
choice of camp, so the core/additional mix dimension is gone.

## What moved
- The nation title (landslide) and its line leave the overall title; the overall noun is
  always 區 or the co-op prefix plus the doctrine noun.
- `how.eval.eggs` no longer describes the nation title; `how.ally.nation` does.
- Doctrine (alliances against lineup) stays on the overall tab: it compares two radar axes.
- Grade, stamps and highlights stay on the overall tab.
- The top-alliance list shows only from 3 matches with alliance data, like the title.

## Sample
Matches with alliance data (`bondInfo` present), tutorial matches excluded. Under 3: an
onboarding title. A core alliance is `bondType` 1 in the season metadata or one of
`NATIONS`. The nation landslide keeps its own gate (6 matches with alliance data).

## Dimensions
| Dim | Data | Tiers (first match wins) | Rank |
|---|---|---|---|
| Focus (noun) | share of the top core alliance among those matches; distinct core alliances | bare: a core alliance active in < 30% · loyal >= 60% · favourite >= 40% · roamer: <= 25% and >= 6 alliances · balanced | bare 2, loyal 2 (3 at >= 80%), favourite 1, roamer 2, balanced 0 |
| Depth (modifier) | share of matches where a core alliance reached tier 2 (six operators); outside 极速, only matches whose final squad shows every core tier, at least 3; none for bare | deep >= 40% · light < 5% · steady | 2 / 2 / 0 |

- Title: the depth modifier, or the noun alone when depth is not rated.
- Nation title: the landslide replaces the noun; with 區 as well, `{nation}大區`.
- Lines: the focus line (the landslide line when a nation leads), then depth.
- Wording uses the same seed and reword button as the overall tab; the button rewords both.

## Statistics
The three core alliances active in the most matches: share of matches, win rate (from 3
results, otherwise —) and the highest tier reached (`allianceTier`, counted as 1 when it
cannot be determined).

## Share image
Follows the tab on screen: title, lines and the heading `ally.shareHeading`. On the
alliance tab the stamps and highlights (overall) are left out; the grade stays.

## Provisional
The thresholds for focus and depth are first guesses, not calibrated against uploads.
Recheck them once the calibration rows carry alliance shares.

## 绝技 elsewhere
The radar's synergy score counts 绝技 at half weight (`SYNERGY_WEIGHT`): two upgraded
operators of any kind activate it, so nearly every match has it. Calibration uploads moved
to schema 2 with that change; the server accepts 1 and 2, and `calibration-anchors.js`
takes synergy only from schema 2. Meanwhile `ANCHORS.synergy` moved down 0.5, the least
every match with 绝技 lost; new uploads recalibrate it.
