import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
    dayGrid, grade, highlights, longestStreak, mostUsed, nameIndex, radar, readMatch, scale,
    selectRange, shade, summary, traits, weekDays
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

test('traits pick letters and X where undecided', () => {
    const solo = Array.from({ length: 12 }, (_, i) => make(i))
    assert.deepEqual(traits(solo, radar(solo, selectRange(solo, 'all', NOW)).axes), ['S', 'B', 'F', 'X', 'X'])
    const mixed = [
        ...Array.from({ length: 6 }, (_, i) => make(i, { modeType: 'MULTI', modeDifficulty: 'NORMAL', bandId: `band_${i}` })),
        ...Array.from({ length: 4 }, (_, i) => make(10 + i, { completeState: 0, passRound: 2, bandId: `band_x${i}` }))
    ]
    const letters = traits(mixed, radar(mixed, selectRange(mixed, 'all', NOW)).axes)
    assert.equal(letters[0], 'T')
    assert.equal(letters[1], 'D')
    assert.equal(letters[2], 'V')
    assert.equal(letters[3], 'Q') // interrupted at round 2 of a typical 12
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

test('undecided reasons: few interruptions vs no cleared run', async () => {
    const { hqReason } = await import('../public/report-core.js')
    const lost = Array.from({ length: 4 }, (_, i) => make(i, { completeState: 0, passRound: 3 }))
    assert.equal(hqReason(lost), 'noClear')
    assert.equal(hqReason(lost.slice(0, 2)), 'few')
    assert.equal(hqReason([...lost, make(9)]), null)
    const rapid = Array.from({ length: 3 }, (_, i) => make(i, { modeDifficulty: 'FAST' }))
    assert.equal(traits(rapid, radar(rapid, selectRange(rapid, 'all', NOW)).axes)[1], 'X')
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
})
