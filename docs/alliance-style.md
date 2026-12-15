# Play style: the alliance tab

Built on 2026-12-14 from a user submission: the play-style card switches between
總評 (overall) and 盟約 (alliances) instead of mixing both. The owner chose its own
rules plus statistics over only moving the existing alliance text. Rules live in
`allianceStyle()` in `src/public/report-core.js`; copy is the `ally.*` keys in
`src/public/strings.js`.

Revised the same day (owner): the tab counts only the ten core (nation) alliances.
Additional alliances and 绝技 (`suntShip`) are side effects of the board rather than a
choice of camp, so the core/additional mix dimension is gone.

Revised again the same day (owner): ten core alliances split the matches, so a player
who rotates many looks unfocused even when one stands out. Focus now works on shares of
core-alliance appearances and accepts a clear lead over the runner-up; roamer needs a
near-even spread. Depth thresholds rose, since core alliances come into their own at
tier 2 and most players aim for it. The top list gained an additional-alliance column,
and the balanced and roamer lines name the leading alliances.

Revised on 2026-12-15 (owner): a player whose top three were 15/13/12% of 100 matches
came out balanced, because the favourite rule compared the top alliance only with the
runner-up. Favourite now compares it with the mean of the other core alliances; two
close leaders ahead of the rest become a pair (duo) named together; loyal, favourite
and duo titles name their alliances. Leads need two matches' margin, so one match
never decides. All comparisons run on whole match counts, so exact ratios are not lost
to rounding.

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
| Focus (noun) | p = each core alliance's share of core-alliance appearances (a match can have several; an even spread is about 10% each; the base is never below the match count, so coreless matches dilute); distinct core alliances; effective number 1 / sum(p^2) | bare: a core alliance active in < 30% of matches · loyal: top p >= 40%, >= 1.2x and 2 matches ahead of the runner-up · duo: second >= 0.8x first, second >= 10%, >= 1.3x and 2 matches ahead of the third, >= 1.5x the mean of the other eight (unplayed count as 0) · favourite: top p >= 12%, >= 1.5x the mean of the other nine, >= 1.1x and 2 matches ahead of the runner-up · roamer: >= 8 alliances and effective number >= 7 · balanced | bare 2, loyal 2 (3 at >= 60%), duo 1, favourite 1, roamer 2, balanced 0 |
| Depth (modifier) | share of matches where a core alliance reached tier 2 (six operators); outside 极速, only matches whose final squad shows every core tier, at least 3; none for bare | deep >= 70% · light < 30% · steady | 2 / 2 / 0 |

- Title: the depth modifier, or the noun alone when depth is not rated.
- Nation title: loyal and favourite use the leading nation's title as the noun (炎國天師),
  a pair joins both (`ally.noun.pair`, 炎國天師兼敘拉古狼主); a core alliance that is not a
  nation keeps the generic noun with its name (owner, 2026-12-15). The landslide still
  replaces the noun and the focus line; with 區 as well, `{nation}大區`.
- Lines: the focus line (the landslide line when a nation leads), then depth. Every focus
  line may name the top core alliance (`{alliance}`, `{share}` of matches), the runner-up
  (`{second}`, `{secondShare}`) and the number played (`{count}`); balanced and duo name
  two, roamer the top one. Loyal and favourite nouns name the top alliance, duo nouns both.
- Wording uses the same seed and reword button as the overall tab; the button rewords both.

## Statistics
Two columns, side by side and stacked when narrow: the three core alliances and the three
additional alliances active in the most matches (`top`, `topExtra`), each with share of
matches, win rate (from 3 results, otherwise —) and the highest tier reached
(`allianceTier`, counted as 1 when it cannot be determined). 绝技 stays out of the
additional column, and so does any alliance whose kind the metadata does not give.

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
