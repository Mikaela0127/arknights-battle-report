# Play-style evaluation v2

Two independent drafts, merged, then a synthesis review. Built on 2026-12-14
(`playStyle()` in `src/public/report-core.js`). The owner's decisions are under
"Decisions"; the appendix holds the candidate copy, and the shipped copy is the
`style.*` keys in `src/public/strings.js`.

## What changes
- The five-letter code (SBFHX) disappears from the card and the share image.
- Five two-valued axes become six dimensions with 3-4 tiers each.
- Each tier has three near-synonyms, so the same tier does not always read the same.
- Easter eggs: 區 for a very low win rate, a nation title when one core alliance leads by a
  landslide, and up to two stamps under the title.

## Sample gates
N = SINGLE + MULTI matches in the selected range (LOCAL ignored).
- N < 3: onboarding title only.
- 3 <= N < 5: preliminary marker; strategy needs N >= 4.
- 區 needs N >= 8; the alliance landslide needs 6 matches with alliance data.

Interrupted runs reuse today's rule: an opener reset is an interrupted run that ended in the
first third of the typical cleared run of that difficulty; the rest are contested collapses.

## Dimensions
| Dim | Data | Tiers (first match wins) |
|---|---|---|
| D1 Challenge | difficulty shares, FAST excluded; needs 3 graded matches | T1 ABYSS >= 55% · T2 HARD+ABYSS >= 55% · T4 FUNNY >= 50% · T3 otherwise |
| D2 Tenacity | p_int = interrupted / results, p_open = opener resets / interrupted; needs 5 results, and T2-T4 also 3 interrupted runs and a cleared run | T1 p_int < 15% · T4 p_int >= 25% and p_open >= 65% · T2 p_open < 35% · T3 otherwise |
| D3 Tempo | FAST share, radar tempo; undecided without either | T1 FAST >= 45% or tempo >= 70 · T3 tempo < 38 · T2 otherwise |
| D4 Strategy | s1 = top strategy share, s2 = top two, U = distinct; needs 4 matches with a strategy | T1 s1 >= 60% · T2 s1 >= 40%, or s1 >= 35% and s2 >= 75% · T4 s1 < 25% and U >= 5 · T3 otherwise |
| D5 Co-op | solo share | T1 >= 75% · T3 <= 25% · T2 otherwise |
| D6 Doctrine | radar synergy and build | T1 both >= 68 and gap < 15 · T2 synergy - build >= 12 · T3 build - synergy >= 12 · T4 otherwise; with < 3 saved squads: T2 if synergy >= 60, else T4 |

## Title
- Modifier: the most extreme of D1-D4 by a discrete rank. Middle tiers rank 0, next-to-middle 1,
  outer tiers 2, and 3 for ABYSS >= 80%, FUNNY >= 80% or s1 >= 75%. Ties: D1 > D2 > D4 > D3.
- Noun: D5 prefix + D6 noun.
- zh `{modifier}的{prefix}{noun}`, en `{modifier} {prefix} {noun}`, ja `{modifier}{prefix}{noun}`.
  No zh modifier ends in 的; no ja modifier ends in の.
- Every decided dimension still gets one trait line (two phrasings per tier).

Variation: seed = hash(role id, selected range, N, latest match end). Each slot picks
`hash(seed, slot) % 3`. Reloading or opening on another device shows the same title; a new
match or a different range may reword it. The share image uses the same pick.

## Overrides (replace the noun, keep the modifier)
Order: 區 and landslide together, then 區, then landslide, then the standard noun.

**區**
- Fires with 8 or more results (cleared or interrupted) when the radar win score
  (wins + 2.5) / (results + 5) is under 30 (owner's decision).
- The line shows the plain win rate, which is always below the score here.
- One tier only. Both together: `{modifier}的{nation}大區`, where 炎 becomes 炎國.

**Alliance landslide**
- Counts only the 10 core nation alliances activated in a match (an activated core
  alliance is always tier 1 or more).
- Fires with >= 6 matches with alliance data, the top alliance active in >= 45% of them,
  >= 1.8x the runner-up's count, and >= 20 percentage points ahead.

## Stamps (at most two, in this order)
1. `{strategy}一生推`: one strategy in >= 80% of matches (N >= 5).
2. 隱藏Boss獵人: >= 5 hidden bosses, beaten in >= 35% of cleared matches.
3. 「再來億把」永動機: one chain of >= 6 matches with gaps <= 12 min, or >= 3.5 h of play.
4. 凌晨四點的博士: >= 4 matches and >= 35% started 01:00-05:30 in the browser's time zone.

Left for later: 終點線漏怪王 (final-wave losses), 黃金追夢賭徒 (max merges), a mild 區 tier,
and landslide titles for non-core alliances.

## Grade
S/A/B/C stays on the card, unchanged (see Decisions).

## Modes (player request, 2026-12-15)
Solo runs end early far more often, and solo prep has no timer and can be paused, so a
solo player was measured by the team standard: low Win, and Tempo at 0.
- Win and Tempo are scored per mode (solo = `SINGLE`, team = everything else rated),
  then weighted by match count. Win scores any mode with a result; for Tempo a mode
  counts from 3 timed matches, and the modes that count need 5 together.
- Win smoothing splits the 5 pseudo-matches between the modes by match count, so a
  player of one mode gets the old (wins + 2.5) / (n + 5).
- Team keeps the old rules: smoothed rate, and total time over total rounds.
- Solo Win maps the smoothed rate through `ANCHORS.winSolo` (0.5 scores 62).
- Solo Tempo takes the median match's seconds per round, each match capped at 600 s,
  on `ANCHORS.tempoSolo` (330 s scores 55; the cap still scores about 19, never 0).
- D2 Tenacity: both bars rise by 15 points times the solo share of results.
- The other axes read every mode on one scale.
- The report has an Overall / Solo / Team switch (approved 2026-12-15): Solo or Team
  narrows every block and the share image to that mode; Overall is the blend above.
- Solo scales are first guesses; calibration schema 3 uploads split by mode to fix them.

## Decisions (owner, 2026-12-14)
1. Wording: a stable seed plus a "換個說法" button that cycles the synonyms; the share
   image follows the wording on screen.
2. 區 is always on; there is no switch back to a standard title.
3. 區 fires when the radar win score is under 30 (with 8 or more results). This replaces
   the effective-attempt rule above.
4. The grade stays as it was: the mean of every available radar axis, activity included.
5. One landslide noun per nation: 炎國天師, 薩爾貢王酋, 維多利亞騎士, 謝拉格守山人,
   阿戈爾深海獵人, 敘拉古狼主, 卡西米爾騎士, 烏薩斯近衛軍, 伊比利亞審判官, 萊塔尼亞術師.

## Appendix: candidate copy
The final copy pass happens at implementation. Trait lines for zh-Hans, en and ja are still
to be written.

### A1. zh-Hant tiers (modifiers D1-D4, prefixes D5, nouns D6)
#### D1. Challenge Appetite (Modifiers)
- **T1 Abyss Challenger**
  - Modifiers: `直面絕境` / `硬撼終極` / `迎難強攻`
  - Sentences:
    1. `非絕境不打，高壓波次才是你的舒適圈。`
    2. `總往最高難度裡鑽，越危險的戰場越能激發你的算力。`
- **T2 Peril Seeker**
  - Modifiers: `敢闖險境` / `勇探險峰` / `尋求挑戰`
  - Sentences:
    1. `常駐險境以上難度，在風險與勝率之間抓得到漂亮平衡。`
    2. `不滿足於平淡推圖，總想往更棘手的防線推進一步。`
- **T3 Steady Standard**
  - Modifiers: `穩紮穩打` / `步步為營` / `按部就班`
  - Sentences:
    1. `偏好標準難度的紮實對局，不盲目越級，先把每一步走穩。`
    2. `選圖務實不躁進，享受節奏可控、陣容成型的標準戰局。`
- **T4 Cozy Cruiser**
  - Modifiers: `輕鬆寫意` / `佛系養生` / `悠哉巡防`
  - Sentences:
    1. `把衛戍協議當成休閒茶會，保護理智值永遠排第一。`
    2. `主打入門與輕鬆難度，不坐牢、不內耗，開心爽局最重要。`

#### D2. Tenacity & Reset Habit (Modifiers)
- **T1 Ironclad Finisher**
  - Modifiers: `有始有終` / `絕不棄局` / `使命必達`
  - Sentences:
    1. `幾乎不曾中途退出模擬，只要開局就一定打到結算畫面。`
    2. `模擬中斷率極低，無論發牌順逆都會親手替戰局畫下句點。`
- **T2 Bitter-End Defender**
  - Modifiers: `死守到底` / `寸土不讓` / `逆風硬撐`
  - Sentences:
    1. `就算局勢崩盤也鮮少提早重開，總要撐到最後一波才肯罷休。`
    2. `逆風局也絕不輕言放棄，藍門沒爆之前永遠相信奇蹟。`
- **T3 Pragmatic Tactician**
  - Modifiers: `進退有度` / `見機行事` / `收放自如`
  - Sentences:
    1. `願給開局幾波機會，但看穿死局時也能果斷止損重來。`
    2. `該凹則凹、該放則放，不會在毫無希望的殘局裡白耗心力。`
- **T4 Opener Reroller**
  - Modifiers: `果斷重開` / `嚴選開局` / `刷局不倦`
  - Sentences:
    1. `開局發牌不對味就立刻重來，完美主義從第一波就開始篩選。`
    2. `大半中斷都發生在前幾回合，與其將就爛牌，不如秒開下一把。`

#### D3. Combat Tempo (Modifiers)
- **T1 Blitzkrieg**
  - Modifiers: `疾風迅雷` / `快刀斬麻` / `電光石火`
  - Sentences:
    1. `偏愛極速模式與明快操作，買賣部署毫不拖泥帶水。`
    2. `回合決策快如閃電，別人還在看商店，你已經推完下一波。`
- **T2 Measured Rhythm**
  - Modifiers: `從容不迫` / `有條不紊` / `節奏沉穩`
  - Sentences:
    1. `作戰步調不疾不徐，在思考深度與通關效率間拿捏得剛剛好。`
    2. `既不盲目搶快也不過度糾結，維持著最舒服的指揮節拍。`
- **T3 Deep Deliberator**
  - Modifiers: `深思熟慮` / `精算長考` / `慢工細活`
  - Sentences:
    1. `每回合都像在下慢棋，站位、合成與裝備都要算到最細。`
    2. `寧可多花時間反覆推敲陣型，也不願因手快漏掉任何細節。`

#### D4. Strategy Fidelity (Modifiers)
- **T1 Diehard Specialist**
  - Modifiers: `獨鍾一策` / `一招制敵` / `專情如一`
  - Sentences:
    1. `對主力策略情有獨鍾，同一套體系被你打磨到爐火純青。`
    2. `超過六成對局鎖定同一策略，認準一條路就把它貫徹到底。`
- **T2 Signature Main**
  - Modifiers: `熟門熟路` / `招牌在手` / `深諳此道`
  - Sentences:
    1. `手握一兩套拿手王牌策略，關鍵時刻總有最可靠的底牌。`
    2. `以熟悉的主力策略為核心，偶爾換換口味也不影響穩定發揮。`
- **T3 Adaptive Flex**
  - Modifiers: `靈活變陣` / `隨機應變` / `因勢利導`
  - Sentences:
    1. `不拘泥於單一開局套路，懂得依戰況切換不同策略應敵。`
    2. `策略選擇相當均衡，幾種主流打法都能順手拈來。`
- **T4 Omnivorous Sampler**
  - Modifiers: `百策嚐鮮` / `博採眾長` / `花樣百出`
  - Sentences:
    1. `幾乎把各種策略都摸過一輪，永遠在開發新鮮有趣的套路。`
    2. `拒絕重複無聊的公式作業，每把都想試試不一樣的戰術劇本。`

#### D5. Co-op Orientation (Role Prefixes Before Core Noun)
- **T1 Soloist**
  - Prefixes: `獨行` / `孤高` / `單騎`
  - Sentences:
    1. `絕大多數時間獨自作戰，整座棋盤的節奏全由你一人掌控。`
    2. `習慣單人模式的純粹博弈，所有成敗與營運都靠自己扛。`
- **T2 Dual-Mode Rover**
  - Prefixes: `雙修` / `自在` / `遊走`
  - Sentences:
    1. `單人推演與多人協作都能無縫切換，獨處合群兩相宜。`
    2. `有時獨自鑽研套路、有時連線支援隊友，兩種戰場都吃得開。`
- **T3 Sworn Partner**
  - Prefixes: `協同` / `共鬥` / `聯防`
  - Sentences:
    1. `主戰場永遠在多人協作，與隊友互通有無才是最大樂趣。`
    2. `熱衷組隊聯防，擅長在合作防線上扮演最可靠的戰友。`

#### D6. Board Doctrine (Core Nouns)
- **T1 Grand Architect (High Synergy & Build)**
  - Nouns: `全能統帥` / `王牌宗師` / `六邊形棋聖`
  - Sentences:
    1. `盟約層數與幹員裝備雙雙拉滿，營運與戰力幾乎挑不出破綻。`
    2. `既能湊出高階陣營羈絆，又能養出神裝精銳，堪稱教科書級構築。`
- **T2 Covenant Weaver (Synergy-Led)**
  - Nouns: `盟約師` / `羈絆織者` / `陣營策士`
  - Sentences:
    1. `構築重心放在湊齊高層數盟約，善用陣營共鳴碾壓全場。`
    2. `比起單兵神裝，更執著於點亮高階盟約燈號來驅動整支隊伍。`
- **T3 Squad Forgemaster (Build-Led)**
  - Nouns: `鑄陣師` / `精銳教官` / `重裝匠人`
  - Sentences:
    1. `不強求死板羈絆，更擅長靠高星合成與滿配裝備打造超級單兵。`
    2. `信奉硬實力至上，把核心幹員的階級與武裝拉滿就是最好的戰術。`
- **T4 Freelance Improviser (Balanced / Flex)**
  - Nouns: `自由棋手` / `臨場指揮` / `破局遊俠`
  - Sentences:
    1. `不執著於固定公式，發牌給什麼就用什麼拼出能贏的陣容。`
    2. `盟約與單兵品質均衡隨緣，靠臨場湊牌把每一分資源榨乾。`

### A2. zh-Hant onboarding and landslide lines
- **Onboarding (`N < 3`)**
  - Full Titles: `初入協議的新銳博士` / `剛接通終端的見習指揮` / `整裝待發的羅德島棋手`
  - Sentences:
    1. `目前對局樣本還不多，再多打幾場就能解鎖完整的作戰側寫。`
    2. `衛戍終端剛完成初步連線，累積三場以上記錄即可生成專屬風格。`
- **Alliance Landslide (`斷層領先`)**
  - Sentences:
    1. `戰場上滿滿都是{alliance}的旗幟，這份偏愛早已斷層領先其他陣營。`
    2. `無論版本與發牌如何變幻，{alliance}永遠是你最信賴的唯一解答。`

### A3. Core alliance nouns (zh-Hant / zh-Hans / en / ja)
(?) = lore uncertain: 薩爾貢大酋長, 阿戈爾執政官, 烏薩斯近衛軍, 伊比利亞守塔人, 萊塔尼亞選帝侯.

1. **炎 Yan** (Jianghu hero / Tianshi Bureau / swordmaster)
   - `zh-Hant`: `炎國大俠` / `炎國天師` / `炎國劍客`
   - `zh-Hans`: `炎国大侠` / `炎国天师` / `炎国剑客`
   - `en`: `Yan Martial Hero` / `Yan Tianshi Master` / `Yan Swordmaster`
   - `ja`: `炎国の侠客` / `炎国の天師` / `炎国の剣客`

2. **薩爾貢 Sargon** (Gavial's Great Chief event / canon *Lord Ameer* [`王酋`, JP `首長`] / plain desert traveller)
   - `zh-Hant`: `薩爾貢大酋長` / `薩爾貢王酋` / `薩爾貢沙漠行者`
   - `zh-Hans`: `萨尔贡大酋长` / `萨尔贡王酋` / `萨尔贡沙漠行者`
   - `en`: `Sargonian Great Chief` / `Sargonian Lord Ameer` / `Sargonian Desert Strider`
   - `ja`: `サルゴンの大族長` / `サルゴンの首長` / `サルゴンの砂漠行者`

3. **維多利亞 Victoria** (Grand Dukes / iconic Steam Knights / Royal Guard)
   - `zh-Hant`: `維多利亞公爵` / `維多利亞蒸汽騎士` / `維多利亞皇家近衛`
   - `zh-Hans`: `维多利亚公爵` / `维多利亚蒸汽骑士` / `维多利亚皇家近卫`
   - `en`: `Victorian Duke` / `Victorian Steam Knight` / `Victorian Royal Guard`
   - `ja`: `ヴィクトリアの公爵` / `ヴィクトリアの蒸気騎士` / `ヴィクトリアの近衛兵`

4. **謝拉格 Kjerag** (Three-Clan patriarch / mountain warden / mountaineer)
   - `zh-Hant`: `謝拉格家主` / `謝拉格守山人` / `謝拉格登山客`
   - `zh-Hans`: `谢拉格家主` / `谢拉格守山人` / `谢拉格登山客`
   - `en`: `Kjerag Clan Patriarch` / `Kjerag Peak Warden` / `Kjerag Mountaineer`
   - `ja`: `イェラグの当主` / `イェラグの雪山守り` / `イェラグの登山家`

5. **阿戈爾 Aegir** (Iconic Abyssal Hunters / canon Consul / plain deep-sea walker)
   - `zh-Hant`: `阿戈爾深海獵人` / `阿戈爾執政官` / `阿戈爾深海行者`
   - `zh-Hans`: `阿戈尔深海猎人` / `阿戈尔执政官` / `阿戈尔深海行者`
   - `en`: `Aegirian Abyssal Hunter` / `Aegirian Consul` / `Aegirian Deepstrider`
   - `ja`: `エーギルの深海ハンター` / `エーギルの執政官` / `エーギルの深海行者`

6. **敘拉古 Siracusa** (Pop-culture Godfather / Mafia family head / canon Wolf Lord)
   - `zh-Hant`: `敘拉古教父` / `敘拉古家族首領` / `敘拉古狼主`
   - `zh-Hans`: `叙拉古教父` / `叙拉古家族首领` / `叙拉古狼主`
   - `en`: `Siracusan Godfather` / `Siracusan Famiglia Don` / `Siracusan Wolf Lord`
   - `ja`: `シラクーザのドン` / `シラクーザの首領` / `シラクーザの狼主`

7. **卡西米爾 Kazimierz** (Plain Knight / military Campaign Knight / arena Champion Knight)
   - `zh-Hant`: `卡西米爾騎士` / `卡西米爾征戰騎士` / `卡西米爾冠軍騎士`
   - `zh-Hans`: `卡西米尔骑士` / `卡西米尔征战骑士` / `卡西米尔冠军骑士`
   - `en`: `Kazimierzan Knight` / `Kazimierzan Campaign Knight` / `Kazimierzan Champion Knight`
   - `ja`: `カジミエーシュの騎士` / `カジミエーシュの征戦騎士` / `カジミエーシュの王者騎士`

8. **烏薩斯 Ursus** (Iconic Emperor's Blade [`內衛`] / Imperial Guard / plain tough guy)
   - `zh-Hant`: `烏薩斯內衛` / `烏薩斯近衛軍` / `烏薩斯硬漢`
   - `zh-Hans`: `乌萨斯内卫` / `乌萨斯近卫军` / `乌萨斯硬汉`
   - `en`: `Ursus Emperor's Blade` / `Ursus Imperial Guard` / `Ursus Tundra Tough`
   - `ja`: `ウルサスの内衛` / `ウルサスの近衛兵` / `ウルサスの猛者`

9. **伊比利亞 Iberia** (Inquisitor / Eyes of Iberia lighthouse keeper / Golden Age captain)
   - `zh-Hant`: `伊比利亞審判官` / `伊比利亞守塔人` / `伊比利亞黃金艦長`
   - `zh-Hans`: `伊比利亚审判官` / `伊比利亚守塔人` / `伊比利亚黄金舰长`
   - `en`: `Iberian Inquisitor` / `Iberian Lighthouse Keeper` / `Iberian Golden Captain`
   - `ja`: `イベリアの審問官` / `イベリアの灯台守` / `イベリアの黄金艦長`

10. **萊塔尼亞 Leithanien** (Plain Caster / classical Court Maestro / canon *Zwillingstürme* Elector)
    - `zh-Hant`: `萊塔尼亞術師` / `萊塔尼亞宮廷樂師` / `萊塔尼亞選帝侯`
    - `zh-Hans`: `莱塔尼亚术师` / `莱塔尼亚宫廷乐师` / `莱塔尼亚选帝侯`
    - `en`: `Leithanian Caster` / `Leithanian Court Maestro` / `Leithanian Elector`
    - `ja`: `リターニアの術師` / `リターニアの宮廷楽師` / `リターニアの選帝侯`

### A4. 區 titles and lines (one tier)
- zh-Hant: 驚天大區 / 區中之王 / 傳奇大區
  - 勝率 {rate}，區得很有毅力。
  - 勝率 {rate}，羅德島醫療部已為你保留專屬床位。
- zh-Hans: 惊天大区 / 区中之王 / 传奇大区
  - 胜率 {rate}，区得很有毅力。
  - 胜率 {rate}，罗德岛医疗部已为你保留专属床位。
- en (區 is Chinese slang; plain mock-grand titles instead): Certified Throw Master /
  Grandmaster of Defeat / Professional Punching Bag
  - Win rate: {rate}, throwing with truly admirable commitment.
  - Win rate: {rate}. Rhodes Island Medical has reserved your bed.
- ja: 伝説のポンコツ指揮官 / 愛すべき連敗王 / 特級やらかしドクター
  - 勝率 {rate}。ここまで来ると見事な負けっぷり。
  - 勝率 {rate}。ロドス医療部があなた専用のベッドを確保しました。
- With a landslide: zh `{nation}大區` (炎國大區), en `{NationAdj} Throw Master`,
  ja `{nation}のポンコツ指揮官`.

### A5. zh-Hans, en, ja modifiers, prefixes and nouns
#### D1. Challenge Appetite (Modifiers)
- **T1 Abyss Challenger**
  - `zh-Hans`: `直面绝境` / `死磕终极` / `迎难强攻`
  - `en`: `Abyss-Hardened` / `Apex-Chasing` / `Limit-Pushing`
  - `ja`: `絶境を征く` / `極限に挑む` / `死線を越える`
- **T2 Peril Seeker**
  - `zh-Hans`: `敢闯险境` / `勇探险峰` / `寻求挑战`
  - `en`: `Peril-Seeking` / `Hazard-Braving` / `Upward-Climbing`
  - `ja`: `険境を切り拓く` / `高みを目指す` / `難局に踏み込む`
- **T3 Steady Standard**
  - `zh-Hans`: `稳扎稳打` / `步步为营` / `按部就班`
  - `en`: `Steady-Handed` / `Even-Keeled` / `Grounded`
  - `ja`: `堅実に歩む` / `定石を重んじる` / `着実に進める`
- **T4 Cozy Cruiser**
  - `zh-Hans`: `轻松写意` / `佛系养生` / `悠哉巡防`
  - `en`: `Cozy-Paced` / `Sanity-Saving` / `Laid-Back`
  - `ja`: `気ままに巡る` / `理性温存を旨とする` / `悠々と楽しむ`

#### D2. Tenacity & Reset Habit (Modifiers)
- **T1 Ironclad Finisher**
  - `zh-Hans`: `有始有终` / `绝不弃局` / `使命必达`
  - `en`: `See-It-Through` / `Unwavering` / `No-Quit`
  - `ja`: `完遂を貫く` / `撤退を知らぬ` / `最後まで見届ける`
- **T2 Bitter-End Defender**
  - `zh-Hans`: `死守到底` / `寸土不让` / `逆风硬撑`
  - `en`: `Bitter-End` / `Last-Stand` / `Diehard`
  - `ja`: `死守を誓いし` / `一歩も引かぬ` / `逆境に耐え抜く`
- **T3 Pragmatic Tactician**
  - `zh-Hans`: `进退有度` / `见机行事` / `收放自如`
  - `en`: `Clear-Eyed` / `Pragmatic` / `Cut-Loss`
  - `ja`: `進退を見極める` / `引き際を心得た` / `臨機に切り替える`
- **T4 Opener Reroller**
  - `zh-Hans`: `果断重开` / `严选开局` / `凹局不倦`
  - `en`: `Opener-Picky` / `Mulligan-Happy` / `Reset-Savvy`
  - `ja`: `初手を厳選する` / `見切り素早き` / `理想開幕を追う`

#### D3. Combat Tempo (Modifiers)
- **T1 Blitzkrieg**
  - `zh-Hans`: `疾风迅雷` / `快刀斩麻` / `电光石火`
  - `en`: `Blitz-Paced` / `Fast-Rolling` / `Lightning-Quick`
  - `ja`: `電光石火で駆ける` / `疾風のごとき` / `神速で盤面を回す`
- **T2 Measured Rhythm**
  - `zh-Hans`: `从容不迫` / `有条不紊` / `节奏沉稳`
  - `en`: `Measured` / `Composed` / `Smooth-Tempo`
  - `ja`: `泰然と構える` / `緩急自在な` / `落ち着いた采配を振るう`
- **T3 Deep Deliberator**
  - `zh-Hans`: `深思熟虑` / `精算长考` / `慢工细活`
  - `en`: `Deep-Thinking` / `Slow-Cooking` / `Methodical`
  - `ja`: `一手ごとに熟考する` / `盤面を読み尽くす` / `深謀遠慮なる`

#### D4. Strategy Fidelity (Modifiers)
- **T1 Diehard Specialist**
  - `zh-Hans`: `独钟一策` / `一招制敌` / `专情如一`
  - `en`: `One-Trick` / `Single-Minded` / `Laser-Focused`
  - `ja`: `一策を極めし` / `一途に貫く` / `己が型を信じる`
- **T2 Signature Main**
  - `zh-Hans`: `熟门熟路` / `招牌在手` / `深谙此道`
  - `en`: `Comfort-Pick` / `Signature-Play` / `Tried-and-True`
  - `ja`: `十八番を携えし` / `得意戦術を軸とする` / `勝ち筋を熟知した`
- **T3 Adaptive Flex**
  - `zh-Hans`: `灵活变阵` / `随机应变` / `因势利导`
  - `en`: `Adaptive` / `Flex-Pick` / `Ever-Shifting`
  - `ja`: `自在に陣を変える` / `戦況に順応する` / `柔軟に策を練る`
- **T4 Omnivorous Sampler**
  - `zh-Hans`: `百策尝鲜` / `博采众长` / `花样百出`
  - `en`: `All-Sampling` / `Theorycrafting` / `Wide-Ranging`
  - `ja`: `百策を試みし` / `あらゆる戦術を味わう` / `新境地を拓く`

#### D5. Co-op Orientation (Role Prefixes)
- **T1 Soloist**
  - `zh-Hans`: `独行` / `孤高` / `单骑`
  - `en`: `Solo` / `Lone-Wolf` / `Single-Handed`
  - `ja`: `孤高の` / `単騎の` / `独行の`
- **T2 Dual-Mode Rover**
  - `zh-Hans`: `双修` / `自在` / `游走`
  - `en`: `Free-Roaming` / `Dual-Mode` / `All-Court`
  - `ja`: `自在なる` / `縦横無尽の` / `臨機応変の`
- **T3 Sworn Partner**
  - `zh-Hans`: `协同` / `共斗` / `联防`
  - `en`: `Co-op` / `Joint-Ops` / `Wingman`
  - `ja`: `共闘の` / `連帯の` / `協同の`

#### D6. Board Doctrine (Core Nouns)
- **T1 Grand Architect**
  - `zh-Hans`: `全能统帅` / `王牌宗师` / `六边形棋圣`
  - `en`: `Grand Architect` / `Apex Marshal` / `Master Tactician`
  - `ja`: `総帥` / `盤上の宗師` / `王牌戦術家`
- **T2 Covenant Weaver**
  - `zh-Hans`: `盟约师` / `羁绊织者` / `阵营策士`
  - `en`: `Covenant Weaver` / `Synergy Tactician` / `Pactbinder`
  - `ja`: `盟約師` / `絆の紡ぎ手` / `陣営策士`
- **T3 Squad Forgemaster**
  - `zh-Hans`: `铸阵师` / `精锐教官` / `重装匠人`
  - `en`: `Squad Forgemaster` / `Carry Sculptor` / `Vanguard Smith`
  - `ja`: `錬成師` / `精鋭教官` / `重装鍛冶師`
- **T4 Freelance Improviser**
  - `zh-Hans`: `自由棋手` / `临场指挥` / `破局游侠`
  - `en`: `Field Improviser` / `Freestyle Tactician` / `Board Maverick`
  - `ja`: `自由棋士` / `臨場指揮官` / `遊撃の策士`

