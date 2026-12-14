# Play style: the alliance tab

Built on 2026-12-14 from a user submission: the play-style card switches between
總評 (overall) and 盟約 (alliances) instead of mixing both. The owner chose its own
rules plus statistics over only moving the existing alliance text. Rules live in
`allianceStyle()` in `src/public/report-core.js`; copy is the `ally.*` keys in
`src/public/strings.js`.

## What moved
- The nation title (landslide) and its line leave the overall title; the overall noun is
  always 區 or the co-op prefix plus the doctrine noun.
- `how.eval.eggs` no longer describes the nation title; `how.ally.nation` does.
- Doctrine (alliances against lineup) stays on the overall tab: it compares two radar axes.
- Grade, stamps and highlights stay on the overall tab.
- The top-alliance list shows only from 3 matches with alliance data, like the title.

## Sample
Matches with alliance data (`bondInfo` present), tutorial matches excluded. Under 3: an
onboarding title. The nation landslide keeps its own gate (6 matches with alliance data).

## Dimensions
| Dim | Data | Tiers (first match wins) | Rank |
|---|---|---|---|
| Focus (noun) | share of the top alliance among those matches; distinct alliances | bare: alliances active in < 30% · loyal >= 60% · favourite >= 40% · roamer: <= 25% and >= 6 alliances · balanced | bare 2, loyal 2 (3 at >= 80%), favourite 1, roamer 2, balanced 0 |
| Depth (modifier) | radar synergy score; none for bare | deep >= 68 · light < 38 · steady | 2 / 2 / 0 |
| Mix (modifier) | additional share of activations of a known kind; needs 6 | additional >= 50% · core <= 15% · mixed | 2 / 1 / 0 |

- Title: the modifier comes from depth or mix, whichever ranks higher; on a tie the seed
  picks one, so both modifier sets are reachable and the reword button can switch them.
- Nation title: the landslide replaces the noun; with 區 as well, `{nation}大區`.
- Lines: the focus line (the landslide line when a nation leads), then depth, then mix.
- Wording uses the same seed and reword button as the overall tab; the button rewords both.

## Statistics
The three alliances active in the most matches: share of matches, win rate (from 3
results, otherwise —) and the highest tier reached (`allianceTier`, counted as 1 when it
cannot be determined).

## Share image
Follows the tab on screen: title, lines and the heading `ally.shareHeading`. On the
alliance tab the stamps and highlights (overall) are left out; the grade stays.

## Provisional
The thresholds for focus and mix are first guesses, not calibrated against uploads.
Recheck them once the calibration rows carry alliance shares.
