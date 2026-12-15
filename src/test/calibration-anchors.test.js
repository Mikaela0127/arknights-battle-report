import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blend, centre, median, playerFigures, recompute } from '../calibration-anchors.js'

const q = p50 => ({ p25: p50, p50, p75: p50 })

test('median handles odd, even and empty lists', () => {
    assert.equal(median([3, 1, 2]), 2)
    assert.equal(median([4, 1, 3, 2]), 2.5)
    assert.equal(median([]), null)
})

test('playerFigures weights tempo by non-极速 difficulty share', () => {
    const figures = playerFigures({
        schema: 2,
        difficulties: { ABYSS: 0.6, HARD: 0.2, FAST: 0.2 },
        stats: {
            secondsPerRoundByDifficulty: { ABYSS: q(200), HARD: q(100), FAST: q(60) },
            synergy: q(6),
            squadQuality: q(0.3)
        }
    })
    assert.equal(figures.tempo, 175) // (0.6 × 200 + 0.2 × 100) / 0.8
    assert.equal(figures.synergy, 6)
    assert.equal(figures.build, 0.3)
    // Schema 1 counted 绝技 at full weight: its synergy is left out.
    assert.equal(playerFigures({ schema: 1, stats: { synergy: q(6), squadQuality: q(0.3) } }).synergy, null)
    assert.deepEqual(playerFigures({ difficulties: { FAST: 1 }, stats: { secondsPerRoundByDifficulty: { FAST: q(60) } } }),
        { tempo: null, tempoSolo: null, winSolo: null, synergy: null, build: null })
    assert.deepEqual(playerFigures(null), { tempo: null, tempoSolo: null, winSolo: null, synergy: null, build: null })
    // Negative or unknown shares, unknown difficulties and overflow are left out.
    assert.equal(playerFigures({ difficulties: { ABYSS: -1, HARD: 1 }, stats: { secondsPerRoundByDifficulty: { ABYSS: q(900), HARD: q(100) } } }).tempo, 100)
    assert.equal(playerFigures({ difficulties: JSON.parse('{"__proto__": 1, "TOWER": 1}'), stats: { secondsPerRoundByDifficulty: JSON.parse('{"__proto__": {"p50": 9}, "TOWER": {"p50": 9}}') } }).tempo, null)
    assert.equal(playerFigures({ difficulties: { ABYSS: 1e308, HARD: 1e308 }, stats: { secondsPerRoundByDifficulty: { ABYSS: q(1e308), HARD: q(1e308) } } }).tempo, null)
})

test('centre finds the score-55 point in rising and falling scales', () => {
    assert.equal(centre([[0, 0], [3, 25], [6, 55], [9, 85]]), 6)
    assert.equal(centre([[400, 0], [300, 25], [220, 55], [160, 80]]), 220)
    assert.equal(centre([[0, 0], [10, 100]]), 5.5)
})

test('blend moves every point by n/(n+k) of the gap and keeps scores', () => {
    // centre 6, cohort 8.8, n 4, k 10: shift 0.8
    assert.deepEqual(blend([[0, 0], [3, 25], [6, 55], [9, 85], [12, 100]], 8.8, 4, 0.1),
        [[0.8, 0], [3.8, 25], [6.8, 55], [9.8, 85], [12.8, 100]])
    assert.deepEqual(blend([[400, 0], [220, 55], [110, 100]], 150, 4, 1), [[380, 0], [200, 55], [90, 100]])
})

test('recompute leaves a measure alone below three players', () => {
    const current = { tempo: [[400, 0], [220, 55], [110, 100]], synergy: [[0, 0], [6, 55], [12, 100]], build: [[0.1, 0], [0.29, 55], [0.48, 100]] }
    const row = (synergy, build) => ({ payload: { schema: 2, stats: { synergy: q(synergy), squadQuality: q(build) } } })
    const result = recompute([row(8, 0.3), row(9, 0.3), row(10, 0.3)], current)
    assert.equal(result.players, 3)
    assert.equal(result.measures.synergy.cohort, 9)
    assert.equal(result.measures.synergy.changed, true)
    assert.equal(result.measures.tempo.changed, false)
    assert.deepEqual(result.measures.tempo.anchors, current.tempo)
    assert.deepEqual(result.measures.build.anchors, [[0.1, 0], [0.29, 55], [0.48, 100]]) // shift 0.0023 rounds away
})

test('schema 3 takes Tempo from team matches and adds solo tempo and clear rate', () => {
    const q = p50 => ({ p25: p50, p50, p75: p50 })
    const figures = playerFigures({
        schema: 3,
        difficulties: { HARD: 1 },
        resultsByMode: { SINGLE: { cleared: 0.45, interrupted: 0.45, unknown: 0.1 } },
        stats: { secondsPerRoundByDifficulty: { HARD: q(250) }, secondsPerRoundByMode: { SINGLE: q(400), MULTI: q(180) } }
    })
    assert.equal(figures.tempo, 180)
    assert.equal(figures.tempoSolo, 400)
    assert.equal(figures.winSolo, 0.5)
})

test('schema 3 never falls back to mixed tempo, and needs both solo result shares', () => {
    const q = p50 => ({ p25: p50, p50, p75: p50 })
    const figures = playerFigures({
        schema: 3, difficulties: { HARD: 1 },
        resultsByMode: { SINGLE: { interrupted: 0.5, unknown: 0.5 } },
        stats: { secondsPerRoundByDifficulty: { HARD: q(250) } }
    })
    assert.equal(figures.tempo, null)
    assert.equal(figures.winSolo, null)
})
