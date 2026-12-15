import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SECRET, canonicalPayload, payloadProblem, validatePayload } from '../calibration-validate.js'

const q = (p25, p50, p75) => ({ p25, p50, p75 })

function fullPayload() {
    return {
        schema: 2,
        matchTier: '25-49',
        perActiveDay: '2-3',
        modes: { SINGLE: 0.67, MULTI: 0.33 },
        difficulties: { NORMAL: 0.33, HARD: 0.33, ABYSS: 0.33 },
        results: { cleared: 0.8, interrupted: 0.15, unknown: 0.05 },
        stats: {
            killsPerRound: q(12, 18, 25),
            secondsPerRound: q(95, 130, 180),
            activeAlliances: q(2, 3, 4),
            topLayer: q(2, 3, 3),
            squadQuality: q(0.15, 0.21, 0.26),
            squadSize: q(7, 8, 9),
            synergy: q(0.45, 0.6, 0.72),
            roundsInterrupted: q(3, 5, 7),
            secondsPerRoundByDifficulty: { NORMAL: q(80, 110, 150), HARD: q(100, 140, 190) },
            killsPerRoundByDifficulty: { HARD: q(14, 19, 26) },
            roundsCleared: { NORMAL: q(10, 12, 12), ABYSS: q(6, 8, 10) }
        }
    }
}

function minimalPayload() {
    return {
        schema: 2,
        matchTier: '10-24',
        perActiveDay: '1',
        modes: { SINGLE: 1 },
        difficulties: { OTHER: 1 },
        results: { cleared: 1, interrupted: 0, unknown: 0 },
        stats: {}
    }
}

/** A full payload with one change made by edit. */
function changed(edit) {
    const payload = fullPayload()
    edit(payload)
    return payload
}

test('SECRET accepts only 64 lowercase hex digits', () => {
    assert.ok(SECRET.test('0123456789abcdef'.repeat(4)))
    assert.ok(!SECRET.test('A'.repeat(64)))
    assert.ok(!SECRET.test('a'.repeat(63)))
    assert.ok(!SECRET.test('a'.repeat(65)))
    assert.ok(!SECRET.test(`${'a'.repeat(64)}\n`))
})

test('accepts a full payload and a minimal one, also after a JSON round trip', () => {
    for (const payload of [fullPayload(), minimalPayload()]) {
        assert.equal(payloadProblem(payload), null)
        assert.equal(validatePayload(payload), true)
        assert.equal(validatePayload(JSON.parse(JSON.stringify(payload))), true)
    }
})

test('accepts float noise from rounding and sums within 0.02', () => {
    assert.ok(validatePayload(changed(p => { p.stats.synergy = q(0.1 + 0.2, 0.4, 0.7 * 0.1 * 10) })))
    assert.ok(validatePayload(changed(p => { p.results = { cleared: 0.33, interrupted: 0.33, unknown: 0.33 } })))
    assert.ok(validatePayload(changed(p => { p.modes = { SINGLE: 0.5, MULTI: 0.52 } })))
})

test('rejects anything that is not a plain object', () => {
    for (const value of [null, undefined, 1, 'x', [], [fullPayload()]]) assert.equal(validatePayload(value), false)
})

test('rejects unknown and missing top-level keys, including identity fields', () => {
    assert.equal(payloadProblem(changed(p => { p.uid = '12345678' })), 'keys')
    assert.equal(payloadProblem(changed(p => { p.modes = { SINGLE: 0.5, UID_12345678: 0.5 } })), 'modes') // closed list
    assert.equal(payloadProblem(changed(p => { p.nickname = 'Doctor' })), 'keys')
    assert.equal(payloadProblem(changed(p => { delete p.results })), 'keys')
    assert.equal(payloadProblem(changed(p => { delete p.stats })), 'keys')
    assert.equal(validatePayload(JSON.parse(`{"__proto__":{"x":1},${JSON.stringify(fullPayload()).slice(1)}`)), false)
})

test('rejects wrong schema and bad enums', () => {
    assert.equal(payloadProblem(changed(p => { p.schema = 4 })), 'schema')
    assert.equal(payloadProblem(changed(p => { p.schema = 3 })), 'keys') // 3 needs resultsByMode
    assert.equal(payloadProblem(changed(p => { p.schema = 1 })), null) // older clients still accepted
    assert.equal(payloadProblem(changed(p => { p.schema = '1' })), 'schema')
    assert.equal(payloadProblem(changed(p => { p.matchTier = '9' })), 'matchTier')
    assert.equal(payloadProblem(changed(p => { p.matchTier = 37 })), 'matchTier')
    assert.equal(payloadProblem(changed(p => { p.perActiveDay = '2' })), 'perActiveDay')
})

test('rejects bad mode keys and counts', () => {
    assert.equal(payloadProblem(changed(p => { p.modes = {} })), 'modes')
    assert.equal(payloadProblem(changed(p => { p.modes = { standard: 1 } })), 'modes')
    assert.equal(payloadProblem(changed(p => { p.modes = { ['A'.repeat(25)]: 1 } })), 'modes')
    const seven = Object.fromEntries(['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((key, i) => [key, i ? 0.14 : 0.16]))
    assert.equal(payloadProblem(changed(p => { p.modes = seven })), 'modes')
})

test('rejects unknown difficulties and results keys', () => {
    assert.equal(payloadProblem(changed(p => { p.difficulties = { NIGHTMARE: 1 } })), 'difficulties')
    assert.equal(payloadProblem(changed(p => { p.difficulties = {} })), 'difficulties')
    assert.equal(payloadProblem(changed(p => { p.results = { cleared: 0.9, interrupted: 0.1 } })), 'results')
    assert.equal(payloadProblem(changed(p => { p.results.won = 0 })), 'results')
})

test('rejects proportions out of range, too precise, or not summing to 1', () => {
    assert.equal(payloadProblem(changed(p => { p.modes = { A: 1.2, B: -0.2 } })), 'modes')
    assert.equal(payloadProblem(changed(p => { p.modes = { A: 0.333, B: 0.667 } })), 'modes')
    assert.equal(payloadProblem(changed(p => { p.difficulties = { HARD: 0.5, ABYSS: 0.47 } })), 'difficulties')
    assert.equal(payloadProblem(changed(p => { p.results = { cleared: 0.5, interrupted: 0.2, unknown: 0.2 } })), 'results')
    assert.equal(payloadProblem(changed(p => { p.results.unknown = '0.05' })), 'results')
})

test('rejects quartiles out of order, over bounds, negative, non-finite or too precise', () => {
    assert.equal(payloadProblem(changed(p => { p.stats.killsPerRound = q(20, 18, 25) })), 'stats.killsPerRound')
    assert.equal(payloadProblem(changed(p => { p.stats.killsPerRound = q(12, 26, 25) })), 'stats.killsPerRound')
    assert.equal(payloadProblem(changed(p => { p.stats.killsPerRound = q(12, 18, 510) })), 'stats.killsPerRound')
    assert.equal(payloadProblem(changed(p => { p.stats.secondsPerRound = q(100, 200, 3700) })), 'stats.secondsPerRound')
    assert.equal(payloadProblem(changed(p => { p.stats.squadSize = q(7, 8, 31) })), 'stats.squadSize')
    assert.equal(payloadProblem(changed(p => { p.stats.synergy = q(-1, 0.5, 0.6) })), 'stats.synergy')
    assert.equal(payloadProblem(changed(p => { p.stats.topLayer = q(NaN, 3, 3) })), 'stats.topLayer')
    assert.equal(payloadProblem(changed(p => { p.stats.topLayer = q(2, 3, Infinity) })), 'stats.topLayer')
    assert.equal(payloadProblem(changed(p => { p.stats.squadQuality = q(0.15, 0.21, 1.1) })), 'stats.squadQuality')
    assert.equal(payloadProblem(changed(p => { p.stats.squadQuality = q(0.005, 0.21, 0.26) })), 'stats.squadQuality') // under 0.01
    assert.equal(payloadProblem(changed(p => { p.stats.activeAlliances = { p25: 2, p50: 3 } })), 'stats.activeAlliances')
    assert.equal(payloadProblem(changed(p => { p.stats.activeAlliances = { ...q(2, 3, 4), p90: 5 } })), 'stats.activeAlliances')
    assert.equal(payloadProblem(changed(p => { p.stats.activeAlliances = [2, 3, 4] })), 'stats.activeAlliances')
    // Exactly at the bound is allowed.
    assert.ok(validatePayload(changed(p => { p.stats.killsPerRound = q(500, 500, 500) })))
})

test('rejects unknown stats keys and bad per-difficulty strata', () => {
    assert.equal(payloadProblem(changed(p => { p.stats.operators = q(1, 2, 3) })), 'stats keys')
    assert.equal(payloadProblem(changed(p => { p.stats.roundsCleared = {} })), 'stats.roundsCleared')
    assert.equal(payloadProblem(changed(p => { p.stats.roundsCleared = { EASY: q(1, 2, 3) } })), 'stats.roundsCleared')
    assert.equal(payloadProblem(changed(p => { p.stats.roundsCleared = { HARD: q(1, 2, 110) } })), 'stats.roundsCleared')
    assert.equal(payloadProblem(changed(p => { p.stats.secondsPerRoundByDifficulty.HARD = q(100, 140, 3700) })),
        'stats.secondsPerRoundByDifficulty')
    assert.equal(payloadProblem(changed(p => { p.stats.killsPerRoundByDifficulty.HARD = q(14, 19, 600) })),
        'stats.killsPerRoundByDifficulty')
})

test('rejects values off the rounding by more than float noise', () => {
    assert.equal(payloadProblem(changed(p => { p.results = { cleared: 0.800000009, interrupted: 0.15, unknown: 0.05 } })), 'results')
    assert.equal(payloadProblem(changed(p => { p.stats.secondsPerRound = q(95, 120.0000001, 180) })), 'stats.secondsPerRound')
})

test('canonicalPayload sorts every key, so the sent order carries nothing', () => {
    const shuffled = changed(p => {
        p.results = { unknown: p.results.unknown, interrupted: p.results.interrupted, cleared: p.results.cleared }
        p.stats = Object.fromEntries(Object.entries(p.stats).reverse())
    })
    const sorted = object => JSON.stringify(object) === JSON.stringify(Object.fromEntries(Object.entries(object).sort(([a], [b]) => (a < b ? -1 : 1))))
    const canonical = canonicalPayload(shuffled)
    for (const map of [canonical.modes, canonical.difficulties, canonical.results, canonical.stats]) assert.ok(sorted(map))
    assert.equal(JSON.stringify(canonical), JSON.stringify(canonicalPayload(fullPayload())))
})

test('canonicalPayload snaps tolerated float noise and keeps nothing else', () => {
    const noisy = changed(p => {
        p.results = { cleared: 0.1 + 0.7, interrupted: 0.15, unknown: 0.05 }
        p.stats.synergy = q(0.1 + 0.2, 0.4, 0.7 * 0.1 * 10)
    })
    assert.ok(validatePayload(noisy))
    const canonical = canonicalPayload(noisy)
    assert.equal(canonical.results.cleared, 0.8)
    assert.deepEqual(canonical.stats.synergy, q(0.3, 0.4, 0.7))
    assert.deepEqual(canonicalPayload(fullPayload()), fullPayload())
    assert.deepEqual(canonicalPayload(minimalPayload()), minimalPayload())
    assert.ok(validatePayload(canonical))
    assert.notEqual(canonical.stats, noisy.stats)
})

test('schema 3: per-mode results and time per round, SINGLE and MULTI only', () => {
    const three = edit => {
        const p = fullPayload()
        p.schema = 3
        p.resultsByMode = { SINGLE: { cleared: 0.6, interrupted: 0.4, unknown: 0 }, MULTI: { cleared: 0.9, interrupted: 0.1, unknown: 0 } }
        p.stats.secondsPerRoundByMode = { SINGLE: q(200, 300, 450), MULTI: q(120, 150, 200) }
        if (edit) edit(p)
        return p
    }
    assert.equal(payloadProblem(three()), null)
    assert.equal(payloadProblem(three(p => { p.resultsByMode = {} })), null) // too few matches in either mode
    assert.equal(payloadProblem(three(p => { p.resultsByMode.OTHER = { cleared: 1, interrupted: 0, unknown: 0 } })), 'resultsByMode')
    assert.equal(payloadProblem(three(p => { p.resultsByMode.SINGLE.cleared = 0.9 })), 'resultsByMode')
    assert.equal(payloadProblem(three(p => { p.resultsByMode.SINGLE.note = 0 })), 'resultsByMode')
    assert.equal(payloadProblem(three(p => { p.stats.secondsPerRoundByMode = { LOCAL: q(1, 2, 3) } })), 'stats.secondsPerRoundByMode')
    assert.equal(payloadProblem(three(p => { p.stats.secondsPerRoundByMode.SINGLE = q(200, 300, 4000) })), 'stats.secondsPerRoundByMode')
    assert.equal(payloadProblem(three(p => { p.stats.secondsPerRoundByMode.SINGLE = q(200, 300, 610) })), 'stats.secondsPerRoundByMode') // over the solo cap
    assert.equal(payloadProblem(three(p => { p.stats.secondsPerRoundByMode.MULTI = q(200, 300, 900) })), null)
    assert.equal(payloadProblem(changed(p => { p.stats.secondsPerRoundByMode = { MULTI: q(1, 2, 3) } })), 'stats keys') // schema 2
    assert.equal(payloadProblem(changed(p => { p.resultsByMode = {} })), 'keys') // schema 2
    const canonical = canonicalPayload(three(p => { p.resultsByMode = { SINGLE: { unknown: 0, interrupted: 0.4, cleared: 0.6 } } }))
    assert.deepEqual(Object.keys(canonical.resultsByMode.SINGLE), ['cleared', 'interrupted', 'unknown'])
    assert.equal(validatePayload(canonical), true)
})
