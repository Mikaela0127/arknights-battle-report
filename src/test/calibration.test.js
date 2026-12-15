import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
    CONSENT_KEY, CONSENT_VERSION, CalibrationFailure, agree, calibrationPayload, createCalibrationApi, decline,
    needsConsent, newSecret, proportions, quartiles, ratedCount, readConsent, shouldUpload, significant, writeConsent
} from '../public/calibration.js'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const NOW = new Date(2026, 11, 12, 20, 0).getTime()
const UID = '987654321'
const NICK = 'Doctor#4242'
const TEAMMATE_UID = '123456789'
const TEAMMATE = 'Teammate#7777'

/** A stored record as archive-core keeps it, with identifying fields the payload must never carry. */
function stored(i, raw = {}) {
    const end = NOW - i * 6 * HOUR
    return {
        uid: UID, id: `match-id-${i}-zq`, seasonId: 'season-xy', versionId: 'V3_1', endTs: end,
        firstSeenAt: end + 1000, lastSeenAt: end + 2000,
        raw: {
            battleId: `battle-${i}-zq`, uid: UID, nickName: NICK,
            gameStartTs: Math.floor((end - 20 * 60_000) / 1000), gameEndTs: Math.floor(end / 1000),
            modeType: 'SINGLE', modeDifficulty: 'HARD', completeState: 1, passRound: 12, killCnt: 240,
            acBossInfo: [{ isKilled: 1, isHidden: 0 }], trophyBefore: 100 + i, trophyAfter: 101 + i,
            bandId: 'band_secret_strategy', activityId: 'season-xy',
            bondInfo: [{ bondId: 'yanShip', activate: 1, layer: 3 }, { bondId: 'swiftShip', activate: 1, layer: 4 }],
            chessSquad: [
                { charId: 'char_secret_op', chessInfo: { chessLevel: 3 }, mergeLevel: 1, equips: [{}] },
                { charId: 'char_other_op', chessInfo: { chessLevel: 2 }, mergeLevel: 0, equips: [] },
                { charId: 'char_third_op', chessInfo: { chessLevel: 4 }, mergeLevel: 2, equips: [{}, {}] }
            ],
            teammates: [{ uid: TEAMMATE_UID, nickName: TEAMMATE, killCnt: 999 }],
            ...raw
        }
    }
}
const many = (n, raw = {}) => Array.from({ length: n }, (_, i) => stored(i, typeof raw === 'function' ? raw(i) : raw))
const resources = [{ seasonId: 'season-xy', versionId: 'V3_1', fetchedAt: 1, data: {
    strategies: [{ strategyId: 'band_secret_strategy', name: 'Secret Strategy Name', initiatorName: 'Secret Initiator' }],
    bonds: [{ bondId: 'yanShip', name: 'Secret Alliance', bondType: 1 }],
    chars: [{ charId: 'char_secret_op', name: 'Secret Operator', bonds: ['yanShip'] }]
} }]

const TOP_KEYS = ['difficulties', 'matchTier', 'modes', 'perActiveDay', 'results', 'resultsByMode', 'schema', 'stats']
const STAT_KEYS = new Set(['killsPerRound', 'secondsPerRound', 'activeAlliances', 'topLayer', 'squadQuality', 'squadSize',
    'synergy', 'roundsInterrupted', 'secondsPerRoundByDifficulty', 'killsPerRoundByDifficulty', 'roundsCleared', 'secondsPerRoundByMode'])
const BY_DIFFICULTY = ['secondsPerRoundByDifficulty', 'killsPerRoundByDifficulty', 'roundsCleared']
const DIFFICULTY_KEYS = new Set(['FUNNY', 'NORMAL', 'HARD', 'ABYSS', 'FAST', 'OTHER'])

const sum = object => Object.values(object).reduce((total, value) => total + value, 0)
const isQ = q => q && Object.keys(q).sort().join() === 'p25,p50,p75' && q.p25 <= q.p50 && q.p50 <= q.p75 &&
    Object.values(q).every(value => Number.isFinite(value) && value >= 0)

function assertSpec(payload) {
    assert.deepEqual(Object.keys(payload).sort(), TOP_KEYS)
    assert.equal(payload.schema, 3)
    assert.ok(['10-24', '25-49', '50-99', '100+'].includes(payload.matchTier))
    assert.ok(['1', '2-3', '4-7', '8+'].includes(payload.perActiveDay))
    const modes = Object.keys(payload.modes)
    assert.ok(modes.length >= 1)
    for (const key of modes) assert.ok(['SINGLE', 'MULTI', 'OTHER'].includes(key), key)
    for (const key of Object.keys(payload.difficulties)) assert.ok(DIFFICULTY_KEYS.has(key), key)
    assert.deepEqual(Object.keys(payload.results).sort(), ['cleared', 'interrupted', 'unknown'])
    for (const group of [payload.modes, payload.difficulties, payload.results]) {
        for (const value of Object.values(group)) {
            assert.ok(value >= 0 && value <= 1)
            assert.equal(Math.round(value * 100) / 100, value)
        }
        assert.ok(Math.abs(sum(group) - 1) <= 0.02, JSON.stringify(group))
    }
    for (const [key, value] of Object.entries(payload.stats)) {
        assert.ok(STAT_KEYS.has(key), key)
        if (key === 'secondsPerRoundByMode') {
            const keys = Object.keys(value)
            assert.ok(keys.length >= 1 && keys.every(mode => ['SINGLE', 'MULTI'].includes(mode)), keys.join())
            for (const mode of keys) assert.ok(isQ(value[mode]), `${key}.${mode}`)
        } else if (BY_DIFFICULTY.includes(key)) {
            const keys = Object.keys(value)
            assert.ok(keys.length >= 1 && keys.length <= 5)
            for (const difficulty of keys) {
                assert.ok(DIFFICULTY_KEYS.has(difficulty), difficulty)
                assert.ok(isQ(value[difficulty]), `${key}.${difficulty}`)
            }
        } else assert.ok(isQ(value), key)
    }
}

test('null under 10 rated matches; tutorial matches do not count', () => {
    assert.equal(calibrationPayload(many(9), resources), null)
    assert.equal(calibrationPayload([...many(9), ...many(5, { modeType: 'LOCAL' })], resources), null)
    assert.equal(calibrationPayload([], []), null)
    assert.equal(calibrationPayload(null), null)
    assert.ok(calibrationPayload(many(10), resources))
    assert.equal(ratedCount([...many(9), stored(20, { modeType: 'LOCAL' })]), 9)
})

test('the payload has exactly the spec keys and valid values', () => {
    const records = many(40, i => ({
        modeType: ['SINGLE', 'MULTI'][i % 2],
        modeDifficulty: ['FUNNY', 'NORMAL', 'HARD', 'ABYSS', 'FAST'][i % 5],
        completeState: i % 7 === 0 ? undefined : i % 3 ? 1 : 0,
        passRound: i % 3 ? 14 : 5 + (i % 4),
        killCnt: 150 + i * 3
    }))
    const payload = calibrationPayload(records, resources)
    assertSpec(payload)
    assert.equal(payload.matchTier, '25-49')
    assert.deepEqual(payload.modes, { MULTI: 0.5, SINGLE: 0.5 })
    assert.equal(payload.difficulties.FAST, 0.2)
    assert.ok(payload.stats.roundsCleared.HARD)
    assert.ok(payload.stats.roundsInterrupted)
    assert.ok(payload.stats.synergy)
    assert.ok(payload.stats.squadQuality.p50 <= 1)
    assert.deepEqual(Object.keys(payload.resultsByMode).sort(), ['MULTI', 'SINGLE'])
    assert.deepEqual(Object.keys(payload.stats.secondsPerRoundByMode).sort(), ['MULTI', 'SINGLE'])
    assert.ok(new TextEncoder().encode(JSON.stringify({ secret: 'a'.repeat(64), payload })).length < 4096)
})

test('no uid, nickname, ids, times, names or teammate data leak into the payload', () => {
    const payload = calibrationPayload(many(30), resources)
    const text = JSON.stringify(payload)
    for (const forbidden of [UID, NICK, TEAMMATE_UID, TEAMMATE, 'match-id', 'battle-', 'zq', 'season', 'V3_1', 'band_',
        'Secret', 'char_', 'yanShip', 'swiftShip', 'uid', 'nick', 'Ts', 'trophy', String(NOW), String(Math.floor(NOW / 1000)), '999']) {
        assert.ok(!text.includes(forbidden), forbidden)
    }
})

test('proportions sum to 1 even when each third rounds down', () => {
    assert.deepEqual(proportions({ a: 1, b: 1, c: 1 }), { a: 0.34, b: 0.33, c: 0.33 })
    const sixths = proportions({ a: 1, b: 1, c: 1, d: 1, e: 1, f: 1 })
    assert.ok(Math.abs(sum(sixths) - 1) < 1e-9)
    assert.deepEqual(proportions({ a: 3, b: 0 }), { a: 1, b: 0 })
    const records = many(30, i => ({ modeDifficulty: ['FUNNY', 'NORMAL', 'HARD'][i % 3], completeState: [1, 0, undefined][i % 3] }))
    const payload = calibrationPayload(records, resources)
    assert.ok(Math.abs(sum(payload.difficulties) - 1) <= 0.02)
    assert.ok(Math.abs(sum(payload.results) - 1) <= 0.02)
})

test('modes other than SINGLE and MULTI become OTHER', () => {
    const records = many(24, i => ({ modeType: ['SINGLE', 'MULTI', 'A1', 'bad-mode'][i % 4] }))
    const payload = calibrationPayload(records, resources)
    assert.deepEqual(payload.modes, { MULTI: 0.25, OTHER: 0.5, SINGLE: 0.25 })
    assertSpec(payload)
})

test('strata with fewer than 3 values are omitted', () => {
    // Twelve cleared HARD runs, two interrupted ABYSS runs: no interrupted or ABYSS figures.
    const records = [
        ...many(12),
        stored(30, { modeDifficulty: 'ABYSS', completeState: 0, passRound: 4 }),
        stored(31, { modeDifficulty: 'ABYSS', completeState: 0, passRound: 6 })
    ]
    const payload = calibrationPayload(records, resources)
    assertSpec(payload)
    assert.ok(!('roundsInterrupted' in payload.stats))
    assert.ok(!('ABYSS' in payload.stats.secondsPerRoundByDifficulty))
    assert.ok(!('ABYSS' in payload.stats.roundsCleared))
    assert.ok(payload.stats.secondsPerRoundByDifficulty.HARD)
    // No squads at all: no squad keys.
    const bare = calibrationPayload(many(12, { chessSquad: undefined }), resources)
    assert.ok(!('squadSize' in bare.stats) && !('squadQuality' in bare.stats))
})

test('a stratum with values beyond the hard bounds is left out, not trimmed', () => {
    const records = many(12, i => ({ bondInfo: [{ bondId: 'visiShip', activate: 1, layer: i < 2 ? 250 : 3 }] }))
    const payload = calibrationPayload(records, resources)
    assert.ok(!('topLayer' in payload.stats))
    assert.ok(payload.stats.activeAlliances)
    assertSpec(payload)
})

test('quantiles are coarsened to 2 significant digits', () => {
    assert.equal(significant(1234), 1200)
    assert.equal(significant(0.012345), 0.012)
    assert.equal(significant(99.5), 100)
    assert.equal(significant(0), 0)
    assert.deepEqual(quartiles([101, 205, 333, 478, 499], 500), { p25: 210, p50: 330, p75: 480 })
    assert.equal(quartiles([1, 2], 500), null)
    assert.equal(quartiles([1, 2, 501], 500), null)
    assert.equal(quartiles([1, 2, Number.NaN], 500), null)
    // Seconds per round: 1200 s over 12 rounds = 100 exactly; 1234 s over 12 rounds coarsens.
    const payload = calibrationPayload(many(12, { gameStartTs: undefined }), resources)
    assert.ok(!('secondsPerRound' in payload.stats))
    const timed = calibrationPayload(many(12, i => ({ killCnt: 241 + i })), resources)
    for (const value of Object.values(timed.stats.killsPerRound)) assert.equal(Number(value.toPrecision(2)), value)
})

test('matches per active day and the match tier are buckets', () => {
    // 12 matches six hours apart from 20:00: four on each of three local days.
    assert.equal(calibrationPayload(many(12), resources).perActiveDay, '4-7')
    const pairs = Array.from({ length: 12 }, (_, i) => {
        const end = NOW - Math.floor(i / 2) * DAY - (i % 2) * HOUR
        return { ...stored(i), endTs: end, raw: { ...stored(i).raw, gameEndTs: Math.floor(end / 1000), gameStartTs: Math.floor((end - 600_000) / 1000) } }
    })
    assert.equal(calibrationPayload(pairs, resources).perActiveDay, '2-3')
    const daily = Array.from({ length: 12 }, (_, i) => ({ ...stored(i), endTs: NOW - i * DAY, raw: { ...stored(i).raw, gameEndTs: Math.floor((NOW - i * DAY) / 1000), gameStartTs: Math.floor((NOW - i * DAY - 600_000) / 1000) } }))
    assert.equal(calibrationPayload(daily, resources).perActiveDay, '1')
    const burst = Array.from({ length: 20 }, (_, i) => ({ ...stored(0), id: `b${i}` }))
    assert.equal(calibrationPayload(burst, resources).perActiveDay, '8+')
    assert.equal(calibrationPayload(many(24), resources).matchTier, '10-24')
    assert.equal(calibrationPayload(many(50), resources).matchTier, '50-99')
    assert.equal(calibrationPayload(many(100), resources).matchTier, '100+')
})

test('consent state reads back cleaned, and asks again on a new version', () => {
    const store = new Map()
    const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) }
    assert.equal(readConsent(storage), null)
    assert.ok(needsConsent(null))
    const yes = agree(null)
    assert.equal(yes.version, CONSENT_VERSION)
    assert.equal(yes.choice, 'yes')
    assert.match(yes.secret, /^[0-9a-f]{64}$/)
    writeConsent(storage, { ...yes, lastUpload: 5, lastCount: 12, extra: 'x' })
    assert.deepEqual(readConsent(storage), { ...yes, lastUpload: 5, lastCount: 12 })
    assert.ok(!needsConsent(readConsent(storage)))
    assert.deepEqual(agree(readConsent(storage)), { ...yes, lastUpload: 5, lastCount: 12 })
    assert.deepEqual(decline(yes), { version: CONSENT_VERSION, choice: 'no', secret: yes.secret })
    assert.deepEqual(decline(null), { version: CONSENT_VERSION, choice: 'no' })
    assert.ok(needsConsent({ version: CONSENT_VERSION - 1, choice: 'no' }))
    store.set(CONSENT_KEY, '{"version":1,"choice":"maybe"}')
    assert.equal(readConsent(storage), null)
    store.set(CONSENT_KEY, 'not json')
    assert.equal(readConsent(storage), null)
    store.set(CONSENT_KEY, JSON.stringify({ version: 1, choice: 'yes', secret: 'short' }))
    assert.deepEqual(readConsent(storage), { version: 1, choice: 'yes' })
    assert.equal(readConsent({ getItem() { throw new Error('blocked') } }), null)
    writeConsent(storage, null)
    assert.equal(store.has(CONSENT_KEY), false)
    assert.notEqual(newSecret(), newSecret())
})

test('shouldUpload: consent, 10 rated, then weekly after 5 new', () => {
    const secret = 'ab'.repeat(32)
    const yes = { version: CONSENT_VERSION, choice: 'yes', secret }
    assert.equal(shouldUpload(null, 50, NOW), false)
    assert.equal(shouldUpload({ ...yes, choice: 'no' }, 50, NOW), false)
    assert.equal(shouldUpload({ ...yes, version: CONSENT_VERSION + 1 }, 50, NOW), false)
    assert.equal(shouldUpload({ version: CONSENT_VERSION, choice: 'yes' }, 50, NOW), false) // no secret
    assert.equal(shouldUpload(yes, 9, NOW), false)
    assert.equal(shouldUpload(yes, 10, NOW), true)
    const after = { ...yes, lastUpload: NOW - 7 * DAY, lastCount: 20 }
    assert.equal(shouldUpload(after, 25, NOW), true)
    assert.equal(shouldUpload(after, 24, NOW), false) // only 4 new
    assert.equal(shouldUpload(after, 40, NOW - 1), false) // not a week yet
    assert.equal(shouldUpload(after, 20, NOW + 30 * DAY), false)
})

test('the API posts JSON in the body and maps statuses', async () => {
    const secret = 'cd'.repeat(32)
    const calls = []
    const reply = (status, body) => async (url, init) => {
        calls.push({ url, init })
        return { ok: status >= 200 && status < 300, status, json: async () => body }
    }
    let api = createCalibrationApi(reply(200, { ok: true }))
    await api.upload(secret, { schema: 1 })
    assert.equal(calls.at(-1).url, '/api/calibration') // the secret never goes in the URL
    assert.equal(calls.at(-1).init.method, 'POST')
    assert.equal(calls.at(-1).init.headers['Content-Type'], 'application/json')
    assert.deepEqual(JSON.parse(calls.at(-1).init.body), { secret, payload: { schema: 1 } })
    api = createCalibrationApi(reply(200, { deleted: true }))
    assert.equal(await api.remove(secret), true)
    assert.equal(calls.at(-1).init.method, 'DELETE')
    assert.deepEqual(JSON.parse(calls.at(-1).init.body), { secret })
    api = createCalibrationApi(reply(200, { deleted: false }))
    assert.equal(await api.remove(secret), false)
    for (const [status, kind] of [[400, 'invalid'], [403, 'origin'], [413, 'size'], [415, 'invalid'], [429, 'busy'], [503, 'unavailable'], [507, 'full'], [500, 'server']]) {
        api = createCalibrationApi(reply(status, { error: 'x' }))
        await assert.rejects(api.upload(secret, { schema: 1 }), { kind })
        await assert.rejects(api.remove(secret), { kind })
    }
    api = createCalibrationApi(reply(200, { nope: 1 }))
    await assert.rejects(api.upload(secret, {}), { kind: 'server' })
    api = createCalibrationApi(async () => { throw new TypeError('offline') })
    await assert.rejects(api.upload(secret, {}), CalibrationFailure)
    await assert.rejects(api.upload(secret, {}), { kind: 'network' })
    const before = calls.length
    api = createCalibrationApi(reply(200, { ok: true }))
    await assert.rejects(api.upload(secret, { pad: 'x'.repeat(5000) }), { kind: 'size' })
    await assert.rejects(api.upload('not-a-secret', {}), { kind: 'invalid' })
    assert.equal(calls.length, before) // neither was sent
})
