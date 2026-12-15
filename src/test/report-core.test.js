import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
    dayGrid, grade, highlights, longestStreak, mostUsed, nameIndex, radar, readMatch, scale,
    selectRange, shade, summary, playStyle, pick, seedOf, stamps, dominantNation, weekDays, allianceStyle, NATIONS
} from '../public/report-core.js'

const HOUR = 3_600_000
const NOW = new Date(2026, 11, 12, 20, 0).getTime()

function make(i, raw = {}) {
    const end = NOW - i * 6 * HOUR
    return readMatch({
        uid: '1', id: `m${i}`, seasonId: 's2', endTs: end,
        raw: {
            gameStartTs: Math.floor((end - 20 * 60_000) / 1000), gameEndTs: Math.floor(end / 1000),
            modeType: 'SINGLE', modeDifficulty: 'HARD', completeState: 1, passRound: 12, killCnt: 240,
            acBossInfo: [{ isKilled: 1, isHidden: 0 }], trophyBefore: 100 + i, trophyAfter: 101 + i,
            bandId: 'band_a', bondInfo: [{ bondId: 'b1', activate: 1, layer: 2 }, { bondId: 'b2', activate: 0, layer: 3 }],
            ...raw
        }
    })
}

test('readMatch reads fields and leaves missing ones null', () => {
    const match = make(0)
    assert.equal(match.duration, 1200)
    assert.equal(match.won, true)
    assert.deepEqual(match.bonds, [{ id: 'b1', layer: 2 }])
    assert.deepEqual(match.bosses, { normal: 1, hidden: 0 })
    assert.equal(match.squad, null)
    const bare = readMatch({ uid: '1', id: 'x', endTs: NOW, raw: { completeState: null, passRound: '' } })
    assert.deepEqual([bare.won, bare.rounds, bare.kills, bare.bonds, bare.duration], [null, null, null, null, null])
})

test('scale interpolates between anchors in either direction and clamps', () => {
    assert.equal(scale(4, [[0, 0], [8, 40]]), 20)
    assert.equal(scale(99, [[0, 0], [8, 40]]), 40)
    assert.equal(scale(125, [[150, 0], [100, 40]]), 20)
    assert.equal(scale(10, [[150, 0], [100, 40]]), 40)
})

test('selectRange picks the window, and season means the latest season', () => {
    const matches = [make(0), make(10), make(40, { activityId: 's1' }), make(200)]
    matches[2].seasonId = 's1'
    assert.equal(selectRange(matches, 'week', NOW).matches.length, 2) // 0 and 60 h ago; 240 h is 10 days
    assert.equal(selectRange(matches, 'all', NOW).matches.length, 4)
    const season = selectRange(matches, 'season', NOW)
    assert.equal(season.seasonId, 's2')
    assert.ok(season.matches.every(match => match.seasonId === 's2'))
})

test('radar scores stay within 0–100, need 10 matches, and grey build without squads', () => {
    const matches = Array.from({ length: 12 }, (_, i) => make(i))
    const range = selectRange(matches, 'all', NOW)
    const result = radar(range.matches, range)
    assert.equal(result.enough, true)
    assert.equal(result.axes.build, null)
    for (const axis of Object.values(result.axes).filter(Boolean)) assert.ok(axis.score >= 0 && axis.score <= 100)
    assert.equal(result.axes.challenge.score, 75)
    assert.ok(result.axes.win.score < 100) // prior keeps 12/12 below 100
    assert.equal(radar(matches.slice(0, 3), range).enough, false)
    assert.ok(['S', 'A', 'B', 'C'].includes(grade(result.axes)))
})

test('tutorial matches do not count for radar or traits', () => {
    const matches = Array.from({ length: 12 }, (_, i) => make(i, { modeType: 'LOCAL' }))
    assert.equal(radar(matches, selectRange(matches, 'all', NOW)).sample, 0)
})

const styleOf = matches => playStyle(matches, radar(matches, selectRange(matches, 'all', NOW)).axes)

test('play style tiers each dimension and leaves undecided ones null', () => {
    const solo = Array.from({ length: 12 }, (_, i) => make(i)) // 絕境, one strategy, all cleared
    const style = styleOf(solo)
    assert.equal(style.n, 12)
    assert.deepEqual(style.dims.challenge, { tier: 'peril', rank: 1 })
    assert.deepEqual(style.dims.tenacity, { tier: 'finisher', rank: 2 })
    assert.deepEqual(style.dims.strategy, { tier: 'devoted', rank: 3 })
    assert.equal(style.coop, 'solo')
    assert.equal(style.doctrine, 'improviser') // synergy only, below 60
    assert.equal(style.lead, 'strategy')
    assert.equal(style.qu, false)

    const mixed = [
        ...Array.from({ length: 6 }, (_, i) => make(i, { modeType: 'MULTI', modeDifficulty: 'FUNNY', bandId: `band_${i}` })),
        ...Array.from({ length: 4 }, (_, i) => make(10 + i, { completeState: 0, passRound: 2, bandId: `band_x${i}` }))
    ]
    const other = styleOf(mixed)
    assert.equal(other.coop, 'dual')
    assert.equal(other.dims.challenge.tier, 'cozy')
    assert.equal(other.dims.tenacity.tier, 'reroller') // 4 of 10 interrupted, all at round 2 of 12
    assert.equal(other.dims.strategy.tier, 'sampler')
    assert.equal(other.lead, 'challenge') // rank ties go to the first in LEAD_ORDER

    const fast = Array.from({ length: 3 }, (_, i) => make(i, { modeDifficulty: 'FAST' }))
    assert.equal(styleOf(fast).dims.challenge, null)
    assert.equal(styleOf(fast).dims.tempo.tier, 'blitz')
    assert.equal(styleOf(fast).dims.tenacity, null) // fewer than 5 results
})

test('tenacity needs three interruptions and a cleared run to compare with', () => {
    const lost = Array.from({ length: 6 }, (_, i) => make(i, { completeState: 0, passRound: 3 }))
    assert.equal(styleOf(lost).dims.tenacity, null)
    const held = [...lost.map((match, i) => (i < 3 ? { ...match, rounds: 10 } : match)).slice(0, 3), ...Array.from({ length: 5 }, (_, i) => make(10 + i))]
    assert.equal(styleOf(held).dims.tenacity.tier, 'bitter')
})

test('區 needs 8 results and a win score under 30', () => {
    const lost = Array.from({ length: 8 }, (_, i) => make(i, { completeState: 0, passRound: 3 }))
    assert.equal(styleOf(lost).qu, true)
    assert.equal(styleOf(lost.slice(0, 7)).qu, false)
    assert.equal(styleOf([...lost, make(20), make(21), make(22)]).qu, false) // (3 + 2.5) / 16 = 34
})

test('a nation leads when far ahead of every other alliance', () => {
    const bonds = ids => ({ bondInfo: ids.map(bondId => ({ bondId, activate: 1, layer: 3 })) })
    const games = [
        ...Array.from({ length: 5 }, (_, i) => make(i, bonds(['siracusaShip', 'preciShip']))),
        make(5, bonds(['yanShip'])), make(6, bonds(['iberiaShip']))
    ]
    assert.equal(dominantNation(games), 'siracusa')
    assert.equal(dominantNation(games.slice(0, 5)), null) // fewer than 6 with alliances
    const close = [...games, ...Array.from({ length: 3 }, (_, i) => make(10 + i, bonds(['yanShip'])))]
    assert.equal(dominantNation(close), null) // 5 vs 4
})

test('stamps follow a fixed order and stop at two', () => {
    const hidden = { acBossInfo: [{ isKilled: 1, isHidden: 1 }] }
    const night = i => make(i, { ...hidden, gameEndTs: Math.floor(new Date(2026, 11, 1 + i, 3, 30).getTime() / 1000), gameStartTs: Math.floor(new Date(2026, 11, 1 + i, 3, 0).getTime() / 1000) })
    const games = Array.from({ length: 6 }, (_, i) => night(i))
    assert.deepEqual(stamps(games).map(([key]) => key), ['devotee', 'hunter'])
    const varied = games.map((match, i) => ({ ...match, strategy: `band_${i}` }))
    assert.deepEqual(stamps(varied).map(([key]) => key), ['hunter', 'night'])
    const chained = Array.from({ length: 6 }, (_, i) => ({ ...make(0), id: `c${i}`, strategy: `band_${i}`, start: NOW + i * 30 * 60_000, end: NOW + (i * 30 + 25) * 60_000 }))
    assert.deepEqual(stamps(chained).map(([key]) => key), ['marathon'])
})

test('untimed matches and missing round counts do not skew stamps or tenacity', () => {
    const untimed = Array.from({ length: 6 }, (_, i) => ({ ...make(i), strategy: `band_${i}`, start: null, end: null }))
    assert.deepEqual(stamps(untimed), [])
    // Interrupted runs without a round count still count as interrupted, so this is not a finisher.
    const lost = Array.from({ length: 4 }, (_, i) => make(i, { completeState: 0, passRound: '' }))
    const games = [...lost, ...Array.from({ length: 6 }, (_, i) => make(10 + i))]
    assert.equal(styleOf(games).dims.tenacity, null) // 40% interrupted, none with rounds to time
})

test('pick is stable for a seed and steps with the offset', () => {
    const variants = ['a', 'b', 'c']
    assert.equal(pick(variants, 7, 'mod'), pick(variants, 7, 'mod'))
    const first = variants.indexOf(pick(variants, 7, 'mod'))
    assert.equal(pick(variants, 7, 'mod', 1), variants[(first + 1) % 3])
    assert.equal(seedOf(''), 0x811c9dc5)
    assert.equal(pick([], 1, 'x'), '')
})

test('summary, streak and most used', () => {
    const matches = [make(3), make(2, { completeState: 0 }), make(1), make(0)]
    const sorted = selectRange(matches, 'all', NOW).matches
    const result = summary(sorted)
    assert.deepEqual([result.matches, result.wins, result.streak, result.playCovered], [4, 3, 2, 4])
    assert.equal(result.trophies, 101)
    assert.equal(result.trophyChange, 4)
    assert.equal(longestStreak(sorted), 2)
    const used = mostUsed([make(0, { chessSquad: [{ charId: 'c1', mergeLevel: 1, chessInfo: { chessLevel: 3 }, equips: [1] }] }), make(1)])
    assert.deepEqual(used.strategies[0], { id: 'band_a', n: 2, wins: 2, known: 2 })
    assert.deepEqual(used.alliances[0], { id: 'b1', n: 2, layer: 2 })
    assert.equal(used.operators[0].id, 'c1')
    assert.equal(used.squads, 1)
})

test('highlights come from rules and are capped at three', () => {
    const matches = Array.from({ length: 6 }, (_, i) => make(i, { acBossInfo: [{ isKilled: 1, isHidden: 1 }] }))
    const found = highlights(matches, () => 'Name')
    assert.equal(found.length, 3)
    assert.deepEqual(found[0], ['hl.strategy', { name: 'Name', rate: 1, n: 6 }])
})

test('day grid starts on a Monday, marks days before the first stored match', () => {
    const matches = [make(0), make(4)]
    const range = selectRange(matches, 'month', NOW)
    const days = dayGrid(range.matches, range, NOW - 2 * 86_400_000)
    assert.equal(new Date(days[0].day).getDay(), 1)
    assert.equal(days.at(-1).key, '2026-12-12')
    assert.ok(days.filter(day => day.noData).length > 0)
    assert.equal(days.at(-1).n, 1)
    assert.ok(days.every(day => 'seconds' in day && 'timed' in day))
    const week = weekDays(range.matches, range)
    assert.equal(week.length, 7)
    assert.equal(week.at(-1).key, '2026-12-12')
    assert.equal(week.reduce((sum, day) => sum + day.n, 0), 2)
    assert.equal(week.at(-1).seconds, 1200)
    assert.equal(week.at(-1).timed, 1)
    assert.equal(shade(0, 5), 0)
    assert.equal(shade(5, 5), 4)
})

test('nameIndex reads arrays or objects, newer metadata wins', () => {
    const names = nameIndex([
        { fetchedAt: 2, data: { strategies: [{ strategyId: 'band_a', name: 'New' }], bonds: { b1: { name: 'Bond' } } } },
        { fetchedAt: 1, data: { strategies: [{ strategyId: 'band_a', name: 'Old' }], chars: [{ charId: 'c1', name: 'Op' }] } }
    ])
    assert.equal(names.strategies.get('band_a'), 'New')
    assert.equal(names.alliances.get('b1'), 'Bond')
    assert.equal(names.operators.get('c1'), 'Op')
})

test('tempo needs 5 timed matches, activity ignores days before the first stored match', () => {
    const few = [make(0), make(1), make(2)]
    assert.equal(radar(few, selectRange(few, 'all', NOW)).axes.tempo, null)
    const daily = Array.from({ length: 7 }, (_, i) => make(i * 4)) // one match a day for a week
    const month = selectRange(daily, 'month', NOW)
    const withoutFirst = radar(daily, month).axes.activity.score
    const withFirst = radar(daily, { ...month, firstStored: daily.at(-1).end }).axes.activity.score
    assert.ok(withFirst > withoutFirst)
})

test('calibration holds only aggregates, no ids or times', async () => {
    const { calibration } = await import('../public/report-core.js')
    const matches = Array.from({ length: 12 }, (_, i) => make(i, i % 3 ? {} : { completeState: 0, passRound: 4 }))
    const data = calibration(matches)
    assert.equal(data.matches, 12)
    assert.equal(data.results.interrupted, 4)
    assert.equal(data.killsPerRound.n, 12)
    assert.equal(data.roundsCleared.HARD.median, 12)
    const text = JSON.stringify(data)
    // Alliance ids (game metadata) may appear in tier counts; match ids, strategy ids, uids and times may not.
    for (const leak of ['m0', 'band_a', '"uid"', String(NOW).slice(0, 8)]) assert.ok(!text.includes(leak), leak)
})

test('image urls: only https subdomains of Hypergryph hosts on the default port', async () => {
    const { imageUrl } = await import('../public/report-core.js')
    assert.equal(imageUrl('https://bbs.hycdn.cn/a.png'), 'https://bbs.hycdn.cn/a.png')
    for (const bad of ['http://bbs.hycdn.cn/a.png', 'https://hycdn.cn/a.png', 'https://bbs.hycdn.cn:8443/a.png',
        'https://evilhycdn.cn/a.png', 'https://hycdn.cn.evil.com/a.png', 'javascript:alert(1)', '', null]) assert.equal(imageUrl(bad), '', String(bad))
})

test('synergy leaves out Rapid and counts additional-only builds; strategies show their character', async () => {
    const { strategyName, nameIndex } = await import('../public/report-core.js')
    const abyss = Array.from({ length: 6 }, (_, i) => make(i, { modeDifficulty: 'ABYSS', bondInfo: [{ bondId: 'small_a', activate: 1, layer: 140 }, { bondId: 'small_b', activate: 1, layer: 0 }, { bondId: 'small_c', activate: 1, layer: 0 }, { bondId: 'small_d', activate: 1, layer: 0 }] }))
    const rapid = Array.from({ length: 6 }, (_, i) => make(i + 10, { modeDifficulty: 'FAST', bondInfo: [] }))
    const both = [...abyss, ...rapid]
    const axes = radar(both, selectRange(both, 'all', NOW)).axes
    assert.equal(axes.synergy.value, 4)
    assert.equal(axes.synergy.value, 4) // four tier-1 alliances (no metadata: tier 1 each)
    assert.equal(radar(rapid, selectRange(rapid, 'all', NOW)).axes.synergy, null)
    assert.equal(strategyName({ name: '众志合一', initiatorName: '阿米娅' }), '阿米娅-众志合一')
    assert.equal(strategyName({ name: '众志合一' }), '众志合一')
    const names = nameIndex([{ data: { strategies: [{ strategyId: 'band_amiya', name: '众志合一', initiatorName: '阿米娅', iconUrl: 'https://bbs.hycdn.cn/s.png', initiatorIconUrl: 'https://web.hycdn.cn/a.png' }] } }])
    assert.equal(names.strategies.get('band_amiya'), '阿米娅-众志合一')
    assert.equal(names.icons.strategies.get('band_amiya'), 'https://web.hycdn.cn/a.png')
})

test('alliance tiers: by layers, by distinct operators, at least tier 1 when activated', async () => {
    const { allianceTier, synergyPoints } = await import('../public/report-core.js')
    const charBonds = new Map([['c1', ['yanShip']], ['c2', ['yanShip']], ['c3', ['yanShip', 'preciShip']], ['c4', ['yanShip']], ['c5', ['yanShip']], ['c6', ['yanShip']], ['c7', ['preciShip']]])
    const squad = ids => ids.map(id => ({ id, tier: 3, merge: 0, equips: 0 }))
    const six = { squad: squad(['c1', 'c2', 'c3', 'c4', 'c5', 'c6']) }
    assert.equal(allianceTier(six, { id: 'yanShip', layer: 0 }, charBonds), 2)
    assert.equal(allianceTier({ squad: squad(['c1', 'c2', 'c3']) }, { id: 'yanShip', layer: 0 }, charBonds), 1)
    assert.equal(allianceTier({ squad: squad(['c1']) }, { id: 'yanShip', layer: 0 }, charBonds), 1) // equipment can make up the rest
    assert.equal(allianceTier({ squad: null }, { id: 'yanShip', layer: 0 }, charBonds), null)
    assert.equal(allianceTier({}, { id: 'swiftShip', layer: 39 }, charBonds), 1)
    assert.equal(allianceTier({}, { id: 'swiftShip', layer: 40 }, charBonds), 2)
    assert.equal(allianceTier({}, { id: 'investShip', layer: 100 }, charBonds), 2)
    assert.equal(allianceTier({}, { id: 'visiShip', layer: 79 }, charBonds), 0)
    assert.equal(allianceTier({}, { id: 'maniShip', layer: 0 }, charBonds), 1)
    // 6 炎 (tier 2) + 精准 with 2 members (tier 1) + 远见 below its first tier (counts 1)
    assert.equal(synergyPoints({ ...six, squad: [...six.squad, ...squad(['c7'])], bonds: [{ id: 'yanShip', layer: 0 }, { id: 'preciShip', layer: 0 }, { id: 'visiShip', layer: 10 }] }, charBonds), 4)
    // 绝技 counts half: tier 1 (two elite operators) adds 0.5.
    assert.equal(synergyPoints({ squad: squad(['c1']), bonds: [{ id: 'yanShip', layer: 0 }, { id: 'suntShip', layer: 0 }] }, charBonds), 1.5)
})

test('allianceStyle: core alliances only, focus, depth, top alliances and gates', () => {
    const withBonds = (i, ids, extra = {}) => make(i, { bondInfo: ids.map(bondId => ({ bondId, activate: 1, layer: 1 })), ...extra })
    const kind = new Map([['yanShip', 1], ['siracusaShip', 1], ['extraA', 2], ['suntShip', 2]])
    const axes = { win: { score: 60 } }
    // Two matches: too few.
    assert.equal(allianceStyle([withBonds(0, ['yanShip']), withBonds(1, ['yanShip'])], axes, { allianceKind: kind }).focus, null)
    // yan in 4 of 6 and siracusa in all six (6 of 10 appearances); additional ones and
    // 绝技 never count towards focus.
    const loyal = Array.from({ length: 6 }, (_, i) => withBonds(i, i >= 4 ? ['siracusaShip', 'suntShip', 'extraA'] : ['yanShip', 'siracusaShip', 'suntShip', 'extraA'], i === 0 ? { completeState: 0 } : {}))
    const style = allianceStyle(loyal, axes, { allianceKind: kind })
    assert.deepEqual([style.focus.tier, style.focus.rank], ['loyal', 3])
    assert.equal(style.favourite.id, 'siracusaShip')
    assert.deepEqual(style.top.map(entry => [entry.id, entry.n, entry.wins, entry.known]), [['siracusaShip', 6, 5, 6], ['yanShip', 4, 3, 4]])
    // A one-match lead is no loyalty: two close alliances alone make a pair.
    const near = Array.from({ length: 6 }, (_, i) => withBonds(i, i === 5 ? ['siracusaShip'] : ['yanShip', 'siracusaShip']))
    assert.equal(allianceStyle(near, axes, { allianceKind: kind }).focus.tier, 'duo')
    assert.equal(style.depth, null) // no squads: tiers unknown
    assert.deepEqual(style.leads, [])
    // The additional list leaves out 绝技 and alliances of unknown kind.
    assert.deepEqual(style.topExtra.map(entry => [entry.id, entry.n]), [['extraA', 6]])
    assert.equal(style.coreCount, 2)
    assert.deepEqual(allianceStyle(loyal.slice(0, 3).map((match, i) => withBonds(i, ['yanShip', 'mystery'])), axes, { allianceKind: kind }).focus.rank, 3)
    // Only 绝技 and additional alliances active: bare, whatever the kind map says.
    const sideOnly = Array.from({ length: 5 }, (_, i) => withBonds(i, ['suntShip', 'extraA']))
    assert.equal(allianceStyle(sideOnly, axes, { allianceKind: kind }).focus.tier, 'bare')
    assert.equal(allianceStyle(sideOnly, axes, { allianceKind: kind }).favourite, null)
    assert.equal(allianceStyle(sideOnly, axes, { allianceKind: kind }).top.length, 0)
    // Nations count as core even without metadata.
    assert.equal(allianceStyle(loyal, axes).focus.tier, 'loyal')

    // Depth: share of matches outside 极速 where a core alliance reached tier 2 (six operators).
    const charBonds = new Map(['c1', 'c2', 'c3', 'c4', 'c5', 'c6'].map(id => [id, ['yanShip']]))
    const squadOf = size => ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'].slice(0, size).map(charId => ({ charId, mergeLevel: 0, chessInfo: { chessLevel: 1 }, equips: [] }))
    const deep = Array.from({ length: 5 }, (_, i) => withBonds(i, ['yanShip'], { chessSquad: squadOf(i < 4 ? 6 : 3) })) // 4 of 5 = 80%
    assert.deepEqual(allianceStyle(deep, axes, { charBonds }).depth, { tier: 'deep', rank: 2 })
    assert.deepEqual(allianceStyle(deep, axes, { charBonds }).leads, ['depth'])
    const steady = Array.from({ length: 5 }, (_, i) => withBonds(i, ['yanShip'], { chessSquad: squadOf(i < 2 ? 6 : 3) })) // 40%
    assert.equal(allianceStyle(steady, axes, { charBonds }).depth.tier, 'steady')
    const light = Array.from({ length: 5 }, (_, i) => withBonds(i, ['yanShip'], { chessSquad: squadOf(i < 1 ? 6 : 3) })) // 20%
    assert.equal(allianceStyle(light, axes, { charBonds }).depth.tier, 'light')
    // 极速 matches do not count for depth: two left is too few.
    const fast = light.map((match, i) => (i < 3 ? { ...match, difficulty: 'FAST' } : match))
    assert.equal(allianceStyle(fast, axes, { charBonds }).depth, null)
    // Almost no core alliance activated: bare, no favourite, no depth.
    const bare = Array.from({ length: 5 }, (_, i) => withBonds(i, i === 0 ? ['yanShip'] : [], { chessSquad: squadOf(6) }))
    assert.equal(allianceStyle(bare, axes, { charBonds }).focus.tier, 'bare')
    assert.equal(allianceStyle(bare, axes, { charBonds }).depth, null)
    // Focus works on shares of core-alliance appearances. Counts per alliance -> matches.
    const nations = Object.keys(NATIONS)
    const spread = counts => counts.flatMap((count, a) => Array.from({ length: count }, () => nations[a]))
        .map((id, i) => withBonds(i, [id]))
    const focusOf = counts => allianceStyle(spread(counts), axes).focus.tier
    assert.equal(focusOf([2, 2, 2, 2, 2, 2, 2, 2, 2, 2]), 'roamer') // even over ten
    assert.equal(focusOf([1, 1, 1, 1, 1, 1, 1, 1]), 'roamer') // eight, effective number 8
    assert.equal(focusOf([1, 1, 1, 1, 1, 1, 1]), 'balanced') // seven are too few for roamer
    assert.equal(focusOf([2, 2, 2, 2, 2]), 'balanced') // 20% each
    assert.equal(focusOf([3, 2, 2, 2, 2]), 'balanced') // a one-match lead decides nothing
    assert.equal(focusOf([6, 4, 4, 4, 4]), 'favourite') // 27%, 3.4x the mean of the rest
    assert.equal(focusOf([6, 4, 4, 4, 4, 4, 4, 4, 2, 2]), 'favourite') // 16%, 1.7x the mean of the rest
    assert.equal(focusOf([3, 3, 2, 2, 2, 2, 2, 2, 2, 1]), 'roamer') // 14%, no clear lead
    assert.equal(focusOf([3, 3, 3, 3, 2]), 'balanced') // 21%, tied with the next
    assert.equal(focusOf([5, 5]), 'duo') // two tied leaders ahead of the rest
    assert.equal(focusOf([6, 5, 3, 3, 3, 3]), 'duo') // close pair, 1.7x the third
    assert.equal(focusOf([15, 14, 8, 8, 8, 8, 8, 8]), 'duo')
    assert.equal(focusOf([10, 8, 7, 3, 3, 3]), 'favourite') // the second is too close to the third for a pair
    assert.equal(focusOf([4, 4, 4]), 'balanced')
    assert.equal(focusOf([6, 4]), 'loyal') // 60%, 1.5x the next
    assert.equal(focusOf([3, 2]), 'balanced') // a one-match lead is no loyalty, and 2 of 3 is no pair
    assert.equal(focusOf([22, 20, 19, 8, 8, 8, 8, 7]), 'favourite') // exactly 1.1x the next
    assert.equal(focusOf([3, 3, 2, 2, 2, 2, 2, 2]), 'roamer') // eight, effective number 7.7
    // Matches without a core alliance still count in the base: 2 of 10 matches is no loyalty.
    const sparse = [...spread([4, 2]), ...Array.from({ length: 14 }, (_, i) => withBonds(20 + i, ['suntShip']))]
    assert.equal(allianceStyle(sparse, axes).focus.tier, 'favourite') // 20% of matches, 2x the next
    // Top three close but ahead of a scattered field: the first is still named.
    const close = [...spread([15, 13, 12, 12, 12, 12, 12]), ...Array.from({ length: 12 }, (_, i) => withBonds(200 + i, ['suntShip']))]
    assert.equal(allianceStyle(close, axes).focus.tier, 'favourite')
    assert.equal(allianceStyle(close, axes).favourite.id, nations[0])
    // Without metadata, non-nation alliances other than 绝技 fill the additional column.
    assert.deepEqual(allianceStyle(loyal, axes).topExtra.map(entry => entry.id), ['extraA'])
    assert.equal(focusOf([8, 6, 6, 6, 6, 4]), 'favourite') // 22%, 1.33x the next
    assert.equal(focusOf([14, 13, 12, 12, 12, 12, 12]), 'balanced') // no pair, one match ahead
    // Tutorial matches and matches without alliance data do not count.
    const local = [...loyal.slice(0, 2), withBonds(9, ['yanShip'], { modeType: 'LOCAL' }), make(10, { bondInfo: null })]
    assert.equal(allianceStyle(local, axes).n, 2)
})

test('solo tempo: median match, each capped, on its own scale, so pauses never reach 0', () => {
    const slow = i => make(i, { passRound: 10, gameStartTs: Math.floor((NOW - i * 6 * HOUR) / 1000) - 10 * 900 })
    const paused = make(99, { passRound: 10, gameStartTs: Math.floor((NOW - 99 * 6 * HOUR) / 1000) - 5 * HOUR / 1000 })
    const solo = [...Array.from({ length: 6 }, (_, i) => slow(i)), paused]
    const tempo = radar(solo, selectRange(solo, 'all', NOW)).axes.tempo
    assert.equal(tempo.solo, 600) // 900 s a round, capped
    assert.ok(tempo.score > 15)
    // The same matches played as team keep the timed scale: 900 s a round scores 0 there.
    const team = solo.map(match => ({ ...match, mode: 'MULTI' }))
    assert.equal(radar(team, selectRange(team, 'all', NOW)).axes.tempo.score, 0)
})

test('win and tempo blend solo and team by match count', () => {
    const half = (mode, offset) => Array.from({ length: 8 }, (_, i) => ({ ...make(offset + i, { completeState: i % 2 }), mode }))
    const solo = half('SINGLE', 0)
    const team = half('MULTI', 20)
    const score = list => radar(list, selectRange(list, 'all', NOW)).axes.win.score
    assert.ok(score(solo) > score(team)) // the same 50% clear rate counts for more alone
    assert.equal(score(team), 50)
    const both = [...solo, ...team]
    assert.ok(Math.abs(score(both) - (score(solo) + score(team)) / 2) < 1e-9)
    assert.equal(radar(both, selectRange(both, 'all', NOW)).axes.win.value, 0.5)
})

test('tenacity allows more interrupted runs when playing alone', () => {
    const runs = mode => Array.from({ length: 12 }, (_, i) => ({ ...make(i, i % 4 ? {} : { completeState: 0, passRound: 9 }), mode }))
    const tier = list => playStyle(list, radar(list, selectRange(list, 'all', NOW)).axes).dims.tenacity?.tier
    assert.equal(tier(runs('SINGLE')), 'finisher') // 25% interrupted, under the solo bar of 30%
    assert.notEqual(tier(runs('MULTI')), 'finisher')
})

test('win smoothing is shared between modes, so adding perfect solo runs never lowers it', () => {
    const runs = (mode, n, offset) => Array.from({ length: n }, (_, i) => ({ ...make(offset + i), mode }))
    const score = list => radar(list, selectRange(list, 'all', NOW)).axes.win.score
    const team = runs('MULTI', 10, 0)
    assert.ok(Math.abs(score(team) - 100 * 12.5 / 15) < 1e-9) // one mode: the old (wins + 2.5) / (n + 5)
    assert.ok(score([...runs('MULTI', 5, 0), ...runs('SINGLE', 5, 10)]) > score(team))
})
