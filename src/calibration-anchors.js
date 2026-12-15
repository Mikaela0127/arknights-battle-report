// Offline anchor recompute from the anonymous calibration uploads (docs/accounts-and-data.md
// §3 "Publishing anchors" and §8 "Early anchors"). Not part of the server image: the
// Dockerfile copies only the files the server runs.
//
// Usage: pipe a copy of calibration.json (slot → { month, payload }) into
//   node calibration-anchors.js
// It prints each player's figure per measure (so a forged spike is visible), the cohort
// median, and the blended anchors. Nothing is written; slots are never printed.
//
// Early rule (until the first gate of 30 players): every anchor point moves by
// n / (n + k) of the gap between the cohort median and the current centre (the point that
// scores 55), k = 10. That is the blend (n × cohort + k × current) / (n + k) with the
// cohort scale taken as the current one moved onto the cohort median: the scale's spread
// stays as calibrated until enough players exist to measure it.

import { realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { ANCHORS } from './public/report-core.js'

export const K = 10
export const MIN_PLAYERS = 3
const CENTRE_SCORE = 55
// winSolo is a figure only: a clear-rate scale is not an open-ended measure to shift, so its
// anchors are set by hand from the printed cohort median.
const ROUNDING = { tempo: 1, tempoSolo: 1, synergy: 0.1, build: 0.01 }
// Difficulties whose rounds count for Tempo: every upload key but 极速 (FAST).
const TEMPO_DIFFICULTIES = ['FUNNY', 'NORMAL', 'HARD', 'ABYSS', 'OTHER']

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const finite = value => (typeof value === 'number' && Number.isFinite(value) ? value : null)

export function median(values) {
    const sorted = values.filter(value => finite(value) !== null).sort((a, b) => a - b)
    if (!sorted.length) return null
    const middle = Math.floor(sorted.length / 2)
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

/**
 * One player's figure per anchored measure, from the medians in their upload: tempo is
 * the seconds per round outside 极速, weighted by how often each difficulty was played.
 * A measure the upload lacks is null. Synergy needs schema 2: earlier uploads counted
 * 绝技 at full weight, which the radar no longer does.
 */
export function playerFigures(payload) {
    const stats = isRecord(payload?.stats) ? payload.stats : {}
    const p50 = value => finite(isRecord(value) ? value.p50 : null)
    const shares = isRecord(payload?.difficulties) ? payload.difficulties : {}
    let weighted = 0
    let weight = 0
    const byDifficulty = isRecord(stats.secondsPerRoundByDifficulty) ? stats.secondsPerRoundByDifficulty : {}
    for (const difficulty of TEMPO_DIFFICULTIES) {
        if (!Object.hasOwn(byDifficulty, difficulty) || !Object.hasOwn(shares, difficulty)) continue
        const share = finite(shares[difficulty])
        const value = p50(byDifficulty[difficulty])
        if (value === null || share === null || share <= 0) continue
        weighted += share * value
        weight += share
    }
    // Schema 3 splits by mode: Tempo is then the team figure, and solo gets its own.
    const split = payload?.schema >= 3
    const byMode = split && isRecord(stats.secondsPerRoundByMode) ? stats.secondsPerRoundByMode : null
    const team = byMode && Object.hasOwn(byMode, 'MULTI') ? p50(byMode.MULTI) : null
    const soloResults = split && isRecord(payload.resultsByMode) && isRecord(payload.resultsByMode.SINGLE)
        ? payload.resultsByMode.SINGLE : null
    const [cleared, interrupted] = soloResults ? [finite(soloResults.cleared), finite(soloResults.interrupted)] : [null, null]
    const decided = cleared !== null && interrupted !== null ? cleared + interrupted : 0
    return {
        tempo: split ? team : weight > 0 ? finite(weighted / weight) : null,
        tempoSolo: byMode && Object.hasOwn(byMode, 'SINGLE') ? p50(byMode.SINGLE) : null,
        winSolo: decided > 0 ? cleared / decided : null,
        synergy: payload?.schema >= 2 ? p50(stats.synergy) : null,
        build: p50(stats.squadQuality)
    }
}

/** The measure at which a scale scores CENTRE_SCORE, by linear interpolation. */
export function centre(anchors) {
    for (let i = 1; i < anchors.length; i++) {
        const [[x0, s0], [x1, s1]] = [anchors[i - 1], anchors[i]]
        if ((s0 - CENTRE_SCORE) * (s1 - CENTRE_SCORE) <= 0 && s0 !== s1) return x0 + (x1 - x0) * (CENTRE_SCORE - s0) / (s1 - s0)
    }
    return null
}

const round = (value, step) => Math.round(value / step) * step
const tidy = (value, step) => Number(round(value, step).toFixed(Math.max(0, -Math.floor(Math.log10(step)))))

/** Every point moves by n/(n+k) of (cohort median − current centre); scores stay. */
export function blend(anchors, cohort, n, step, k = K) {
    const shift = n / (n + k) * (cohort - centre(anchors))
    return anchors.map(([x, score]) => [tidy(x + shift, step), score])
}

/** Per measure: player figures, cohort median and the new anchors (unchanged below MIN_PLAYERS). */
export function recompute(rows, current = ANCHORS) {
    const figures = rows.map(row => playerFigures(row?.payload))
    const result = { players: rows.length, measures: {} }
    for (const measure of Object.keys(ROUNDING).filter(key => current[key])) {
        const values = figures.map(figure => figure[measure]).filter(value => finite(value) !== null).sort((a, b) => a - b)
        const cohort = median(values)
        const middle = centre(current[measure])
        const enough = values.length >= MIN_PLAYERS && cohort !== null && middle !== null
        result.measures[measure] = {
            values,
            cohort,
            centre: middle,
            anchors: enough ? blend(current[measure], cohort, values.length, ROUNDING[measure]) : current[measure],
            changed: enough
        }
    }
    return result
}

async function main() {
    let text = ''
    for await (const chunk of process.stdin) text += chunk
    const parsed = JSON.parse(text)
    if (!isRecord(parsed)) throw new Error('expected an object of slot → row')
    const rows = Object.values(parsed)
    const result = recompute(rows)
    console.log(`players ${result.players}, k ${K}, minimum ${MIN_PLAYERS} per measure`)
    for (const [measure, figure] of Object.entries(result.measures)) {
        console.log(`\n${measure}: players ${figure.values.map(value => Number(value.toFixed(3))).join(', ')}`)
        console.log(`  cohort median ${figure.cohort === null ? '—' : Number(figure.cohort.toFixed(3))}, current centre ${figure.centre === null ? '—' : Number(figure.centre.toFixed(3))}`)
        console.log(`  old ${JSON.stringify(ANCHORS[measure])}`)
        console.log(`  new ${JSON.stringify(figure.anchors)}${figure.changed ? '' : ' (unchanged: too few players)'}`)
    }
    const solo = rows.map(row => playerFigures(row?.payload).winSolo).filter(value => value !== null)
    console.log(`\nwinSolo (solo clear rate, raw): players ${solo.map(value => Number(value.toFixed(2))).join(', ')}; median ${median(solo) === null ? '—' : Number(median(solo).toFixed(2))}; set ANCHORS.winSolo by hand`)
    console.log('\nactivityPerDay: unchanged (uploads carry only a coarse per-day bucket)')
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) await main()
