import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
    BOOTSTRAP_TOPIC, byNewest, careerFigures, collectRogue, fielded, flag, idOf, imageUrl, itemNames, itemPicture, itemPictures, mergeRun, newerTopicInfo, num,
    operatorPicture,
    parseTopics, pictureOf, plainText, readRun, richText, rogueFields, runTopicHint, runsFromResponse, toStoredRun, topicInfoFrom, topicOrder,
    topicStats, tsMs, validTopicId
} from '../public/rogue/core.js'

// Shaped like the community notes on /api/v1/game/arknights/rogue (unverified on a live account).
const op = (id, name, extra = {}) => ({ id, name, rarity: 5, profession: 'SNIPER', type: 'NORMAL', upgradePhase: 0, evolvePhase: 2, level: 60, isCandle: false, ...extra })
const record = (id, extra = {}) => ({
    id, mode: 'NORMAL', modeGrade: 12, success: true, score: '820', startTs: '1765500000', endTs: '1765503600',
    endingText: '终末', lastStage: 'ro4_b_5', seed: 'abc', isCollect: false,
    band: { id: 'rogue_4_band_3', name: '突击战术分队' },
    tagList: [{ id: 'tag1', name: '标签', icon: '', description: '' }], totemList: [], gainRelicList: ['rogue_4_relic_1'],
    initChars: [op('char_1', '甲')], troopChars: [op('char_1', '甲'), op('char_2', '乙', { evolvePhase: 1 })], lastChars: [op('char_2', '乙')],
    cntCrossedZone: 6, cntArrivedNode: 30, cntBattleNormal: 12, cntBattleElite: 3, cntBattleBoss: 2, cntGainRelicItem: 9, cntRecruitUpgrade: 4,
    ...extra
})
const answer = (records, favourRecords = [], extra = {}) => ({
    topics: [
        { id: 'rogue_3', name: '萨米', pic: 'https://web.hycdn.cn/a.png', isSelected: false },
        { id: 'rogue_4', name: '萨卡兹', pic: '', isSelected: true },
        { id: 'bad id', name: 'x' }, { id: 'rogue_4', name: 'dup' }
    ],
    gameUserInfo: { name: 'Doc', level: 120 },
    itemInfo: { rogue_4_relic_1: { name: '某收藏品', description: '', usage: '' }, nameless: {} },
    career: { clearInfo: { difficulty: 15, grade: 3, endings: [{ id: 'e1', name: '结局一' }, 'e2'] }, game: 40, node: '900', invest: 12, color: { x: 1 }, flagged: true },
    history: { medal: { count: 1, current: 1 }, mode: 'NORMAL', records, favourRecords, chars: [] },
    ...extra
})

test('small readers: ids, numbers, flags and times', () => {
    assert.equal(idOf(' a1 '), 'a1')
    assert.equal(idOf(7), '7')
    assert.equal(idOf(-1), null)
    assert.equal(idOf(''), null)
    assert.equal(num('12'), 12)
    assert.equal(num(''), null)
    assert.equal(num('x'), null)
    assert.equal(flag(1), true)
    assert.equal(flag('false'), false)
    assert.equal(flag(null), null)
    assert.equal(tsMs('1765500000'), 1765500000000)
    assert.equal(tsMs(1765500000123), 1765500000123)
    assert.equal(tsMs('0'), null)
    assert.equal(validTopicId('rogue_6'), true)
    assert.equal(validTopicId('rogue 6'), false)
})

test('theme list: valid ids only, no duplicates, selected flag kept', () => {
    assert.deepEqual(parseTopics(answer([])).map(topic => [topic.id, topic.name, topic.selected]),
        [['rogue_3', '萨米', false], ['rogue_4', '萨卡兹', true]])
    assert.deepEqual(parseTopics({}), [])
})

test('a run is stored with normalised keys and its raw record', () => {
    const run = toStoredRun('123', 'rogue_4', record('r1'), 1000, true)
    assert.deepEqual({ ...run, raw: undefined }, {
        uid: '123', topicId: 'rogue_4', id: 'r1', endTs: 1765503600000, favoured: true, firstSeenAt: 1000, lastSeenAt: 1000, raw: undefined
    })
    assert.equal(toStoredRun('abc', 'rogue_4', record('r1'), 1), null)
    assert.equal(toStoredRun('1', 'bad id', record('r1'), 1), null)
    assert.equal(toStoredRun('1', 'rogue_4', { id: '' }, 1), null)
    assert.equal(toStoredRun('1', 'rogue_4', record('r1', { endTs: null }), 1).endTs, 1765500000000)
})

test('merging keeps fields the newer copy lacks, and follows its star', () => {
    const old = toStoredRun('1', 'rogue_4', record('r1'), 1000, true)
    const fresh = toStoredRun('1', 'rogue_4', { id: 'r1', score: 900, troopChars: [], newField: 1 }, 2000, false)
    const merged = mergeRun(old, fresh)
    assert.equal(merged.raw.score, 900)
    assert.equal(merged.raw.troopChars.length, 2) // [] does not erase
    assert.equal(merged.raw.newField, 1)
    assert.equal(merged.favoured, false)
    assert.equal(merged.firstSeenAt, 1000)
    assert.equal(merged.lastSeenAt, 2000)
    assert.equal(merged.endTs, 1765503600000)
    // An older copy arriving later (an import) does not overwrite newer values.
    assert.equal(mergeRun(fresh, old).raw.score, 900)
    assert.equal(mergeRun(undefined, fresh), fresh)
})

test('runs from an answer: records and starred runs, once each, other themes skipped', () => {
    const data = answer(
        [record('r1'), record('r2'), record('r3', { band: { id: 'rogue_3_band_1', name: '' } }), { id: '' }, null],
        [record('r2'), record('old', { endTs: '1700000000' })])
    const { runs, mismatched, invalid } = runsFromResponse('1', 'rogue_4', data, 5)
    assert.deepEqual(runs.map(run => [run.id, run.favoured]), [['r1', false], ['r2', true], ['old', true]])
    assert.equal(mismatched, 1)
    assert.equal(invalid, 2)
    assert.deepEqual(runsFromResponse('1', 'rogue_4', {}, 5), { runs: [], mismatched: 0, invalid: 0 })
})

test('theme hint comes from the run’s own ids', () => {
    assert.equal(runTopicHint(record('x')), 'rogue_4')
    assert.equal(runTopicHint({ band: { id: 'squad' }, gainRelicList: [{ id: 'rogue_2_relic_1' }] }), 'rogue_2')
    assert.equal(runTopicHint({ band: { id: 'squad' } }), null)
})

test('theme info keeps career, history without runs, item names and response keys', () => {
    const info = topicInfoFrom('1', 'rogue_4', answer([record('r1')], [record('r1')]), 9)
    assert.equal(info.topic.name, '萨卡兹')
    assert.equal(info.selected, 'rogue_4')
    assert.equal(info.history.records, undefined)
    assert.equal(info.history.favourRecords, undefined)
    assert.equal(info.history.mode, 'NORMAL')
    assert.equal(info.career.game, 40)
    assert.deepEqual(info.responseKeys, ['career', 'gameUserInfo', 'history', 'itemInfo', 'topics'])
    assert.deepEqual(info.topics.map(topic => topic.id), ['rogue_3', 'rogue_4'])
    const empty = topicInfoFrom('1', 'rogue_9', null, 1)
    assert.equal(empty.career, null)
    assert.deepEqual(empty.responseKeys, [])
    assert.equal(newerTopicInfo(info, { ...info, fetchedAt: 10 }).fetchedAt, 10)
    assert.equal(newerTopicInfo({ ...info, fetchedAt: 10 }, info).fetchedAt, 10)
})

test('reading a run: display fields, unknown stays null', () => {
    const run = readRun(toStoredRun('1', 'rogue_4', record('r1'), 1, false))
    assert.equal(run.success, true)
    assert.equal(run.grade, 12)
    assert.equal(run.score, 820)
    assert.equal(run.seconds, 3600)
    assert.deepEqual(run.band, { id: 'rogue_4_band_3', name: '突击战术分队', image: '' })
    assert.deepEqual(run.troop.map(item => [item.id, item.elite]), [['char_1', 2], ['char_2', 1]])
    assert.deepEqual(run.relicIds, ['rogue_4_relic_1'])
    assert.equal(run.counts.boss, 2)
    const bare = readRun({ uid: '1', topicId: 'rogue_4', id: 'b', endTs: null, raw: { id: 'b', success: 'maybe', initChars: [null, { name: '丙' }] } })
    assert.equal(bare.success, null)
    assert.equal(bare.score, null)
    assert.equal(bare.seconds, null)
    assert.equal(bare.troop, null)
    assert.deepEqual(fielded(bare).map(item => item.id), ['丙'])
    assert.equal(bare.counts.relics, null)
    assert.equal(bare.band, null)
})

// Shaped like a real endingText seen on a live account (2026-12-14), values replaced.
const SUMMARY = JSON.stringify([
    { type: 'text', content: '您', color: '#FFFFFF73' },
    { type: 'text', content: ' Dr.Test ', color: '#BCF4CA', fontSize: 500 },
    { type: 'text', content: '使用', color: '#FFFFFF73' },
    { type: 'text', content: ' 指挥分队 ', color: '#BCF4CA', fontSize: 500 },
    { type: 'text', content: '历时', color: '#FFFFFF73' },
    { type: 'text', content: ' 00时03分37秒 ', color: '#BCF4CA', fontSize: 500 }
])

test('rich text: Skland pieces become text runs, highlighted ones marked', () => {
    const parts = richText(SUMMARY)
    assert.deepEqual(parts.map(part => part.strong), [false, true, false, true, false, true])
    assert.equal(parts[1].text, ' Dr.Test ')
    assert.equal(plainText(parts), '您 Dr.Test 使用 指挥分队 历时 00时03分37秒')
    assert.equal(readRun(toStoredRun('1', 'rogue_4', record('r', { endingText: SUMMARY }), 1)).summary.length, 6)
    // Plain text, text that only looks like JSON, odd pieces and non-strings.
    assert.deepEqual(richText('终末'), [{ text: '终末', strong: false }])
    assert.deepEqual(richText('[not json'), [{ text: '[not json', strong: false }])
    assert.deepEqual(richText(JSON.stringify([null, 3, { content: 7 }, { content: '' }, { content: 'a', color: '#ffffffff' }, { content: '  ' }, { content: 'b' }])),
        [{ text: 'a', strong: false }, { text: ' ', strong: false }, { text: 'b', strong: false }])
    assert.deepEqual(richText(JSON.stringify([{ content: '<b>x</b>', color: '#BCF4CA' }])), [{ text: '<b>x</b>', strong: true }])
    assert.deepEqual(richText(''), [])
    assert.deepEqual(richText(null), [])
    assert.deepEqual(richText({ content: 'x' }), [])
})

test('newest first, runs without time last', () => {
    const runs = [{ id: 'a', end: 1 }, { id: 'b', end: null }, { id: 'c', end: 5 }]
    assert.deepEqual([...runs].sort(byNewest).map(run => run.id), ['c', 'a', 'b'])
})

test('theme figures: rate over known results, best clear, difficulties, squads, operators, averages', () => {
    const stored = [
        record('1', { modeGrade: 15, success: 1 }),
        record('2', { modeGrade: 18, success: false, endingText: '', score: 100 }),
        record('3', { modeGrade: 10, success: true, endingText: '另一结局', band: { id: 'rogue_4_band_1', name: '指挥分队' } }),
        record('4', { success: null, troopChars: undefined, initChars: undefined, startTs: '', cntArrivedNode: null })
    ].map(raw => readRun(toStoredRun('1', 'rogue_4', raw, 1)))
    const stats = topicStats(stored)
    assert.equal(stats.runs, 4)
    assert.equal(stats.known, 3)
    assert.equal(stats.wins, 2)
    assert.equal(stats.rate, 2 / 3)
    assert.equal(stats.bestGrade, 15) // 18 was not cleared
    assert.equal(stats.bestScore, 820)
    // Highest difficulty first; each with its runs, wins and runs of known result.
    assert.deepEqual(stats.grades, [
        { grade: 18, n: 1, wins: 0, known: 1 }, { grade: 15, n: 1, wins: 1, known: 1 },
        { grade: 12, n: 1, wins: 0, known: 0 }, { grade: 10, n: 1, wins: 1, known: 1 }
    ])
    assert.deepEqual(stats.squads.map(squad => [squad.name, squad.n, squad.wins, squad.known]), [['突击战术分队', 3, 1, 2], ['指挥分队', 1, 1, 1]])
    assert.deepEqual(stats.operators.map(item => [item.id, item.n]), [['char_1', 3], ['char_2', 3]])
    assert.equal(stats.opSample, 3)
    assert.deepEqual(stats.averages.nodes, { value: 30, n: 3 })
    assert.deepEqual(stats.averages.seconds, { value: 3600, n: 3 })
    assert.equal(stats.averages.score.value, (820 * 3 + 100) / 4)
    const empty = topicStats([])
    assert.equal(empty.rate, null)
    assert.equal(empty.bestGrade, null)
    assert.equal(empty.averages.score.value, null)
})

test('an operator listed twice in a troop counts once for the run', () => {
    const stats = topicStats([readRun(toStoredRun('1', 'rogue_4', record('1', { troopChars: [op('c', 'C'), op('c', 'C')] }), 1))])
    assert.deepEqual(stats.operators.map(item => item.n), [1])
})

test('career figures: clear info and top-level numbers only', () => {
    const career = careerFigures(answer([]).career)
    assert.equal(career.difficulty, 15)
    assert.equal(career.grade, 3)
    assert.deepEqual(career.endings, ['结局一', 'e2'])
    assert.deepEqual(career.numbers, [{ key: 'game', value: 40 }, { key: 'node', value: 900 }, { key: 'invest', value: 12 }])
    assert.equal(careerFigures(null), null)
    assert.deepEqual(careerFigures({}).endings, [])
})

test('item names skip entries without a name', () => {
    assert.deepEqual([...itemNames(answer([]).itemInfo)], [['rogue_4_relic_1', '某收藏品']])
    assert.equal(itemNames(null).size, 0)
})

test('theme order: the latest list first, then themes known only from runs', () => {
    const infos = [topicInfoFrom('1', 'rogue_4', answer([]), 2), topicInfoFrom('1', 'rogue_3', { topics: [{ id: 'rogue_3', name: '旧名' }] }, 1)]
    const order = topicOrder(infos, [{ topicId: 'rogue_9' }, { topicId: 'bad id' }])
    assert.deepEqual(order.map(({ id, name }) => ({ id, name })), [{ id: 'rogue_3', name: '萨米' }, { id: 'rogue_4', name: '萨卡兹' }, { id: 'rogue_9', name: 'rogue_9' }])
    assert.deepEqual(topicOrder([], []), [])
})

test('field names only, never values', () => {
    const stored = [toStoredRun('1', 'rogue_4', record('r1'), 1)]
    const fields = rogueFields(stored, [topicInfoFrom('1', 'rogue_4', answer([]), 1), topicInfoFrom('1', 'rogue_3', answer([]), 1)])
    assert.ok(fields.run.includes('cntBattleBoss'))
    assert.ok(fields.operator.includes('evolvePhase'))
    assert.deepEqual(fields.clearInfo, ['difficulty', 'endings', 'grade'])
    assert.deepEqual(fields.selected, ['other', 'requested'])
    assert.ok(!JSON.stringify(fields).includes('萨卡兹'))
})

function fakeClient(answers, calls = []) {
    return {
        calls,
        async userId() { calls.push('userId'); return '777' },
        async rogue(uid, userId, topicId) {
            calls.push(topicId)
            const result = answers[topicId]
            if (result instanceof Error) throw result
            if (!result) throw Object.assign(new Error('server'), { kind: 'server' })
            return result
        }
    }
}
const noPause = async () => {}

test('collect: first theme, then every other listed theme, one at a time', async () => {
    const client = fakeClient({ rogue_4: answer([]), rogue_3: answer([]) })
    const pauses = []
    const result = await collectRogue(client, '1', { firstTopic: 'rogue_4', pause: async ms => pauses.push(ms) })
    assert.deepEqual(client.calls, ['userId', 'rogue_4', 'rogue_3'])
    assert.deepEqual(result.results.map(item => item.topicId), ['rogue_4', 'rogue_3'])
    assert.deepEqual(result.failed, [])
    assert.equal(pauses.length, 1)
})

test('collect: a theme with a server error is skipped; a lost Cred stops it all', async () => {
    const server = Object.assign(new Error('x'), { kind: 'server' })
    const partial = await collectRogue(fakeClient({ rogue_4: answer([]), rogue_3: server }), '1', { firstTopic: 'rogue_4', pause: noPause })
    assert.deepEqual(partial.failed, ['rogue_3'])
    const rejected = Object.assign(new Error('x'), { kind: 'rejected' })
    await assert.rejects(collectRogue(fakeClient({ rogue_4: answer([]), rogue_3: rejected }), '1', { firstTopic: 'rogue_4', pause: noPause }), /x/)
})

test('collect: a stored first theme that fails falls back to the bootstrap theme once', async () => {
    const calls = []
    const result = await collectRogue(fakeClient({ [BOOTSTRAP_TOPIC]: { topics: [{ id: BOOTSTRAP_TOPIC }, { id: 'rogue_gone' }, { id: 'rogue_2' }] }, rogue_2: {} }, calls), '1',
        { firstTopic: 'rogue_gone', pause: noPause })
    assert.deepEqual(calls, ['userId', 'rogue_gone', BOOTSTRAP_TOPIC, 'rogue_2'])
    assert.deepEqual(result.failed, ['rogue_gone'])
    assert.equal(result.results.length, 2)
})

test('collect: stops quietly when the account is unbound meanwhile', async () => {
    let bound = true
    const client = fakeClient({ rogue_4: answer([]), rogue_3: answer([]) })
    const result = await collectRogue(client, '1', { firstTopic: 'rogue_4', stillCurrent: () => bound, pause: async () => { bound = false } })
    assert.equal(result, null)
    assert.deepEqual(client.calls, ['userId', 'rogue_4'])
})

test('pictures: only https on Hypergryph hosts, from the first image field present', () => {
    assert.equal(imageUrl('https://web.hycdn.cn/a/b.png'), 'https://web.hycdn.cn/a/b.png')
    assert.equal(imageUrl('https://bbs.hycdn.cn/x.png?v=1'), 'https://bbs.hycdn.cn/x.png?v=1')
    for (const bad of ['http://web.hycdn.cn/a.png', 'https://web.hycdn.cn:8443/a.png', 'https://evil.com/hycdn.cn.png',
        'https://hycdn.cn.evil.com/a.png', 'https://u:p@web.hycdn.cn/a.png', 'javascript:alert(1)', 'data:image/png;base64,AA', '', null, 5]) {
        assert.equal(imageUrl(bad), '', String(bad))
    }
    assert.equal(pictureOf({ pic: 'https://evil.com/a.png', iconUrl: 'https://web.hycdn.cn/i.png' }), 'https://web.hycdn.cn/i.png')
    assert.equal(pictureOf({ avatarUrl: 'https://web.hycdn.cn/a.png', pic: 'https://web.hycdn.cn/p.png' }), 'https://web.hycdn.cn/a.png')
    assert.equal(pictureOf({ name: 'x' }), '')
    assert.equal(pictureOf(null), '')
})

test('pictures reach themes, squads, operators and collectibles', () => {
    const art = 'https://web.hycdn.cn/rogue/4.png'
    const topics = parseTopics({ topics: [{ id: 'rogue_4', name: '萨卡兹', pic: art }, { id: 'rogue_3', name: '萨米', pic: 'http://web.hycdn.cn/3.png' }] })
    assert.deepEqual(topics.map(topic => topic.pic), [art, ''])
    const info = topicInfoFrom('1', 'rogue_4', { topics: [{ id: 'rogue_4', name: '萨卡兹', pic: art }] }, 1)
    assert.equal(topicOrder([info], [])[0].pic, art)
    // A picture stored before the host check is checked again when shown.
    assert.equal(topicOrder([{ ...info, topics: [{ id: 'rogue_4', name: '萨卡兹', pic: 'https://evil.com/a.png' }], topic: { id: 'rogue_4', name: '萨卡兹', pic: '' } }], [])[0].pic, '')
    const face = 'https://web.hycdn.cn/char_1.png'
    const run = readRun(toStoredRun('1', 'rogue_4', record('r1', {
        band: { id: 'rogue_4_band_3', name: '突击战术分队', pic: 'https://web.hycdn.cn/band.png' },
        troopChars: [op('char_1', '甲', { avatarUrl: face }), op('char_2', '乙', { avatarUrl: 'https://evil.com/b.png' }), op('x/../y', '丙')]
    }), 1, false))
    assert.equal(run.band.image, 'https://web.hycdn.cn/band.png')
    // Skland's own picture first; else the CDN avatar by char id; nothing for an odd id.
    assert.deepEqual(run.troop.map(item => item.image), [face, 'https://web.hycdn.cn/arknights/game/assets/char/avatar/char_2.png', ''])
    const stats = topicStats([run])
    assert.equal(stats.operators.find(item => item.id === 'char_1').image, face)
    assert.equal(stats.squads[0].image, 'https://web.hycdn.cn/band.png')
    const pictures = itemPictures({ a: { name: 'A', iconUrl: 'https://web.hycdn.cn/a.png' }, b: { name: 'B' }, c: { pic: 'ftp://web.hycdn.cn/c.png' } })
    assert.deepEqual([...pictures], [['a', 'https://web.hycdn.cn/a.png']])
    assert.equal(itemPictures(null).size, 0)
})

test('CDN pictures are built only from plain asset ids', () => {
    assert.equal(operatorPicture('char_002_amiya'), 'https://web.hycdn.cn/arknights/game/assets/char/avatar/char_002_amiya.png')
    assert.equal(itemPicture('rogue_4_relic_a01'), 'https://web.hycdn.cn/arknights/game/assets/roguelike_item/rogue_4_relic_a01.png')
    for (const id of ['', null, undefined, 123, true, ['char_002_amiya'], { id: 'char_1' }, 'char_', 'rogue_',
        'char_../x', 'char_A', 'Char_1', 'rogue_4_relic?x', 'token_1', 'rogue_4_relic_a01#', 'char_1\n']) {
        assert.equal(operatorPicture(id), '', String(id))
        assert.equal(itemPicture(id), '', String(id))
    }
    assert.equal(itemPicture('char_002_amiya'), '')
    assert.equal(operatorPicture('rogue_4_relic_a01'), '')
})
